import { describe, expect, it } from "vitest";
import { buildPass, clampRepeat, jumpVerse, nextDistinctUrl, nextPosition, planTransition, progressOf, type Segment } from "./timeline";
import { islamicNetworkTrack, type SurahTrack } from "./tracks";

const chapterTrack: SurahTrack = {
  reciterKey: "qc:3",
  chapter: 79,
  singleFile: true,
  hasTimings: true,
  fileSize: 1000,
  verses: Array.from({ length: 46 }, (_, i) => ({ verseKey: `79:${i + 1}`, url: "https://a.test/079.mp3", startMs: i * 5000, endMs: (i + 1) * 5000 })),
};
const ayahTrack = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!;

describe("buildPass", () => {
  it("repeats each verse in a range (Surah An-Nazi'at 20 to 36, three times each)", () => {
    const pass = buildPass([ayahTrack], [{ chapter: 79, from: 20, to: 36 }], 3);
    expect(pass).toHaveLength(17 * 3);
    expect(pass.slice(0, 4).map((s) => [s.verseKey, s.repeat, s.verseIndex])).toEqual([
      ["79:20", 1, 0], ["79:20", 2, 0], ["79:20", 3, 0], ["79:21", 1, 1],
    ]);
    expect(pass.at(-1)).toMatchObject({ verseKey: "79:36", repeat: 3, verseIndex: 16 });
  });

  it("spans surahs and skips missing tracks", () => {
    const pass = buildPass([ayahTrack], [{ chapter: 78, from: 1, to: 40 }, { chapter: 79, from: 1, to: 2 }], 1);
    expect(pass.map((s) => s.verseKey)).toEqual(["79:1", "79:2"]);
  });

  it("clamps repeats", () => {
    expect(clampRepeat(0)).toBe(1);
    expect(clampRepeat(0, true)).toBe(0);
    expect(clampRepeat(999)).toBe(50);
    expect(clampRepeat("3")).toBe(1);
    expect(buildPass([ayahTrack], [{ chapter: 79, from: 1, to: 1 }], 500)).toHaveLength(50);
  });
});

describe("nextPosition", () => {
  it("moves through rounds and stops at the end", () => {
    expect(nextPosition({ index: 0, round: 1 }, 3, 2)).toEqual({ index: 1, round: 1 });
    expect(nextPosition({ index: 2, round: 1 }, 3, 2)).toEqual({ index: 0, round: 2 });
    expect(nextPosition({ index: 2, round: 2 }, 3, 2)).toBeNull();
    expect(nextPosition({ index: 0, round: 1 }, 0, 1)).toBeNull();
  });
  it("loops for ever when the range repeat is 0", () => {
    expect(nextPosition({ index: 2, round: 99 }, 3, 0)).toEqual({ index: 0, round: 100 });
  });
});

describe("planTransition", () => {
  const seg = (n: number, repeat = 1): Segment => ({ ...chapterTrack.verses[n - 1]!, verseIndex: n - 1, repeat, round: 1 });

  it("keeps playing straight through when verses are back to back in one file", () => {
    expect(planTransition(seg(20), seg(21))).toEqual({ kind: "continue" });
  });
  it("seeks back for a repeat in the same file", () => {
    expect(planTransition(seg(20), seg(20, 2))).toEqual({ kind: "seek", toMs: 95000 });
    expect(planTransition(seg(36), seg(20))).toEqual({ kind: "seek", toMs: 95000 });
  });
  it("switches file for one-file-per-verse reciters", () => {
    const [a, b] = buildPass([ayahTrack], [{ chapter: 79, from: 1, to: 2 }], 1);
    expect(planTransition(a!, b!)).toEqual({ kind: "switch", toMs: 0 });
    expect(planTransition(null, a!)).toEqual({ kind: "switch", toMs: 0 });
  });
  it("keeps playing across a small gap between timings", () => {
    const a = { ...seg(1), endMs: 5000 };
    const b = { ...seg(2), startMs: 5080 };
    expect(planTransition(a, b)).toEqual({ kind: "continue" });
    expect(planTransition(a, { ...b, startMs: 5500 })).toEqual({ kind: "continue" });
    expect(planTransition(a, { ...b, startMs: 7000 })).toEqual({ kind: "seek", toMs: 7000 });
  });
  it("keeps playing when timings overlap a little, instead of jumping back", () => {
    const a = { ...seg(1), endMs: 5000 };
    expect(planTransition(a, { ...seg(2), startMs: 4750 })).toEqual({ kind: "continue" });
    expect(planTransition(a, { ...seg(2), startMs: 4000 })).toEqual({ kind: "seek", toMs: 4000 });
  });
});

describe("helpers", () => {
  const pass = buildPass([ayahTrack], [{ chapter: 79, from: 20, to: 22 }], 2);

  it("jumps by verse, not by repeat", () => {
    expect(jumpVerse(pass, 0, 1)).toBe(2);
    expect(jumpVerse(pass, 3, -1)).toBe(0);
    expect(jumpVerse(pass, 0, -1)).toBeNull();
    expect(jumpVerse(pass, 5, 1)).toBeNull();
  });

  it("finds the next different file, wrapping into the next round", () => {
    expect(nextDistinctUrl(pass, 0, 1, 1)).toBe(pass[2]!.url);
    expect(nextDistinctUrl(pass, 5, 1, 1)).toBeNull();
    expect(nextDistinctUrl(pass, 5, 2, 1)).toBe(pass[0]!.url);
  });

  it("reports progress for the player", () => {
    expect(progressOf(pass, { index: 3, round: 2 }, { verseRepeat: 2, rangeRepeat: 0 })).toEqual({
      verseKey: "79:21", verse: 2, verses: 3, repeat: 2, repeats: 2, round: 2, rounds: 0, intro: null,
    });
    expect(progressOf(pass, { index: 99, round: 1 }, { verseRepeat: 1, rangeRepeat: 1 })).toBeNull();
  });
});
