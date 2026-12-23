// The short introduction played when a surah starts from its first verse:
// the surah's name and whether it is Makki or Madani (spoken by the device),
// then Bismillah in the reciter's own voice, then the surah.

import { surahInfo, revelationLabel } from "../quran/surahs";
import type { SurahTrack, TrackVerse } from "./tracks";
import type { RangePart, RepeatSettings } from "./timeline";

export type IntroKind = "name" | "bismillah";

export interface IntroOptions {
  /** Say the surah's name and where it was revealed. */
  name: boolean;
  /** Play Bismillah before the first verse. */
  bismillah: boolean;
}

export interface IntroSettings {
  /** For normal listening (every verse once, the passage once). */
  listen: IntroOptions;
  /** When verses or the passage repeat. */
  repeat: IntroOptions;
}

export const DEFAULT_INTRO: IntroSettings = {
  listen: { name: true, bismillah: true },
  repeat: { name: false, bismillah: false },
};

/** Repeating means a verse or the passage plays more than once. */
export function isRepeating(repeat: RepeatSettings): boolean {
  return repeat.verseRepeat > 1 || repeat.rangeRepeat !== 1;
}

/** Which parts of the intro to play for these repeats, or null for none. */
export function introFor(settings: IntroSettings, repeat: RepeatSettings): IntroOptions | null {
  const o = isRepeating(repeat) ? settings.repeat : settings.listen;
  return o.name || o.bismillah ? { name: o.name, bismillah: o.bismillah } : null;
}

/**
 * A part starts its surah from the beginning when it starts at verse 1 and
 * goes on past it. Tapping verse 1 alone plays just that verse.
 */
export function startsSurah(part: RangePart): boolean {
  return part.from === 1 && part.to > 1;
}

/** Surah 1's Bismillah is its first verse, and surah 9 has none. */
export function hasOwnBismillah(chapter: number): boolean {
  return chapter !== 1 && chapter !== 9;
}

/**
 * A whole-surah file whose first verse starts this late has the reciter's
 * opening (Bismillah, sometimes with the isti'adha) recorded before it.
 */
export const OPENING_MIN_MS = 1500;

/**
 * Where the reciter's Bismillah for this surah is:
 * - a whole-surah file with time before verse 1: that opening, from the
 *   surah's own file (no extra download, and it runs straight into verse 1);
 * - otherwise the reciter's first verse of Al-Fatihah, which is Bismillah.
 * Null when the surah has no separate Bismillah, or the surah file has no
 * verse timings (it then plays from its start, opening included).
 */
export function bismillahSource(track: SurahTrack, fatiha: SurahTrack | null): TrackVerse | null {
  if (!hasOwnBismillah(track.chapter)) return null;
  if (track.singleFile && !track.hasTimings) return null;
  const first = track.verses[0];
  if (track.singleFile && first && first.verseKey === `${track.chapter}:1` && (first.startMs ?? 0) >= OPENING_MIN_MS) {
    return { verseKey: first.verseKey, url: first.url, startMs: 0, endMs: first.startMs };
  }
  if (!fatiha || (fatiha.singleFile && !fatiha.hasTimings)) return null;
  const v = fatiha.verses.find((x) => x.verseKey === "1:1");
  return v ? { ...v } : null;
}

/** Whether Al-Fatihah's audio is needed for any Bismillah in this request. */
export function needsFatiha(tracks: SurahTrack[], parts: RangePart[], options: IntroOptions | null | undefined): boolean {
  if (!options?.bismillah) return false;
  return parts.some((p) => {
    if (!startsSurah(p) || !hasOwnBismillah(p.chapter)) return false;
    const t = tracks.find((x) => x.chapter === p.chapter);
    if (!t) return false;
    if (t.singleFile && !t.hasTimings) return false;
    return bismillahSource(t, null) === null;
  });
}

export interface Announcement {
  /** Shown on screen, e.g. "Surah Al-Mulk · Makki". */
  text: string;
  /** Said by an Arabic voice, e.g. "سورة الملك، مكية". */
  arabic: string;
  /** Said by any other voice, e.g. "Surah Al-Mulk. Revealed in Makkah." */
  english: string;
}

export function announcement(chapter: number): Announcement | null {
  const s = surahInfo(chapter);
  if (!s) return null;
  const madani = s.place === "madinah";
  return {
    text: `Surah ${s.name} · ${revelationLabel(s.place)}`,
    arabic: `سورة ${s.nameArabic}، ${madani ? "مدنية" : "مكية"}`,
    english: `Surah ${s.name.replace(/'/g, "")}. Revealed in ${madani ? "Madinah" : "Makkah"}.`,
  };
}
