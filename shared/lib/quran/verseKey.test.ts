import { describe, expect, it } from "vitest";
import { isValidVerse, parseIntInRange, parseVerseKey, versesInChapter } from "./verseKey";
import { VERSE_COUNTS } from "./constants";

describe("verse counts", () => {
  it("cover 114 surahs and 6236 verses", () => {
    expect(VERSE_COUNTS).toHaveLength(114);
    expect(VERSE_COUNTS.reduce((a, b) => a + b, 0)).toBe(6236);
    expect(versesInChapter(2)).toBe(286);
    expect(versesInChapter(114)).toBe(6);
    expect(versesInChapter(0)).toBe(0);
  });
});

describe("parseVerseKey", () => {
  it("parses valid keys in several forms", () => {
    expect(parseVerseKey("2:255")).toEqual({ chapter: 2, verse: 255 });
    expect(parseVerseKey(" 2 : 255 ")).toEqual({ chapter: 2, verse: 255 });
    expect(parseVerseKey("1.7")).toEqual({ chapter: 1, verse: 7 });
  });
  it("rejects verses that don't exist", () => {
    expect(parseVerseKey("1:8")).toBeNull();
    expect(parseVerseKey("115:1")).toBeNull();
    expect(parseVerseKey("0:1")).toBeNull();
    expect(parseVerseKey("2:0")).toBeNull();
    expect(parseVerseKey("2:255:1")).toBeNull();
    expect(parseVerseKey("abc")).toBeNull();
    expect(isValidVerse(2, 286)).toBe(true);
    expect(isValidVerse(2, 287)).toBe(false);
  });
});

describe("parseIntInRange", () => {
  it("accepts plain integers inside the range only", () => {
    expect(parseIntInRange("30", 1, 30)).toBe(30);
    expect(parseIntInRange("31", 1, 30)).toBeNull();
    expect(parseIntInRange("0", 1, 30)).toBeNull();
    expect(parseIntInRange("1e1", 1, 30)).toBeNull();
    expect(parseIntInRange("-1", 1, 30)).toBeNull();
    expect(parseIntInRange(" 5", 1, 30)).toBeNull();
    expect(parseIntInRange(undefined, 1, 30)).toBeNull();
  });
});
