// Measures the silence at the start and end of saved verse files (see
// shared/lib/audio/silence.ts) so the player can run verses into each other
// like one continuous recitation. Only files already saved on the device are
// measured, so this never downloads anything twice.

import { findSpeechBounds, type SpeechBounds } from "#shared/lib/audio/silence";
import { audioStore } from "./audioStore";

/** Verse files are small; anything bigger is a whole surah and has its own timings. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Decoding at a low rate is enough to hear where the voice is, and uses less memory. */
const DECODE_RATE = 8000;

const known = new Map<string, SpeechBounds | null>();
const pending = new Map<string, Promise<SpeechBounds | null>>();

/** Bounds already measured for this file: undefined if not measured yet, null if there's nothing to trim. */
export function speechBoundsOf(url: string): SpeechBounds | null | undefined {
  return known.get(url);
}

/** Measures a saved file once. Resolves to null when it can't be measured. */
export function measureSpeechBounds(url: string): Promise<SpeechBounds | null> {
  if (known.has(url)) return Promise.resolve(known.get(url)!);
  const running = pending.get(url);
  if (running) return running;
  const job = measure(url)
    .catch(() => null)
    .then((b) => {
      known.set(url, b);
      pending.delete(url);
      return b;
    });
  pending.set(url, job);
  return job;
}

async function measure(url: string): Promise<SpeechBounds | null> {
  if (typeof OfflineAudioContext === "undefined" || !audioStore.has(url)) return null;
  const bytes = await audioStore.bytes(url);
  if (bytes.byteLength > MAX_BYTES) return null;
  const ctx = new OfflineAudioContext(1, 1, DECODE_RATE);
  const buffer = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return findSpeechBounds(buffer.getChannelData(0), buffer.sampleRate);
}
