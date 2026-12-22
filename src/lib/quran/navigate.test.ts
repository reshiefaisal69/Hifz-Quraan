import { describe, expect, it } from "vitest";
import { normalizeName, quickNavigate } from "./navigate";
import { describeJuz } from "./juzMapping";
import { chapters } from "../../../tests/fixtures/data";

describe("normalizeName", () => {
  it("drops diacritics, punctuation and the article", () => {
    expect(normalizeName("Al-Fātiĥah")).toBe("fatihah");
    expect(normalizeName("Ya-Sin")).toBe("yasin");
    expect(normalizeName("Al-'Ikhlāş")).toBe("ikhlas");
  });
});

describe("quickNavigate", () => {
  it("goes to a verse", () => {
    expect(quickNavigate("2:255", chapters)[0]).toEqual({ kind: "verse", label: "Al-Baqarah 2:255", href: "/surah/2?verse=255" });
  });
  it("goes to a juz or page", () => {
    expect(quickNavigate("juz 30", chapters)[0]?.href).toBe("/juz/30");
    expect(quickNavigate("Para 5", chapters)[0]?.href).toBe("/juz/5");
    expect(quickNavigate("page 604", chapters)[0]?.href).toBe("/page/604");
    expect(quickNavigate("juz 31", chapters)).toEqual([]);
    expect(quickNavigate("page 605", chapters)).toEqual([]);
  });
  it("goes to a surah by number, name, meaning or Arabic name", () => {
    expect(quickNavigate("36", chapters)[0]?.href).toBe("/surah/36");
    expect(quickNavigate("yasin", chapters)[0]?.href).toBe("/surah/36");
    expect(quickNavigate("baqara", chapters)[0]?.href).toBe("/surah/2");
    expect(quickNavigate("cow", chapters)[0]?.href).toBe("/surah/2");
    expect(quickNavigate("البقرة", chapters)[0]?.href).toBe("/surah/2");
  });
  it("returns nothing for empty or unknown input", () => {
    expect(quickNavigate("   ", chapters)).toEqual([]);
    expect(quickNavigate("zzzz", chapters)).toEqual([]);
  });
});

describe("describeJuz", () => {
  it("lists surah ranges in order", () => {
    expect(describeJuz({ id: 1, juz_number: 1, verse_mapping: { "2": "1-141", "1": "1-7" }, first_verse_id: 1, last_verse_id: 148, verses_count: 148 })).toEqual([
      { chapter: 1, from: 1, to: 7 },
      { chapter: 2, from: 1, to: 141 },
    ]);
  });
});
