import { describe, expect, it } from "vitest";
import { buildPlayQueue, compareVerseKeys, resolveAudioUrl, resolveWordAudioUrl } from "./audio";

describe("resolveAudioUrl", () => {
  it("resolves relative, protocol-relative and absolute URLs", () => {
    expect(resolveAudioUrl("Alafasy/mp3/001001.mp3", "https://verses.example/")).toBe("https://verses.example/Alafasy/mp3/001001.mp3");
    expect(resolveAudioUrl("/Alafasy/mp3/001001.mp3", "https://verses.example/")).toBe("https://verses.example/Alafasy/mp3/001001.mp3");
    expect(resolveAudioUrl("//mirrors.example/a.mp3")).toBe("https://mirrors.example/a.mp3");
    expect(resolveAudioUrl("http://cdn.example/a.mp3")).toBe("https://cdn.example/a.mp3");
    expect(resolveAudioUrl("https://cdn.example/a.mp3")).toBe("https://cdn.example/a.mp3");
  });
  it("refuses non-http schemes and empty values", () => {
    expect(resolveAudioUrl("javascript:alert(1)")).toBeNull();
    expect(resolveAudioUrl("data:audio/mp3;base64,AAAA")).toBeNull();
    expect(resolveAudioUrl("")).toBeNull();
    expect(resolveAudioUrl(null)).toBeNull();
  });
  it("resolves word audio against the word audio host", () => {
    expect(resolveWordAudioUrl("wbw/001_001_001.mp3")).toBe("https://audio.qurancdn.com/wbw/001_001_001.mp3");
  });
});

describe("compareVerseKeys", () => {
  it("orders numerically, not as text", () => {
    expect(compareVerseKeys("2:10", "2:9")).toBeGreaterThan(0);
    expect(compareVerseKeys("10:1", "9:200")).toBeGreaterThan(0);
    expect(compareVerseKeys("3:3", "3:3")).toBe(0);
  });
});

describe("buildPlayQueue", () => {
  const files = [
    { verse_key: "1:3", url: "a/003.mp3" },
    { verse_key: "1:1", url: "a/001.mp3" },
    { verse_key: "1:2", url: "a/002.mp3" },
    { verse_key: "1:4", url: "javascript:bad" },
  ];
  const base = "https://v.example/";

  it("plays in verse order and skips unusable audio", () => {
    const q = buildPlayQueue(files, { verseRepeat: 1, rangeRepeat: 1 }, undefined, base);
    expect(q.map((i) => i.verseKey)).toEqual(["1:1", "1:2", "1:3"]);
    expect(q[0]!.url).toBe("https://v.example/a/001.mp3");
  });

  it("repeats each verse and then the whole range", () => {
    const q = buildPlayQueue(files, { verseRepeat: 2, rangeRepeat: 2 }, { from: "1:1", to: "1:2" }, base);
    expect(q.map((i) => i.verseKey)).toEqual(["1:1", "1:1", "1:2", "1:2", "1:1", "1:1", "1:2", "1:2"]);
  });

  it("limits a single-verse range to that verse", () => {
    const q = buildPlayQueue(files, { verseRepeat: 3, rangeRepeat: 1 }, { from: "1:2", to: "1:2" }, base);
    expect(q.map((i) => i.verseKey)).toEqual(["1:2", "1:2", "1:2"]);
  });

  it("clamps bad repeat counts", () => {
    expect(buildPlayQueue(files, { verseRepeat: 0, rangeRepeat: NaN }, undefined, base)).toHaveLength(3);
    expect(buildPlayQueue(files, { verseRepeat: 1000, rangeRepeat: 1 }, { from: "1:1", to: "1:1" }, base)).toHaveLength(50);
  });
});
