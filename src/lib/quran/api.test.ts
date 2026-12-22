import { describe, expect, it, vi } from "vitest";
import {
  getAudioFiles, getChapters, getFootnote, getVerses, normalizeJuzs, normalizeSearch, normalizeTafsir, toSearchParams, versesPath,
} from "./api";
import type { Juz } from "./types";

describe("toSearchParams", () => {
  it("skips empty values", () => {
    expect(toSearchParams({ a: 1, b: undefined, c: "", d: "x" }).toString()).toBe("a=1&d=x");
  });
});

describe("getChapters", () => {
  it("sorts by id and checks the shape", async () => {
    const fetcher = vi.fn(async () => ({ chapters: [{ id: 2 }, { id: 1 }] }));
    expect((await getChapters(fetcher)).map((c) => c.id)).toEqual([1, 2]);
    await expect(getChapters(async () => ({ nope: [] }))).rejects.toThrow(/chapters/);
  });
});

describe("getVerses", () => {
  it("asks for words, the chosen translations and 50 verses a page", async () => {
    const fetcher = vi.fn(async () => ({ verses: [], pagination: { per_page: 50, current_page: 2, next_page: null, total_pages: 2, total_records: 60 } }));
    const res = await getVerses(fetcher, { kind: "juz", id: 30 }, { translations: [131, 20], page: 2 });
    const [path, params] = fetcher.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(path).toBe("verses/by_juz/30");
    expect(params).toMatchObject({ words: "true", translations: "131,20", page: 2, per_page: 50 });
    expect(res.pagination.next_page).toBeNull();
  });

  it("omits translations when none are chosen and fills in missing pagination", async () => {
    const fetcher = vi.fn(async () => ({ verses: [{ verse_key: "1:1" }] }));
    const res = await getVerses(fetcher, { kind: "page", id: 1 }, { translations: [] });
    expect((fetcher.mock.calls[0] as unknown as [string, Record<string, unknown>])[1].translations).toBeUndefined();
    expect(res.pagination).toMatchObject({ next_page: null, total_records: 1 });
  });

  it("builds paths for each source", () => {
    expect(versesPath({ kind: "chapter", id: 2 })).toBe("verses/by_chapter/2");
    expect(versesPath({ kind: "page", id: 604 })).toBe("verses/by_page/604");
  });
});

describe("normalizeJuzs", () => {
  it("keeps one entry per juz in order", () => {
    const j = (n: number, id: number) => ({ id, juz_number: n, verse_mapping: {}, first_verse_id: 0, last_verse_id: 0, verses_count: 0 }) as Juz;
    const out = normalizeJuzs([j(2, 2), j(1, 1), j(1, 31), j(31, 99), j(0, 98)]);
    expect(out.map((x) => [x.juz_number, x.id])).toEqual([[1, 1], [2, 2]]);
  });
});

describe("normalizeTafsir", () => {
  it("reads the flat shape", () => {
    expect(normalizeTafsir({ tafsir: { resource_id: 169, resource_name: "Ibn Kathir", text: "<p>x</p>" } }, "1:1")).toEqual({
      resource_id: 169, resource_name: "Ibn Kathir", text: "<p>x</p>",
    });
  });
  it("reads the map shape", () => {
    const body = { tafsir: { verses: { "1:2": { resource_id: 1, resource_name: "A", text: "two" }, "1:1": { resource_id: 1, resource_name: "A", text: "one" } } } };
    expect(normalizeTafsir(body, "1:1")?.text).toBe("one");
  });
  it("returns null for anything else", () => {
    expect(normalizeTafsir({}, "1:1")).toBeNull();
    expect(normalizeTafsir({ tafsir: { verses: {} } }, "1:1")).toBeNull();
  });
});

describe("normalizeSearch", () => {
  it("reads the search wrapper and drops bad rows", () => {
    const out = normalizeSearch({ search: { total_results: 2, current_page: 1, total_pages: 1, results: [{ verse_key: "1:1", text: "x" }, { text: "y" }] } }, "x");
    expect(out.results).toHaveLength(1);
    expect(out.total_results).toBe(2);
  });
  it("copes with an empty body", () => {
    expect(normalizeSearch(null, "x")).toMatchObject({ results: [], total_results: 0 });
  });
});

describe("getAudioFiles", () => {
  it("filters by the source and drops incomplete rows", async () => {
    const fetcher = vi.fn(async () => ({ audio_files: [{ verse_key: "1:1", url: "a" }, { verse_key: "1:2" }] }));
    const files = await getAudioFiles(fetcher, 7, { kind: "page", id: 3 });
    expect(fetcher).toHaveBeenCalledWith("quran/recitations/7", { page_number: 3 });
    expect(files).toEqual([{ verse_key: "1:1", url: "a" }]);
  });
});

describe("getFootnote", () => {
  it("returns the footnote text", async () => {
    await expect(getFootnote(async () => ({ foot_note: { id: 1, text: "note" } }), "1")).resolves.toBe("note");
    await expect(getFootnote(async () => ({}), "1")).rejects.toThrow();
  });
});
