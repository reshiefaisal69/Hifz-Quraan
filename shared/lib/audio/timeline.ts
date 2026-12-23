// Turns tracks, a verse range and repeat settings into the list of segments
// the player plays in order, and works out how to move from one segment to
// the next with as little gap as possible.

import type { SurahTrack, TrackVerse } from "./tracks";
import { versesInRange } from "./tracks";
import { startsSurah, type IntroKind } from "./intro";

export interface RangePart {
  chapter: number;
  from: number;
  to: number;
}

export interface Segment extends TrackVerse {
  /** Position of this verse in the range, from 0. */
  verseIndex: number;
  /** Which play of this verse this is, from 1. */
  repeat: number;
  /** Which pass over the whole range this is, from 1. */
  round: number;
  /**
   * Set on the intro before a surah: "name" has no audio (the device says
   * the surah's name), "bismillah" plays the reciter's Bismillah. Both carry
   * the verseKey and verseIndex of the surah's first verse, and play once
   * per round however many times each verse repeats.
   */
  intro?: IntroKind;
}

/** What to put before each surah that a part starts from its first verse. */
export interface IntroPlan {
  name: boolean;
  /** The reciter's Bismillah for a surah, or null for none. */
  bismillah: (chapter: number) => TrackVerse | null;
}

export interface RepeatSettings {
  /** Plays of each verse before moving on, 1..50. */
  verseRepeat: number;
  /** Passes over the range, 1..50, or 0 for "until I stop". */
  rangeRepeat: number;
}

export const MAX_REPEAT = 50;

export function clampRepeat(n: unknown, allowInfinite = false): number {
  if (allowInfinite && n === 0) return 0;
  if (typeof n !== "number" || !Number.isFinite(n)) return 1;
  return Math.min(MAX_REPEAT, Math.max(1, Math.floor(n)));
}

/** The segments for one pass over the range (rounds are applied by the player). */
export function buildPass(tracks: SurahTrack[], parts: RangePart[], verseRepeat: number, intro?: IntroPlan | null): Segment[] {
  const repeat = clampRepeat(verseRepeat);
  const out: Segment[] = [];
  let verseIndex = 0;
  for (const part of parts) {
    const track = tracks.find((t) => t.chapter === part.chapter);
    if (!track) continue;
    const verses = versesInRange(track, part.from, part.to);
    if (intro && verses.length && startsSurah(part)) {
      const verseKey = `${part.chapter}:1`;
      if (intro.name) out.push({ verseKey, url: "", startMs: null, endMs: null, verseIndex, repeat: 1, round: 1, intro: "name" });
      const b = intro.bismillah(part.chapter);
      if (b) out.push({ ...b, verseKey, verseIndex, repeat: 1, round: 1, intro: "bismillah" });
    }
    for (const v of verses) {
      for (let r = 1; r <= repeat; r++) out.push({ ...v, verseIndex, repeat: r, round: 1 });
      verseIndex++;
    }
  }
  return out;
}

export interface Position {
  /** Index into the pass. */
  index: number;
  /** Pass over the range, from 1. */
  round: number;
}

/** The next position, or null at the end. rangeRepeat 0 loops for ever. */
export function nextPosition(pos: Position, passLength: number, rangeRepeat: number): Position | null {
  if (passLength === 0) return null;
  if (pos.index + 1 < passLength) return { index: pos.index + 1, round: pos.round };
  if (rangeRepeat === 0 || pos.round < rangeRepeat) return { index: 0, round: pos.round + 1 };
  return null;
}

/**
 * Index of the first play of the next (delta 1) or previous (delta -1) verse.
 * Going forward into a new surah lands on its intro; from an intro, forward
 * skips to the surah's first verse. Going back lands on the verse itself.
 */
export function jumpVerse(pass: Segment[], index: number, delta: 1 | -1): number | null {
  const current = pass[index];
  if (!current) return null;
  if (current.intro && delta === 1) {
    const i = pass.findIndex((s, j) => j > index && !s.intro && s.verseIndex === current.verseIndex);
    return i === -1 ? null : i;
  }
  const target = current.intro ? current.verseIndex - 1 : current.verseIndex + delta;
  const i = pass.findIndex((s) => s.verseIndex === target && (delta === 1 || !s.intro));
  return i === -1 ? null : i;
}

export type Transition =
  /** Same file and the next segment starts where this one ends: keep playing. */
  | { kind: "continue" }
  /** Same file, different place: seek. */
  | { kind: "seek"; toMs: number }
  /** Another file: switch to it (preloaded if possible) and start at `toMs`. */
  | { kind: "switch"; toMs: number };

/**
 * How far apart two timed verses in one file can be and still play straight
 * through. Verse timings often leave a short gap (the reciter's breath) or
 * overlap a little; seeking over either is what makes playback stutter.
 */
const MAX_GAP_MS = 1500;
const MAX_OVERLAP_MS = 400;

export function planTransition(from: Segment | null, to: Segment): Transition {
  const start = to.startMs ?? 0;
  if (!from || from.url !== to.url) return { kind: "switch", toMs: start };
  if (from.endMs !== null && to.startMs !== null && (to.verseIndex !== from.verseIndex || from.intro)) {
    const gap = to.startMs - from.endMs;
    if (gap >= -MAX_OVERLAP_MS && gap <= MAX_GAP_MS) return { kind: "continue" };
  }
  return { kind: "seek", toMs: start };
}

/** The next segment that uses a different file from `index`, for preloading. */
export function nextDistinctUrl(pass: Segment[], index: number, rangeRepeat: number, round: number): string | null {
  const current = pass[index];
  if (!current) return null;
  let pos: Position | null = { index, round };
  for (let steps = 0; steps < pass.length + 1; steps++) {
    pos = nextPosition(pos, pass.length, rangeRepeat);
    if (!pos) return null;
    const seg = pass[pos.index]!;
    if (seg.url && seg.url !== current.url) return seg.url;
  }
  return null;
}

export interface Progress {
  verseKey: string;
  /** Verse number in the range, from 1, and how many verses the range has. */
  verse: number;
  verses: number;
  repeat: number;
  repeats: number;
  round: number;
  /** 0 means "until stopped". */
  rounds: number;
  /** Set while the surah's intro plays. */
  intro: IntroKind | null;
}

export function progressOf(pass: Segment[], pos: Position, repeat: RepeatSettings): Progress | null {
  const seg = pass[pos.index];
  if (!seg) return null;
  const verses = pass.length ? pass[pass.length - 1]!.verseIndex + 1 : 0;
  return {
    verseKey: seg.verseKey,
    verse: seg.verseIndex + 1,
    verses,
    repeat: seg.repeat,
    repeats: clampRepeat(repeat.verseRepeat),
    round: pos.round,
    rounds: clampRepeat(repeat.rangeRepeat, true),
    intro: seg.intro ?? null,
  };
}
