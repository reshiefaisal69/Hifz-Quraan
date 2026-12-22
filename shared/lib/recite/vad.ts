// A simple voice detector: splits microphone audio into utterances at pauses,
// so each piece can be checked as soon as you pause. It follows the room's
// background noise level, so it works in a quiet room and a noisy one.

export interface VoiceDetectorOptions {
  sampleRate?: number;
  frameMs?: number;
  /** A pause this long ends an utterance. */
  endSilenceMs?: number;
  /** Shorter sounds (a cough, a tap) are ignored. */
  minSpeechMs?: number;
  /** Audio kept from just before speech starts, so the first sound isn't cut. */
  preRollMs?: number;
  /** Long utterances are cut here (the speech model listens 30 s at most). */
  maxUtteranceMs?: number;
}

export type VoiceEvent = { type: "start" } | { type: "end"; audio: Float32Array };

const DEFAULTS: Required<VoiceDetectorOptions> = {
  sampleRate: 16000,
  frameMs: 30,
  endSilenceMs: 450,
  minSpeechMs: 200,
  preRollMs: 250,
  maxUtteranceMs: 25000,
};

/** Speech must be this many times louder than the background. */
const SPEECH_RATIO = 3;
/** Below this level (RMS) nothing counts as speech, however quiet the room. */
const MIN_LEVEL = 0.006;
/** The first moments after the microphone opens are used to measure the room. */
const CALIBRATION_MS = 400;

export class VoiceDetector {
  private o: Required<VoiceDetectorOptions>;
  private frameLen: number;
  private pending: number[] = [];
  private noise = 0.004;
  private calibration: number[] = [];
  private calibrated = false;
  private speaking = false;
  private loudFrames = 0;
  private quietFrames = 0;
  private preRoll: Float32Array[] = [];
  private utterance: Float32Array[] = [];
  private utteranceLen = 0;

  constructor(options: VoiceDetectorOptions = {}) {
    this.o = { ...DEFAULTS, ...options };
    this.frameLen = Math.round((this.o.sampleRate * this.o.frameMs) / 1000);
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** Background level, for showing a level meter. */
  get noiseLevel(): number {
    return this.noise;
  }

  /** Feeds microphone samples; returns what happened. */
  push(samples: Float32Array): VoiceEvent[] {
    const events: VoiceEvent[] = [];
    for (let i = 0; i < samples.length; i++) {
      this.pending.push(samples[i]!);
      if (this.pending.length === this.frameLen) {
        const frame = Float32Array.from(this.pending);
        this.pending.length = 0;
        this.frame(frame, events);
      }
    }
    return events;
  }

  /** The utterance so far, while speaking (for a live check). */
  current(): Float32Array | null {
    return this.speaking ? concat(this.utterance, this.utteranceLen) : null;
  }

  /** Ends any utterance in progress (when the person presses stop). */
  flush(): Float32Array | null {
    if (!this.speaking) return null;
    const audio = concat(this.utterance, this.utteranceLen);
    this.reset();
    return audio;
  }

  private frame(frame: Float32Array, events: VoiceEvent[]): void {
    let sum = 0;
    for (const s of frame) sum += s * s;
    const level = Math.sqrt(sum / frame.length);
    if (!this.calibrated) {
      this.calibration.push(level);
      if (this.calibration.length * this.o.frameMs >= CALIBRATION_MS) {
        const sorted = [...this.calibration].sort((a, b) => a - b);
        this.noise = Math.max(0.001, sorted[Math.floor(sorted.length / 2)]!);
        this.calibrated = true;
      }
      return;
    }
    const loud = level > Math.max(this.noise * SPEECH_RATIO, MIN_LEVEL);
    if (!loud) this.noise = this.noise * 0.95 + level * 0.05;
    else if (!this.speaking) this.noise = this.noise * 0.999 + level * 0.001;

    const framesFor = (ms: number) => Math.max(1, Math.round(ms / this.o.frameMs));
    if (!this.speaking) {
      this.preRoll.push(frame);
      if (this.preRoll.length > framesFor(this.o.preRollMs) + framesFor(this.o.minSpeechMs)) this.preRoll.shift();
      this.loudFrames = loud ? this.loudFrames + 1 : 0;
      if (this.loudFrames >= framesFor(this.o.minSpeechMs)) {
        this.speaking = true;
        this.quietFrames = 0;
        this.utterance = [...this.preRoll];
        this.utteranceLen = this.utterance.reduce((n, f) => n + f.length, 0);
        this.preRoll = [];
        events.push({ type: "start" });
      }
      return;
    }
    this.utterance.push(frame);
    this.utteranceLen += frame.length;
    this.quietFrames = loud ? 0 : this.quietFrames + 1;
    const tooLong = (this.utteranceLen / this.o.sampleRate) * 1000 >= this.o.maxUtteranceMs;
    if (this.quietFrames >= framesFor(this.o.endSilenceMs) || tooLong) {
      events.push({ type: "end", audio: concat(this.utterance, this.utteranceLen) });
      this.reset();
    }
  }

  private reset(): void {
    this.speaking = false;
    this.loudFrames = 0;
    this.quietFrames = 0;
    this.utterance = [];
    this.utteranceLen = 0;
    this.preRoll = [];
  }
}

function concat(parts: Float32Array[], length: number): Float32Array {
  const out = new Float32Array(length);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
