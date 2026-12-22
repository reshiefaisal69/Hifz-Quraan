import { describe, expect, it } from "vitest";
import { findSpeechBounds } from "./silence";

const RATE = 8000;

/** Silence, then a tone, then silence (lengths in ms). */
function clip(leadMs: number, voiceMs: number, tailMs: number, opts: { noise?: number; amp?: number } = {}): Float32Array {
  const n = (ms: number) => Math.round((RATE * ms) / 1000);
  const out = new Float32Array(n(leadMs) + n(voiceMs) + n(tailMs));
  const noise = opts.noise ?? 0;
  for (let i = 0; i < out.length; i++) out[i] = noise * Math.sin(i * 1.7);
  const amp = opts.amp ?? 0.5;
  for (let i = 0; i < n(voiceMs); i++) out[n(leadMs) + i] = amp * Math.sin((2 * Math.PI * 220 * i) / RATE);
  return out;
}

describe("findSpeechBounds", () => {
  it("cuts the silence before and after the voice, keeping a short breath", () => {
    const b = findSpeechBounds(clip(600, 3000, 900), RATE)!;
    expect(b.startMs).toBeGreaterThanOrEqual(540);
    expect(b.startMs).toBeLessThanOrEqual(600);
    expect(b.endMs).toBeGreaterThanOrEqual(3600 + 200);
    expect(b.endMs).toBeLessThanOrEqual(3600 + 260);
  });

  it("ignores quiet background hiss below the voice", () => {
    const b = findSpeechBounds(clip(500, 2000, 800, { noise: 0.001 }), RATE)!;
    expect(b.startMs).toBeGreaterThan(400);
    expect(b.endMs).toBeLessThan(2500 + 300);
  });

  it("ignores a single click in the silence", () => {
    const s = clip(800, 2000, 800);
    s[Math.round(RATE * 0.1)] = 0.9; // one-sample click near the start
    const b = findSpeechBounds(s, RATE)!;
    expect(b.startMs).toBeGreaterThan(700);
  });

  it("leaves a file alone when there is little silence to cut", () => {
    expect(findSpeechBounds(clip(20, 2000, 30), RATE)).toBeNull();
  });

  it("returns null for silence or an empty file", () => {
    expect(findSpeechBounds(new Float32Array(RATE), RATE)).toBeNull();
    expect(findSpeechBounds(new Float32Array(0), RATE)).toBeNull();
  });

  it("never ends past the file", () => {
    const b = findSpeechBounds(clip(500, 2000, 100), RATE)!;
    expect(b.endMs).toBeLessThanOrEqual(2600);
  });
});
