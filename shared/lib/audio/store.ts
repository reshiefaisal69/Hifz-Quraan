// Recitation audio kept on this device, in the browser's Cache Storage.
//
// - Recent: the last few recitations played (reciter + surah) are kept so
//   replaying them doesn't download them again. Older ones are removed.
// - Downloads: what the person chose to save for offline use. Kept until they
//   remove it.
//
// A file shared by a recent recitation and a download is stored once and only
// deleted when nothing refers to it. The list of what is stored (the index)
// is small and lives in localStorage; the audio itself is in Cache Storage.

import type { SurahTrack } from "./tracks";

export const MAX_RECENT = 3;

export interface RecentGroup {
  /** reciterKey|chapter */
  key: string;
  urls: string[];
  bytes: number;
  at: number;
}

export interface DownloadEntry {
  id: string;
  reciterKey: string;
  reciterName: string;
  chapter: number;
  chapterName: string;
  from: number;
  to: number;
  urls: string[];
  bytes: number;
  at: number;
  /** The verses and timings, so the download plays with no connection. */
  track: SurahTrack;
}

export interface AudioIndex {
  recent: RecentGroup[];
  downloads: DownloadEntry[];
}

export const EMPTY_INDEX: AudioIndex = { recent: [], downloads: [] };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isHttpsUrl = (v: unknown): v is string => typeof v === "string" && /^https:\/\/[^\s]+$/.test(v) && v.length < 600;

export function sanitizeIndex(raw: unknown): AudioIndex {
  const r = isObject(raw) ? raw : {};
  const recent: RecentGroup[] = [];
  if (Array.isArray(r.recent)) {
    for (const g of r.recent) {
      if (!isObject(g) || typeof g.key !== "string" || !Array.isArray(g.urls)) continue;
      recent.push({
        key: g.key.slice(0, 80),
        urls: g.urls.filter(isHttpsUrl).slice(0, 400),
        bytes: typeof g.bytes === "number" && g.bytes >= 0 ? g.bytes : 0,
        at: typeof g.at === "number" ? g.at : 0,
      });
    }
  }
  const downloads: DownloadEntry[] = [];
  if (Array.isArray(r.downloads)) {
    for (const d of r.downloads) {
      if (!isObject(d) || typeof d.id !== "string" || typeof d.reciterKey !== "string" || !Array.isArray(d.urls)) continue;
      if (!isObject(d.track) || !Array.isArray(d.track.verses)) continue;
      const chapter = Number(d.chapter);
      const from = Number(d.from);
      const to = Number(d.to);
      if (![chapter, from, to].every(Number.isInteger)) continue;
      const verses = d.track.verses.filter(
        (v): v is SurahTrack["verses"][number] => isObject(v) && typeof v.verseKey === "string" && isHttpsUrl(v.url),
      );
      downloads.push({
        id: d.id.slice(0, 120),
        reciterKey: d.reciterKey.slice(0, 60),
        reciterName: String(d.reciterName ?? "").slice(0, 120),
        chapter,
        chapterName: String(d.chapterName ?? "").slice(0, 80),
        from,
        to,
        urls: d.urls.filter(isHttpsUrl),
        bytes: typeof d.bytes === "number" && d.bytes >= 0 ? d.bytes : 0,
        at: typeof d.at === "number" ? d.at : 0,
        track: {
          reciterKey: String(d.track.reciterKey ?? d.reciterKey),
          chapter,
          singleFile: d.track.singleFile === true,
          hasTimings: d.track.hasTimings !== false,
          fileSize: typeof d.track.fileSize === "number" ? d.track.fileSize : null,
          verses: verses.map((v) => ({
            verseKey: v.verseKey,
            url: v.url,
            startMs: typeof v.startMs === "number" ? v.startMs : null,
            endMs: typeof v.endMs === "number" ? v.endMs : null,
          })),
        },
      });
    }
  }
  return { recent: recent.slice(0, MAX_RECENT), downloads };
}

function referenced(index: AudioIndex): Set<string> {
  const urls = new Set<string>();
  for (const g of index.recent) g.urls.forEach((u) => urls.add(u));
  for (const d of index.downloads) d.urls.forEach((u) => urls.add(u));
  return urls;
}

/** Files that were referenced before and aren't any more. */
export function orphaned(before: AudioIndex, after: AudioIndex): string[] {
  const keep = referenced(after);
  return [...referenced(before)].filter((u) => !keep.has(u));
}

/** Adds a played file to its recent group, makes it the newest, and drops the oldest groups. */
export function addRecent(index: AudioIndex, key: string, url: string, bytes: number, now: number, max = MAX_RECENT): AudioIndex {
  const existing = index.recent.find((g) => g.key === key);
  const group: RecentGroup = existing
    ? { ...existing, urls: existing.urls.includes(url) ? existing.urls : [...existing.urls, url], bytes: existing.urls.includes(url) ? existing.bytes : existing.bytes + bytes, at: now }
    : { key, urls: [url], bytes, at: now };
  const recent = [group, ...index.recent.filter((g) => g.key !== key)].slice(0, Math.max(0, max));
  return { ...index, recent };
}

export function addDownload(index: AudioIndex, entry: DownloadEntry): AudioIndex {
  return { ...index, downloads: [entry, ...index.downloads.filter((d) => d.id !== entry.id)] };
}

export function removeDownload(index: AudioIndex, id: string): AudioIndex {
  return { ...index, downloads: index.downloads.filter((d) => d.id !== id) };
}

export function clearRecent(index: AudioIndex): AudioIndex {
  return { ...index, recent: [] };
}

export function isStored(index: AudioIndex, url: string): boolean {
  return referenced(index).has(url);
}

/** A downloaded track that covers this reciter and surah, for playing offline. */
export function downloadedTrack(index: AudioIndex, reciterKey: string, chapter: number): SurahTrack | null {
  const matches = index.downloads.filter((d) => d.reciterKey === reciterKey && d.chapter === chapter);
  if (matches.length === 0) return null;
  // Merge the verses of every download of this surah (several ranges may be saved).
  const byKey = new Map<string, SurahTrack["verses"][number]>();
  for (const d of matches) for (const v of d.track.verses) byKey.set(v.verseKey, v);
  const first = matches[0]!.track;
  const verses = [...byKey.values()].sort((a, b) => Number(a.verseKey.split(":")[1]) - Number(b.verseKey.split(":")[1]));
  return { ...first, verses };
}

export function downloadId(reciterKey: string, chapter: number, from: number, to: number): string {
  return `${reciterKey}|${chapter}|${from}-${to}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
