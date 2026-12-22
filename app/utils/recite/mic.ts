// Opens the microphone and hands over its audio as 16 kHz samples, the rate
// the speech model expects. Nothing is recorded or sent anywhere.

const TARGET_RATE = 16000;
/** Samples per message from the audio thread (about 0.13 s). */
const CHUNK = 2048;

const TAP = `
class HifzTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${CHUNK}); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("hifz-tap", HifzTap);
`;

export interface Mic {
  close(): void;
}

export class MicError extends Error {}

/** Simple downsampling by averaging (the speech model doesn't need more). */
export function downsample(input: Float32Array, fromRate: number, toRate = TARGET_RATE): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let k = start; k < end; k++) sum += input[k]!;
    out[i] = end > start ? sum / (end - start) : 0;
  }
  return out;
}

export async function openMic(onSamples: (samples: Float32Array) => void): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("This browser can't use the microphone.");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    throw new MicError(
      name === "NotAllowedError"
        ? "Microphone access is off for this site. Allow it in your browser's site settings, then try again."
        : "Couldn't open the microphone.",
    );
  }

  let ctx: AudioContext;
  let source: MediaStreamAudioSourceNode;
  try {
    ctx = new AudioContext({ sampleRate: TARGET_RATE });
    source = ctx.createMediaStreamSource(stream);
  } catch {
    // Some browsers can't mix rates: take the device rate and convert.
    ctx = new AudioContext();
    source = ctx.createMediaStreamSource(stream);
  }
  const rate = ctx.sampleRate;
  const emit = (chunk: Float32Array) => onSamples(downsample(chunk, rate));

  let node: AudioNode;
  if (ctx.audioWorklet) {
    const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const tap = new AudioWorkletNode(ctx, "hifz-tap");
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => emit(e.data);
    node = tap;
  } else {
    const proc = ctx.createScriptProcessor(CHUNK, 1, 1);
    proc.onaudioprocess = (e) => emit(e.inputBuffer.getChannelData(0).slice(0));
    node = proc;
  }
  // Connect through a silent gain so the audio runs without being heard.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);
  await ctx.resume();

  return {
    close() {
      stream.getTracks().forEach((t) => t.stop());
      source.disconnect();
      node.disconnect();
      void ctx.close();
    },
  };
}
