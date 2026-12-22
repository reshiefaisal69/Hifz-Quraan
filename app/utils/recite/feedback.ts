// The short sound and buzz when a mistake is found. The tone is made in the
// browser, so there is no sound file to download.

let ctx: AudioContext | null = null;

/** Call from a tap, so the browser allows sound later. */
export function primeSound(): void {
  if (typeof AudioContext === "undefined") return;
  ctx ??= new AudioContext();
  void ctx.resume();
}

export function playMistakeSound(): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  gain.connect(ctx.destination);
  for (const [freq, at] of [[660, 0], [440, 0.09]] as const) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t + at);
    osc.connect(gain);
    osc.start(t + at);
    osc.stop(t + at + 0.13);
  }
}

export function vibrate(): void {
  try {
    navigator.vibrate?.(60);
  } catch {
    // Not supported.
  }
}
