import { describe, expect, it } from "vitest";
import { announcement, bismillahSource, DEFAULT_INTRO, introFor, isRepeating, needsFatiha, startsSurah } from "./intro";
import { buildPass, jumpVerse, planTransition, progressOf, type IntroPlan } from "./timeline";
import { islamicNetworkTrack, type SurahTrack } from "./tracks";
import { surahInfo, SURAH_COUNT } from "../quran/surahs";

const wholeSurah = (chapter: number, firstStartMs: number, count = 5): SurahTrack => ({
  reciterKey: "qc:3",
  chapter,
  singleFile: true,
  hasTimings: true,
  fileSize: 1000,
  verses: Array.from({ length: count }, (_, i) => ({ verseKey: `${chapter}:${i + 1}`, url: `https://a.test/${chapter}.mp3`, startMs: firstStartMs + i * 5000, endMs: firstStartMs + (i + 1) * 5000 })),
});
const noTimings = (chapter: number): SurahTrack => ({
  reciterKey: "qc:3", chapter, singleFile: true, hasTimings: false, fileSize: 1000,
  verses: [{ verseKey: `${chapter}:1`, url: `https://a.test/${chapter}.mp3`, startMs: null, endMs: null }],
});
const fatihaFiles = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 1)!;
const mulkFiles = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 67)!;

describe("surah names", () => {
  it("has all 114 surahs, 28 of them Madani", () => {
    expect(SURAH_COUNT).toBe(114);
    const madani = Array.from({ length: 114 }, (_, i) => surahInfo(i + 1)!).filter((s) => s.place === "madinah").map((s) => s.chapter);
    expect(madani).toEqual([2, 3, 4, 5, 8, 9, 13, 22, 24, 33, 47, 48, 49, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 76, 98, 99, 110]);
    expect(surahInfo(0)).toBeNull();
    expect(surahInfo(115)).toBeNull();
  });

  it("words the announcement in Arabic and English", () => {
    expect(announcement(67)).toEqual({ text: "Surah Al-Mulk · Makki", arabic: "سورة الملك، مكية", english: "Surah Al-Mulk. Revealed in Makkah." });
    expect(announcement(2)).toMatchObject({ text: "Surah Al-Baqarah · Madani", arabic: "سورة البقرة، مدنية" });
    expect(announcement(3)?.english).toBe("Surah Ali Imran. Revealed in Madinah.");
  });
});

describe("which intro plays", () => {
  it("is on for normal listening and off when repeating, by default", () => {
    expect(introFor(DEFAULT_INTRO, { verseRepeat: 1, rangeRepeat: 1 })).toEqual({ name: true, bismillah: true });
    expect(introFor(DEFAULT_INTRO, { verseRepeat: 3, rangeRepeat: 1 })).toBeNull();
    expect(introFor(DEFAULT_INTRO, { verseRepeat: 1, rangeRepeat: 0 })).toBeNull();
  });

  it("follows the person's choices for each mode", () => {
    const s = { listen: { name: false, bismillah: true }, repeat: { name: true, bismillah: false } };
    expect(introFor(s, { verseRepeat: 1, rangeRepeat: 1 })).toEqual({ name: false, bismillah: true });
    expect(introFor(s, { verseRepeat: 1, rangeRepeat: 2 })).toEqual({ name: true, bismillah: false });
    expect(introFor({ listen: { name: false, bismillah: false }, repeat: s.repeat }, { verseRepeat: 1, rangeRepeat: 1 })).toBeNull();
  });

  it("counts repeating as any verse or passage repeat", () => {
    expect(isRepeating({ verseRepeat: 1, rangeRepeat: 1 })).toBe(false);
    expect(isRepeating({ verseRepeat: 2, rangeRepeat: 1 })).toBe(true);
    expect(isRepeating({ verseRepeat: 1, rangeRepeat: 0 })).toBe(true);
  });

  it("only when a part starts at verse 1 and goes past it", () => {
    expect(startsSurah({ chapter: 67, from: 1, to: 30 })).toBe(true);
    expect(startsSurah({ chapter: 67, from: 1, to: 1 })).toBe(false);
    expect(startsSurah({ chapter: 67, from: 2, to: 30 })).toBe(false);
  });
});

