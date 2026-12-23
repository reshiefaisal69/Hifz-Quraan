import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickArabicVoice, speakAnnouncement } from "./announce";
import { announcement } from "#shared/lib/audio/intro";

const voice = (lang: string, localService = true) => ({ lang, localService, name: lang, default: false, voiceURI: lang }) as SpeechSynthesisVoice;

class FakeUtterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = "";
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

function fakeSynth(list: SpeechSynthesisVoice[], { ends = true } = {}) {
  const spoken: FakeUtterance[] = [];
  return {
    spoken,
    cancel: vi.fn(),
    getVoices: () => list,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    speak: (u: FakeUtterance) => {
      spoken.push(u);
      if (ends) queueMicrotask(() => u.onend?.());
    },
  };
}

const mulk = announcement(67)!;

beforeEach(() => {
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete (window as { speechSynthesis?: unknown }).speechSynthesis;
});

describe("speakAnnouncement", () => {
  it("prefers an Arabic voice on the device", () => {
    expect(pickArabicVoice([voice("en-US"), voice("ar-SA", false), voice("ar-EG")])?.lang).toBe("ar-EG");
    expect(pickArabicVoice([voice("en-US")])).toBeNull();
  });

  it("says it in Arabic with an Arabic voice", async () => {
    const synth = fakeSynth([voice("en-US"), voice("ar-SA")]);
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    await speakAnnouncement(mulk, new AbortController().signal);
    expect(synth.spoken.map((u) => [u.text, u.lang])).toEqual([["سورة الملك، مكية", "ar-SA"]]);
  });

  it("says it in English without one", async () => {
    const synth = fakeSynth([voice("en-GB")]);
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    await speakAnnouncement(mulk, new AbortController().signal);
    expect(synth.spoken[0]!.text).toBe("Surah Al-Mulk. Revealed in Makkah.");
  });

  it("moves on if the voice never finishes, or when stopped", async () => {
    vi.useFakeTimers();
    const synth = fakeSynth([voice("ar-SA")], { ends: false });
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    const done = vi.fn();
    void speakAnnouncement(mulk, new AbortController().signal).then(done);
    await vi.advanceTimersByTimeAsync(6900);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalled();

    const stop = new AbortController();
    const stopped = vi.fn();
    void speakAnnouncement(mulk, stop.signal).then(stopped);
    await vi.advanceTimersByTimeAsync(0);
    stop.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toHaveBeenCalled();
    expect(synth.cancel).toHaveBeenCalled();
  });

  it("pauses briefly instead when the device can't speak", async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    void speakAnnouncement(mulk, new AbortController().signal).then(done);
    await vi.advanceTimersByTimeAsync(1100);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalled();
  });
});
