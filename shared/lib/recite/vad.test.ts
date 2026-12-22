import { describe, expect, it } from "vitest";
import { VoiceDetector, type VoiceEvent } from "./vad";

const RATE = 16000;
const silence = (ms: number, level = 0.001) => Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => level * Math.sin(i * 0.9));
const voice = (ms: number, amp = 0.2) => Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => amp * Math.sin((2 * Math.PI * 180 * i) / RATE));

function feed(d: VoiceDetector, ...parts: Float32Array[]): VoiceEvent[] {
  return parts.flatMap((p) => d.push(p));
}

describe("VoiceDetector", () => {
  it("finds an utterance between pauses", () => {
    const d = new VoiceDetector();
    const ev = feed(d, silence(1000), voice(1500), silence(800));
    expect(ev.map((e) => e.type)).toEqual(["start", "end"]);
    const end = ev[1] as { type: "end"; audio: Float32Array };
    const ms = (end.audio.length / RATE) * 1000;
    expect(ms).toBeGreaterThan(1500);
    expect(ms).toBeLessThan(1500 + 250 + 450 + 100);
  });

  it("splits two utterances at a pause", () => {
    const d = new VoiceDetector();
    const ev = feed(d, silence(500), voice(1000), silence(600), voice(1000), silence(600));
    expect(ev.map((e) => e.type)).toEqual(["start", "end", "start", "end"]);
  });

  it("keeps a short breath inside one utterance", () => {
    const d = new VoiceDetector();
    const ev = feed(d, silence(500), voice(1000), silence(200), voice(1000), silence(600));
    expect(ev.map((e) => e.type)).toEqual(["start", "end"]);
  });

  it("ignores a short click", () => {
    const d = new VoiceDetector();
    expect(feed(d, silence(500), voice(60), silence(1000))).toEqual([]);
  });

  it("adapts to a noisy room", () => {
    const d = new VoiceDetector();
    const ev = feed(d, silence(2000, 0.02), voice(1000, 0.3), silence(800, 0.02));
    expect(ev.map((e) => e.type)).toEqual(["start", "end"]);
  });

  it("gives the utterance so far, and on stop", () => {
    const d = new VoiceDetector();
    feed(d, silence(300), voice(800));
    expect(d.current()?.length).toBeGreaterThan(RATE * 0.5);
    expect(d.flush()).not.toBeNull();
    expect(d.isSpeaking).toBe(false);
    expect(d.current()).toBeNull();
  });

  it("cuts very long utterances", () => {
    const d = new VoiceDetector({ maxUtteranceMs: 2000 });
    const ev = feed(d, silence(300), voice(5000));
    expect(ev.filter((e) => e.type === "end").length).toBeGreaterThanOrEqual(2);
  });
});
