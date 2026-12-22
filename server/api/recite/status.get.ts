// Whether the more accurate check on the speech server is available.

import { readSpeechConfig, speechServerUp } from "../../lib/speech";

let cached: { at: number; up: boolean } | null = null;
const CACHE_MS = 30_000;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const config = readSpeechConfig();
  if (!config) return { configured: false, available: false };
  if (!cached || Date.now() - cached.at > CACHE_MS) cached = { at: Date.now(), up: await speechServerUp(config) };
  return { configured: true, available: cached.up };
});
