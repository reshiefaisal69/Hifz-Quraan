// A "track" is the audio for one surah from one reciter: either one file per
// verse, or one file for the surah with the start and end time of each verse.

import { VERSE_COUNTS } from "../quran/constants";
import { resolveAudioUrl, compareVerseKeys } from "../quran/audio";
import { ISLAMIC_NETWORK_AUDIO_BASE, ISLAMIC_NETWORK_EDITIONS, type ParsedReciterKey } from "./reciters";

export interface TrackVerse {
  verseKey: string;
  url: string;
  /** Start and end inside `url` in milliseconds; null means the whole file. */
  startMs: number | null;
  endMs: number | null;
}

export interface SurahTrack {
  reciterKey: string;
  chapter: number;
  /** True when every verse shares one file and is cut out by its timings. */
  singleFile: boolean;
  /** For single-file tracks: false when the source had no verse timings. */
  hasTimings: boolean;
  /** Size of the surah file in bytes when the source says so. */
  fileSize: number | null;
  verses: TrackVerse[];
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Verse number counted across the whole Quran (1..6236), as Islamic Network numbers files. */
export function globalAyahNumber(chapter: number, verse: number): number | null {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > VERSE_COUNTS.length) return null;
  const count = VERSE_COUNTS[chapter - 1]!;
  if (!Number.isInteger(verse) || verse < 1 || verse > count) return null;
  let n = 0;
  for (let i = 0; i < chapter - 1; i++) n += VERSE_COUNTS[i]!;
  return n + verse;
}

export function islamicNetworkTrack(reciterKey: string, edition: string, chapter: number): SurahTrack | null {
  const info = ISLAMIC_NETWORK_EDITIONS.find((e) => e.id === edition);
  const count = VERSE_COUNTS[chapter - 1];
  if (!info || !count) return null;
  const verses: TrackVerse[] = [];
  for (let v = 1; v <= count; v++) {
    const n = globalAyahNumber(chapter, v)!;
    verses.push({ verseKey: `${chapter}:${v}`, url: `${ISLAMIC_NETWORK_AUDIO_BASE}/${info.kbps}/${info.id}/${n}.mp3`, startMs: null, endMs: null });
  }
  return { reciterKey, chapter, singleFile: false, hasTimings: true, fileSize: null, verses };
}

/** From /quran/recitations/{id}?chapter_number=N (already made absolute by the server). */
export function ayahTrackFromFiles(reciterKey: string, chapter: number, body: unknown): SurahTrack {
  const files = isObject(body) && Array.isArray(body.audio_files) ? body.audio_files : [];
  const verses: TrackVerse[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    if (!isObject(f) || typeof f.verse_key !== "string" || typeof f.url !== "string") continue;
    if (!f.verse_key.startsWith(`${chapter}:`) || seen.has(f.verse_key)) continue;
    const url = resolveAudioUrl(f.url);
    if (!url) continue;
    seen.add(f.verse_key);
    verses.push({ verseKey: f.verse_key, url, startMs: null, endMs: null });
  }
  verses.sort((a, b) => compareVerseKeys(a.verseKey, b.verseKey));
  return { reciterKey, chapter, singleFile: false, hasTimings: true, fileSize: null, verses };
}

function ms(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
}

/**
 * From /chapter_recitations/{id}/{chapter}?segments=true. The documented field
 * is `audio_file.timestamps`; Quran.com's own API calls it `verse_timings`, so
 * accept either. Bad or overlapping timings are dropped rather than trusted.
 */
export function chapterTrackFromAudio(reciterKey: string, chapter: number, body: unknown): SurahTrack | null {
  const file = isObject(body) && isObject(body.audio_file) ? body.audio_file : null;
  if (!file || typeof file.audio_url !== "string") return null;
  const url = resolveAudioUrl(file.audio_url);
  if (!url) return null;
  const rawTimings = Array.isArray(file.timestamps) ? file.timestamps : Array.isArray(file.verse_timings) ? file.verse_timings : [];
  const timed: TrackVerse[] = [];
  for (const t of rawTimings) {
    if (!isObject(t) || typeof t.verse_key !== "string" || !t.verse_key.startsWith(`${chapter}:`)) continue;
    const from = ms(t.timestamp_from);
    const to = ms(t.timestamp_to);
    if (from === null || to === null || to <= from) continue;
    timed.push({ verseKey: t.verse_key, url, startMs: from, endMs: to });
  }
  timed.sort((a, b) => compareVerseKeys(a.verseKey, b.verseKey));
  const verses = timed.filter((v, i) => i === 0 || (v.verseKey !== timed[i - 1]!.verseKey && v.startMs! >= timed[i - 1]!.startMs!));
  const fileSize = typeof file.file_size === "number" && file.file_size > 0 ? Math.round(file.file_size) : null;
  if (verses.length === 0) {
    // No timings: the surah can only be played as a whole.
    return { reciterKey, chapter, singleFile: true, hasTimings: false, fileSize, verses: [{ verseKey: `${chapter}:1`, url, startMs: null, endMs: null }] };
  }
  return { reciterKey, chapter, singleFile: true, hasTimings: true, fileSize, verses };
}

/** The distinct files a track needs for a verse range (for downloading). */
export function filesForRange(track: SurahTrack, from: number, to: number): string[] {
  const urls: string[] = [];
  for (const v of versesInRange(track, from, to)) if (!urls.includes(v.url)) urls.push(v.url);
  return urls;
}

export function versesInRange(track: SurahTrack, from: number, to: number): TrackVerse[] {
  if (track.singleFile && !track.hasTimings) return track.verses;
  return track.verses.filter((v) => {
    const n = Number(v.verseKey.split(":")[1]);
    return n >= from && n <= to;
  });
}

export function trackSource(parsed: ParsedReciterKey): "files" | "chapter" | "computed" {
  return parsed.source === "qa" ? "files" : parsed.source === "qc" ? "chapter" : "computed";
}
