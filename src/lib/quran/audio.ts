import { WORD_AUDIO_BASE } from "./constants";

/** Base for relative ayah audio paths returned by the recitation endpoints. */
export const VERSE_AUDIO_BASE = "https://verses.quran.com/";

/**
 * Resolves an audio path from the API to an absolute https URL.
 * - absolute https URLs are kept, http is upgraded
 * - protocol-relative URLs get https:
 * - relative paths resolve against `base`
 * Anything else (javascript:, data:, ..) returns null.
 */
export function resolveAudioUrl(url: string | null | undefined, base: string = VERSE_AUDIO_BASE): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  let resolved: URL;
  try {
    if (trimmed.startsWith("//")) resolved = new URL(`https:${trimmed}`);
    else if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) resolved = new URL(trimmed);
    else resolved = new URL(trimmed.replace(/^\/+/, ""), base);
  } catch {
    return null;
  }
  if (resolved.protocol === "http:") resolved.protocol = "https:";
  if (resolved.protocol !== "https:") return null;
  return resolved.toString();
}

export function resolveWordAudioUrl(url: string | null | undefined): string | null {
  return resolveAudioUrl(url, WORD_AUDIO_BASE);
}

export interface RepeatOptions {
  /** How many times each verse is played before moving on (>= 1). */
  verseRepeat: number;
  /** How many times the whole range is played (>= 1). */
  rangeRepeat: number;
}

export interface QueueItem {
  verseKey: string;
  url: string;
}

/**
 * Builds the play queue for a range of verses with repeats, used for
 * listening and memorisation. Verses with no audio are skipped.
 */
export function buildPlayQueue(
  files: { verse_key: string; url: string }[],
  options: RepeatOptions,
  range?: { from: string; to: string },
  base: string = VERSE_AUDIO_BASE,
): QueueItem[] {
  const verseRepeat = clampRepeat(options.verseRepeat);
  const rangeRepeat = clampRepeat(options.rangeRepeat);
  let selected = [...files].sort((a, b) => compareVerseKeys(a.verse_key, b.verse_key));
  if (range) {
    selected = selected.filter(
      (f) => compareVerseKeys(f.verse_key, range.from) >= 0 && compareVerseKeys(f.verse_key, range.to) <= 0,
    );
  }
  const once: QueueItem[] = [];
  for (const file of selected) {
    const url = resolveAudioUrl(file.url, base);
    if (!url) continue;
    for (let i = 0; i < verseRepeat; i++) once.push({ verseKey: file.verse_key, url });
  }
  const queue: QueueItem[] = [];
  for (let i = 0; i < rangeRepeat; i++) queue.push(...once);
  return queue;
}

function clampRepeat(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(50, Math.max(1, Math.floor(n)));
}

export function compareVerseKeys(a: string, b: string): number {
  const [ac = 0, av = 0] = a.split(":").map(Number);
  const [bc = 0, bv = 0] = b.split(":").map(Number);
  return ac - bc || av - bv;
}
