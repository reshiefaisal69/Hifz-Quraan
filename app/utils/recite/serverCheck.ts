// The more accurate check: sends a finished phrase to the app's speech
// server (a bigger Quran-trained model) through /api/recite/transcribe.
// Any failure returns null, and the caller uses the model on the phone
// instead; after a failure the server is left alone for a while, so a
// sleeping or busy server doesn't slow every phrase down.

import { reactive, readonly } from "vue";

export type ServerStatus = "unknown" | "available" | "unavailable" | "not-set-up";

const state = reactive({ status: "unknown" as ServerStatus, lastMs: null as number | null });
export const speechServerState = readonly(state);

let skipUntil = 0;
/** Wait after a failure before trying the server again. */
const RETRY_AFTER_MS = 60_000;
/** A busy server is tried again sooner. */
const RETRY_BUSY_MS = 15_000;
/** Longer than this and the phone's model is used instead. */
const TIMEOUT_MS = 14_000;

export async function refreshSpeechServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch("/api/recite/status", { headers: { Accept: "application/json" } });
    const body = (await res.json()) as { configured?: boolean; available?: boolean };
    state.status = !body.configured ? "not-set-up" : body.available ? "available" : "unavailable";
  } catch {
    state.status = "unavailable";
  }
  if (state.status === "available") skipUntil = 0;
  return state.status;
}

/** 16-bit little-endian PCM, half the size of float samples. */
export function toPcm16(audio: Float32Array): Uint8Array {
  const out = new DataView(new ArrayBuffer(audio.length * 2));
  for (let i = 0; i < audio.length; i++) {
    const s = Math.max(-1, Math.min(1, audio[i]!));
    out.setInt16(i * 2, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
  }
  return new Uint8Array(out.buffer);
}

/** The server's text for 16 kHz audio, or null to use the phone's model. */
export async function transcribeWithServer(audio: Float32Array, now = Date.now): Promise<string | null> {
  if (state.status !== "available" || now() < skipUntil) return null;
  const started = now();
  try {
    const res = await fetch("/api/recite/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: toPcm16(audio) as unknown as BodyInit,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      skipUntil = now() + (res.status === 503 ? RETRY_BUSY_MS : RETRY_AFTER_MS);
      return null;
    }
    const body = (await res.json()) as { text?: unknown };
    if (typeof body.text !== "string") throw new Error("bad answer");
    state.lastMs = now() - started;
    return body.text;
  } catch {
    skipUntil = now() + RETRY_AFTER_MS;
    return null;
  }
}

/** For tests. */
export function resetSpeechServer(status: ServerStatus = "unknown"): void {
  state.status = status;
  state.lastMs = null;
  skipUntil = 0;
}
