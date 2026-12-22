// Checks a piece of recitation on the speech server. Body: 16-bit, 16 kHz
// mono PCM. 503 when no server is set up or it can't help right now; the app
// then uses the model on the phone. Audio is passed on and not kept.

import { MAX_AUDIO_BYTES, SpeechError, readSpeechConfig, transcribeOnServer } from "../../lib/speech";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const config = readSpeechConfig();
  if (!config) throw createError({ statusCode: 503, statusMessage: "No speech server is set up." });
  const length = Number(getRequestHeader(event, "content-length") || 0);
  if (length > MAX_AUDIO_BYTES) throw createError({ statusCode: 413, statusMessage: "Audio is too long." });
  const body = await readRawBody(event, false);
  if (!body) throw createError({ statusCode: 400, statusMessage: "No audio." });
  try {
    return await transcribeOnServer(config, new Uint8Array(body));
  } catch (e) {
    const status = e instanceof SpeechError ? e.status : 502;
    // The app treats anything but 200 as "use the phone's model".
    throw createError({ statusCode: status, statusMessage: e instanceof Error ? e.message : "Speech server error." });
  }
});
