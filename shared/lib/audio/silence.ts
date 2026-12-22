// Finds where the recitation starts and ends inside a verse file.
//
// Most "one file per verse" recordings have half a second or more of silence
// before and after the verse. Played back to back, those silences add up to a
// stop between verses. The player uses these bounds to start each verse where
// the voice starts and move on shortly after it ends, keeping a short natural
// breath between verses.

export interface SpeechBounds {
  /** Where to start playing, in ms from the start of the file. */
  startMs: number;
  /** Where to move on to the next verse, in ms from the start of the file. */
  endMs: number;
}

export interface SilenceOptions {
  /** Analysis window, ms. */
  windowMs?: number;
  /** A window counts as voice when its level is within this many dB of the loudest window. */
  rangeDb?: number;
  /** Levels below this (0..1 RMS) are always silence. */
  floor?: number;
  /** Voice must last this long to count, ms (ignores clicks). */
  minRunMs?: number;
  /** Silence kept before the voice, ms. */
  leadMs?: number;
  /** Silence kept after the voice (the breath between verses), ms. */
  tailMs?: number;
}

const DEFAULTS: Required<SilenceOptions> = {
  windowMs: 10,
  rangeDb: 40,
  floor: 0.002,
  minRunMs: 30,
  leadMs: 40,
  tailMs: 220,
};

/** Trimming less than this isn't worth a seek. */
const MIN_SAVING_MS = 80;

/**
 * Returns the playable part of a verse recording, or null when the file has
 * no clear silence to trim (or no voice at all).
 */
export function findSpeechBounds(samples: Float32Array, sampleRate: number, options: SilenceOptions = {}): SpeechBounds | null {
  const o = { ...DEFAULTS, ...options };
  const win = Math.max(1, Math.round((sampleRate * o.windowMs) / 1000));
  const count = Math.floor(samples.length / win);
  if (count === 0) return null;
  const levels = new Float32Array(count);
  let peak = 0;
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let i = w * win; i < (w + 1) * win; i++) sum += samples[i]! * samples[i]!;
    const rms = Math.sqrt(sum / win);
    levels[w] = rms;
    if (rms > peak) peak = rms;
  }
  const threshold = Math.max(o.floor, peak * 10 ** (-o.rangeDb / 20));
  if (peak <= o.floor) return null;
  const run = Math.max(1, Math.round(o.minRunMs / o.windowMs));

  let first = -1;
  for (let w = 0, streak = 0; w < count; w++) {
    streak = levels[w]! >= threshold ? streak + 1 : 0;
    if (streak >= run) {
      first = w - run + 1;
      break;
    }
  }
  let last = -1;
  for (let w = count - 1, streak = 0; w >= 0; w--) {
    streak = levels[w]! >= threshold ? streak + 1 : 0;
    if (streak >= run) {
      last = w + run - 1;
      break;
    }
  }
  if (first < 0 || last < first) return null;

  const durationMs = (samples.length / sampleRate) * 1000;
  const startMs = Math.max(0, first * o.windowMs - o.leadMs);
  const endMs = Math.min(durationMs, (last + 1) * o.windowMs + o.tailMs);
  if (startMs < MIN_SAVING_MS && durationMs - endMs < MIN_SAVING_MS) return null;
  return { startMs: Math.round(startMs), endMs: Math.round(endMs) };
}