describe("bismillahSource", () => {
  it("uses the reciter's own opening when a whole-surah file has one before verse 1", () => {
    expect(bismillahSource(wholeSurah(67, 6000), null)).toEqual({ verseKey: "67:1", url: "https://a.test/67.mp3", startMs: 0, endMs: 6000 });
  });

  it("otherwise uses the reciter's first verse of Al-Fatihah", () => {
    const fatiha = wholeSurah(1, 0, 7);
    expect(bismillahSource(wholeSurah(67, 0), fatiha)).toEqual(fatiha.verses[0]);
    expect(bismillahSource(mulkFiles, fatihaFiles)).toEqual(fatihaFiles.verses[0]);
    expect(bismillahSource(mulkFiles, null)).toBeNull();
  });

  it("has none for Al-Fatihah, At-Tawbah, or a surah file with no timings", () => {
    expect(bismillahSource(islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 1)!, fatihaFiles)).toBeNull();
    expect(bismillahSource(islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 9)!, fatihaFiles)).toBeNull();
    expect(bismillahSource(wholeSurah(9, 6000), null)).toBeNull();
    expect(bismillahSource(noTimings(67), fatihaFiles)).toBeNull();
    expect(bismillahSource(wholeSurah(67, 0), noTimings(1))).toBeNull();
  });

  it("only loads Al-Fatihah when a Bismillah needs it", () => {
    const parts = [{ chapter: 67, from: 1, to: 5 }];
    expect(needsFatiha([mulkFiles], parts, { name: true, bismillah: true })).toBe(true);
    expect(needsFatiha([mulkFiles], parts, { name: true, bismillah: false })).toBe(false);
    expect(needsFatiha([mulkFiles], [{ chapter: 67, from: 2, to: 5 }], { name: true, bismillah: true })).toBe(false);
    expect(needsFatiha([wholeSurah(67, 6000)], parts, { name: false, bismillah: true })).toBe(false);
    expect(needsFatiha([islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 9)!], [{ chapter: 9, from: 1, to: 5 }], { name: false, bismillah: true })).toBe(false);
    expect(needsFatiha([mulkFiles], parts, null)).toBe(false);
  });
});

describe("the intro in the play order", () => {
  const plan = (name: boolean, fatiha: SurahTrack | null = fatihaFiles): IntroPlan => ({
    name,
    bismillah: (c) => bismillahSource(c === 67 ? mulkFiles : islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", c)!, fatiha),
  });

  it("puts the name and Bismillah before verse 1, once however often verses repeat", () => {
    const pass = buildPass([mulkFiles], [{ chapter: 67, from: 1, to: 3 }], 2, plan(true));
    expect(pass.map((s) => [s.intro ?? "verse", s.verseKey, s.repeat, s.verseIndex])).toEqual([
      ["name", "67:1", 1, 0], ["bismillah", "67:1", 1, 0],
      ["verse", "67:1", 1, 0], ["verse", "67:1", 2, 0], ["verse", "67:2", 1, 1], ["verse", "67:2", 2, 1], ["verse", "67:3", 1, 2], ["verse", "67:3", 2, 2],
    ]);
    expect(pass[0]!.url).toBe("");
    expect(pass[1]!.url).toBe(fatihaFiles.verses[0]!.url);
    expect(progressOf(pass, { index: 1, round: 1 }, { verseRepeat: 2, rangeRepeat: 1 })).toMatchObject({ intro: "bismillah", verse: 1, verses: 3 });
  });

  it("leaves the intro out for a passage that doesn't start the surah, or with no plan", () => {
    expect(buildPass([mulkFiles], [{ chapter: 67, from: 2, to: 3 }], 1, plan(true)).some((s) => s.intro)).toBe(false);
    expect(buildPass([mulkFiles], [{ chapter: 67, from: 1, to: 3 }], 1).some((s) => s.intro)).toBe(false);
  });

  it("says At-Tawbah's name with no Bismillah, and Al-Fatihah's with its first verse as Bismillah", () => {
    const tawbah = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 9)!;
    expect(buildPass([tawbah], [{ chapter: 9, from: 1, to: 3 }], 1, plan(true)).map((s) => s.intro ?? s.verseKey)).toEqual(["name", "9:1", "9:2", "9:3"]);
    expect(buildPass([fatihaFiles], [{ chapter: 1, from: 1, to: 7 }], 1, plan(true)).map((s) => s.intro ?? s.verseKey).slice(0, 3)).toEqual(["name", "1:1", "1:2"]);
  });

  it("introduces each surah a passage starts from verse 1", () => {
    const naba = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 78)!;
    const naziat = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!;
    const pass = buildPass([naba, naziat], [{ chapter: 78, from: 39, to: 40 }, { chapter: 79, from: 1, to: 2 }], 1, plan(false));
    expect(pass.map((s) => s.intro ?? s.verseKey)).toEqual(["78:39", "78:40", "bismillah", "79:1", "79:2"]);
  });

  it("plays a whole-surah opening straight into verse 1", () => {
    const t = wholeSurah(67, 6000);
    const pass = buildPass([t], [{ chapter: 67, from: 1, to: 3 }], 1, { name: false, bismillah: (c) => (c === 67 ? bismillahSource(t, null) : null) });
    expect(planTransition(pass[0]!, pass[1]!)).toEqual({ kind: "continue" });
  });

  it("next skips the rest of the intro, and previous goes to verses, not intros", () => {
    const naba = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 78)!;
    const naziat = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!;
    const pass = buildPass([naba, naziat], [{ chapter: 78, from: 1, to: 2 }, { chapter: 79, from: 1, to: 2 }], 1, plan(true));
    // name78, bism78, 78:1, 78:2, name79, bism79, 79:1, 79:2
    expect(jumpVerse(pass, 0, 1)).toBe(2);
    expect(jumpVerse(pass, 1, 1)).toBe(2);
    expect(jumpVerse(pass, 0, -1)).toBeNull();
    expect(jumpVerse(pass, 3, 1)).toBe(4); // into the next surah's intro
    expect(jumpVerse(pass, 6, -1)).toBe(3); // back to 78:2
    expect(jumpVerse(pass, 4, -1)).toBe(3);
    expect(jumpVerse(pass, 7, -1)).toBe(6); // back to 79:1 itself
  });
});
