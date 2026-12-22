import { resolveAudioUrl } from "../../shared/lib/quran/audio";

/** Turns relative audio paths into absolute https URLs for the configured upstream. */
export function absolutizeAudio(body: unknown, base: string): unknown {
  if (typeof body !== "object" || body === null || !Array.isArray((body as { audio_files?: unknown }).audio_files)) return body;
  const files = (body as { audio_files: { verse_key?: unknown; url?: unknown }[] }).audio_files;
  return {
    ...body,
    audio_files: files
      .map((f) => ({ verse_key: f.verse_key, url: typeof f.url === "string" ? resolveAudioUrl(f.url, base) : null }))
      .filter((f) => typeof f.verse_key === "string" && f.url),
  };
}
