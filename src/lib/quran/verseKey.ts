import { TOTAL_CHAPTERS, VERSE_COUNTS } from "./constants";

export interface VerseRef {
  chapter: number;
  verse: number;
}

export function isValidChapter(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= TOTAL_CHAPTERS;
}

export function versesInChapter(chapter: number): number {
  return isValidChapter(chapter) ? (VERSE_COUNTS[chapter - 1] ?? 0) : 0;
}

export function isValidVerse(chapter: number, verse: number): boolean {
  return isValidChapter(chapter) && Number.isInteger(verse) && verse >= 1 && verse <= versesInChapter(chapter);
}

/** Parses "2:255" (also "2.255", "2 : 255") into a reference; null if invalid. */
export function parseVerseKey(input: string): VerseRef | null {
  const m = /^\s*(\d{1,3})\s*[:.]\s*(\d{1,3})\s*$/.exec(input);
  if (!m) return null;
  const chapter = Number(m[1]);
  const verse = Number(m[2]);
  return isValidVerse(chapter, verse) ? { chapter, verse } : null;
}

export function toVerseKey(ref: VerseRef): string {
  return `${ref.chapter}:${ref.verse}`;
}

/** Parses a route segment that must be an integer in [min, max]. */
export function parseIntInRange(value: string | undefined, min: number, max: number): number | null {
  if (value === undefined || !/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}
