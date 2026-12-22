import { describe, expect, it } from "vitest";
import {
  fallbackReciter, islamicNetworkReciters, mergeReciters, normalizeAyahRecitations, normalizeChapterReciters, parseReciterKey, reciterLabel,
} from "./reciters";

describe("reciter lists", () => {
  it("normalizes Quran.com ayah recitations and drops bad rows", () => {
    const list = normalizeAyahRecitations({
      recitations: [
        { id: 7, reciter_name: "Mishari Rashid al-`Afasy", style: "Murattal", translated_name: { name: "Mishari Rashid al-`Afasy" } },
        { id: 0, reciter_name: "Zero" },
        { id: 9, reciter_name: "" },
        "junk",
      ],
    });
    expect(list).toEqual([expect.objectContaining({ key: "qa:7", source: "qa", style: "Murattal", chapterFiles: false, exportable: false })]);
  });

  it("normalizes Quran.com chapter reciters with style and qirat", () => {
    const list = normalizeChapterReciters({
      reciters: [
        { id: 3, reciter_id: 1, name: "Abdur-Rahman as-Sudais", style: { name: "Murattal", language_name: "english" }, qirat: { name: "Hafs" } },
        { id: 12, name: "Some Reciter", style: { name: null }, qirat: { name: "Warsh" } },
      ],
    });
    expect(list.map((r) => [r.key, r.style, r.chapterFiles])).toEqual([["qc:3", "Murattal", true], ["qc:12", "Warsh", true]]);
  });

  it("lists Islamic Network editions as exportable", () => {
    const list = islamicNetworkReciters();
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(list.every((r) => r.exportable && r.key.startsWith("in:ar."))).toBe(true);
  });

  it("merges lists without duplicates", () => {
    const a = normalizeAyahRecitations({ recitations: [{ id: 7, reciter_name: "A" }] });
    expect(mergeReciters([a, a, islamicNetworkReciters()]).filter((r) => r.key === "qa:7")).toHaveLength(1);
  });

  it("parses only well-formed keys", () => {
    expect(parseReciterKey("qa:7")).toEqual({ source: "qa", sourceId: "7" });
    expect(parseReciterKey("qc:123")).toEqual({ source: "qc", sourceId: "123" });
    expect(parseReciterKey("in:ar.alafasy")).toEqual({ source: "in", sourceId: "ar.alafasy" });
    for (const bad of ["qa:", "qa:7/../x", "in:alafasy", "http://x", 7, null, "xx:1"]) expect(parseReciterKey(bad)).toBeNull();
  });

  it("labels and falls back", () => {
    expect(reciterLabel({ name: "A", style: "Mujawwad" })).toBe("A (Mujawwad)");
    expect(fallbackReciter("in:ar.husary")).toMatchObject({ name: "Mahmoud Khalil Al-Husary", exportable: true });
    expect(fallbackReciter("qc:5")).toMatchObject({ chapterFiles: true, exportable: false });
  });
});
