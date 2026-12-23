// Says a surah's name and where it was revealed with the device's own voice
// (the Web Speech API). No recording of surah names comes with the reciters'
// audio, so this is the device speaking. An Arabic voice says it in Arabic;
// without one, the device's default voice says it in English. It never holds
// up the recitation: with no speech, or if the voice doesn't finish in time,
// it just moves on.

import type { Announcement } from "#shared/lib/audio/intro";

export type Speak = (a: Announcement, signal: AbortSignal) => Promise<void>;

/** Longest a name may take before the recitation goes on anyway. */
const MAX_SPEAK_MS = 7000;
/** How long to wait for the device's voices to load the first time. */
const VOICES_WAIT_MS = 1000;
/** A short pause when there is no voice, so the name can be read on screen. */
const SILENT_PAUSE_MS = 1200;

function voices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener?.("voiceschanged", done);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, VOICES_WAIT_MS);
    synth.addEventListener?.("voiceschanged", done);
  });
}

/** An Arabic voice if the device has one, preferring one that works offline. */
export function pickArabicVoice(list: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const arabic = list.filter((v) => v.lang.toLowerCase().startsWith("ar"));
  return arabic.find((v) => v.localService) ?? arabic[0] ?? null;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

export const speakAnnouncement: Speak = async (a, signal) => {
  const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return wait(SILENT_PAUSE_MS, signal);
  const arabic = pickArabicVoice(await voices(synth));
  if (signal.aborted) return;
  const u = new SpeechSynthesisUtterance(arabic ? a.arabic : a.english);
  if (arabic) {
    u.voice = arabic;
    u.lang = arabic.lang;
  } else {
    u.lang = "en";
  }
  u.rate = 0.9;
  await new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      synth.cancel();
      done();
    }, MAX_SPEAK_MS);
    u.onend = done;
    u.onerror = done;
    signal.addEventListener("abort", () => {
      synth.cancel();
      done();
    }, { once: true });
    synth.cancel();
    synth.speak(u);
  });
};
