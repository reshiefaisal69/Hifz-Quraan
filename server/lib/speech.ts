// The app's side of the speech server (speech-server/ in this repo), which
// checks recitations with a bigger Quran-trained model than the one in the
// browser. The browser never talks to it directly: these routes add the
// secret token, cap the audio size and give up quickly, so the app can fall
// back to the model on the phone.
//
// SPEECH_SERVER_URL    e.g. https://1-2-3-4.sslip.io (no trailing slash)
// SPEECH_SERVER_TOKEN  the same long random value set on the server

export interface SpeechConfig {
  url: string;
  token: string;
}

/** 30 s of 16-bit, 16 kHz mono audio. */
export const MAX_AUDIO_BYTES = 16000 * 2 * 30;
export const TRANSCRIBE_TIMEOUT_MS = 12000;
export const HEALTH_TIMEOUT_MS = 2500;

export function readSpeechConfig(env: Record<string, string | undefined> = process.env): SpeechConfig | null {
  const url = env.SPEECH_SERVER_URL?.trim().replace(/\/+$/, "");
  const token = env.SPEECH_SERVER_TOKEN?.trim();
  if (!url || !token) return null;
  if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) return null;
  return { url, token };
}

export class SpeechError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "SpeechError";
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Sends 16-bit PCM to the speech server and returns its text. */
export async function transcribeOnServer(config: SpeechConfig, pcm: Uint8Array, fetchImpl: Fetch = fetch): Promise<{ text: string; ms: number | null }> {
  if (pcm.byteLength > MAX_AUDIO_BYTES) throw new SpeechError("Audio is too long.", 413);
  if (pcm.byteLength < 6400) throw new SpeechError("Audio is too short.", 400);
  let res: Response;
  try {
    res = await fetchImpl(`${config.url}/v1/transcribe`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/octet-stream" },
      body: pcm as unknown as BodyInit,
      signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
    });
  } catch {
    throw new SpeechError("The speech server didn't answer.", 504);
  }
  if (res.status === 503) throw new SpeechError("The speech server is busy.", 503);
  if (!res.ok) throw new SpeechError(`The speech server failed (${res.status}).`, 502);
  const body = (await res.json().catch(() => null)) as { text?: unknown; ms?: unknown } | null;
  if (!body || typeof body.text !== "string") throw new SpeechError("The speech server sent an unexpected answer.", 502);
  return { text: body.text, ms: typeof body.ms === "number" ? body.ms : null };
}

/** Whether the speech server is up (no token needed). */
export async function speechServerUp(config: SpeechConfig, fetchImpl: Fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(`${config.url}/healthz`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) return false;
    const body = (await res.json().catch(() => null)) as { ok?: unknown } | null;
    return body?.ok === true;
  } catch {
    return false;
  }
}
