// Saving a reciter's surah or verse range for offline listening, and saving
// it as one MP3 file where the audio source's terms allow it.

import type { Reciter } from "#shared/lib/audio/reciters";
import { versesInRange } from "#shared/lib/audio/tracks";
import { downloadId, type DownloadEntry } from "#shared/lib/audio/store";
import { joinMp3, safeFileName } from "#shared/lib/audio/mp3";
import { clampRepeat } from "#shared/lib/audio/timeline";
import { VERSE_COUNTS } from "#shared/lib/quran/constants";
import { loadTrack } from "./audioSources";
import { audioStore, CorsBlockedError } from "./audioStore";

export interface DownloadRequest {
  reciter: Reciter;
  chapter: number;
  chapterName: string;
  from: number;
  to: number;
}

export interface DownloadProgress {
  file: number;
  files: number;
  bytes: number;
}

function friendly(e: unknown): Error {
  if (e instanceof CorsBlockedError) return new Error("This reciter's audio host doesn't allow saving in the browser. You can still listen online.");
  if (e instanceof DOMException && e.name === "QuotaExceededError") return new Error("This device is out of space for downloads. Remove some downloads and try again.");
  if (e instanceof DOMException && e.name === "AbortError") return new Error("Download cancelled.");
  return e instanceof Error ? e : new Error("The download didn't finish. Check your connection and try again.");
}

export async function downloadRange(req: DownloadRequest, onProgress?: (p: DownloadProgress) => void, signal?: AbortSignal): Promise<DownloadEntry> {
  try {
    const track = await loadTrack(req.reciter.key, req.chapter);
    const whole = track.singleFile && !track.hasTimings;
    const from = whole ? 1 : req.from;
    const to = whole ? (VERSE_COUNTS[req.chapter - 1] ?? req.to) : req.to;
    const verses = versesInRange(track, from, to);
    const urls = [...new Set(verses.map((v) => v.url))];
    if (urls.length === 0) throw new Error("No recitation audio was found for this selection.");
    let bytes = 0;
    for (let i = 0; i < urls.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const before = bytes;
      bytes += await audioStore.fetchToCache(urls[i]!, {
        signal,
        onProgress: (loaded) => onProgress?.({ file: i + 1, files: urls.length, bytes: before + loaded }),
      });
      onProgress?.({ file: i + 1, files: urls.length, bytes });
    }
    const entry: DownloadEntry = {
      id: downloadId(req.reciter.key, req.chapter, from, to),
      reciterKey: req.reciter.key,
      reciterName: req.reciter.style ? `${req.reciter.name} (${req.reciter.style})` : req.reciter.name,
      chapter: req.chapter,
      chapterName: req.chapterName,
      from,
      to,
      urls,
      bytes,
      at: Date.now(),
      track: { ...track, verses },
    };
    await audioStore.saveDownload(entry);
    return entry;
  } catch (e) {
    throw friendly(e);
  }
}

/**
 * Builds one MP3 of the range with the chosen repeats and hands it to the
 * browser to save. Only for sources whose terms allow it (reciter.exportable).
 */
export async function saveRangeAsMp3(
  req: DownloadRequest,
  repeat: { verseRepeat: number; rangeRepeat: number },
  onProgress?: (p: DownloadProgress) => void,
): Promise<string> {
  if (!req.reciter.exportable) throw new Error("This reciter's audio can be kept offline in the app, but not saved as a file.");
  const entry = await downloadRange(req, onProgress);
  const verseRepeat = clampRepeat(repeat.verseRepeat);
  // "Until I stop" can't go in a file; play the range once.
  const rounds = Math.min(10, clampRepeat(repeat.rangeRepeat === 0 ? 1 : repeat.rangeRepeat));
  const files = await Promise.all(entry.track.verses.map((v) => audioStore.bytes(v.url)));
  const pass: Uint8Array[] = [];
  files.forEach((f) => {
    for (let r = 0; r < verseRepeat; r++) pass.push(f);
  });
  const all: Uint8Array[] = [];
  for (let r = 0; r < rounds; r++) all.push(...pass);
  const mp3 = joinMp3(all);
  const range = entry.from === entry.to ? `${entry.from}` : `${entry.from}-${entry.to}`;
  const repeats = verseRepeat > 1 || rounds > 1 ? ` (x${verseRepeat}${rounds > 1 ? `, ${rounds} rounds` : ""})` : "";
  const name = safeFileName(`${req.chapterName} ${req.chapter}.${range} - ${entry.reciterName}${repeats}`) + ".mp3";
  const url = URL.createObjectURL(new Blob([mp3 as BlobPart], { type: "audio/mpeg" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return name;
}
