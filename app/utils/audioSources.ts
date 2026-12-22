// Loads the reciter list and the audio "track" (files and verse timings) for a
// reciter and surah. Downloads are used first, so saved recitations play with
// no connection.

import { shallowRef } from "vue";
import { islamicNetworkReciters, parseReciterKey, type Reciter } from "#shared/lib/audio/reciters";
import { ayahTrackFromFiles, chapterTrackFromAudio, islamicNetworkTrack, type SurahTrack } from "#shared/lib/audio/tracks";
import { downloadedTrack } from "#shared/lib/audio/store";
import { audioStore } from "./audioStore";

export interface RecitersResponse {
  reciters: Reciter[];
  /** Sources whose list couldn't be loaded. */
  unavailable: string[];
}

const reciters = shallowRef<Reciter[] | null>(null);
let recitersJob: Promise<Reciter[]> | null = null;

export function useReciterList() {
  if (!reciters.value && !recitersJob && typeof window !== "undefined") void loadReciters();
  return reciters;
}

export function loadReciters(): Promise<Reciter[]> {
  if (reciters.value) return Promise.resolve(reciters.value);
  recitersJob ??= fetch("/api/reciters", { headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? (r.json() as Promise<RecitersResponse>) : Promise.reject(new Error(String(r.status)))))
    .then((body) => body.reciters)
    .catch(() => islamicNetworkReciters())
    .then((list) => {
      reciters.value = list;
      recitersJob = null;
      return list;
    });
  return recitersJob;
}

const trackCache = new Map<string, SurahTrack>();

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(res.status === 404 ? "This reciter has no audio for this surah." : "Couldn't load the recitation. Check your connection and try again.");
  return res.json();
}

/** Audio for one surah. Throws with a message fit to show. */
export async function loadTrack(reciterKey: string, chapter: number): Promise<SurahTrack> {
  const parsed = parseReciterKey(reciterKey);
  if (!parsed) throw new Error("Choose a reciter first.");
  const cacheKey = `${reciterKey}|${chapter}`;
  const cached = trackCache.get(cacheKey);
  if (cached) return cached;

  if (parsed.source === "in") {
    const track = islamicNetworkTrack(reciterKey, parsed.sourceId, chapter);
    if (!track) throw new Error("This reciter isn't available.");
    trackCache.set(cacheKey, track);
    return track;
  }

  const offline = downloadedTrack(audioStore.index.value, reciterKey, chapter);
  try {
    const track =
      parsed.source === "qa"
        ? ayahTrackFromFiles(reciterKey, chapter, await getJson(`/api/quran/quran/recitations/${parsed.sourceId}?chapter_number=${chapter}`))
        : chapterTrackFromAudio(reciterKey, chapter, await getJson(`/api/quran/chapter_recitations/${parsed.sourceId}/${chapter}?segments=true`));
    if (!track || track.verses.length === 0) throw new Error("This reciter has no audio for this surah.");
    trackCache.set(cacheKey, track);
    return track;
  } catch (e) {
    // No connection: fall back to a download of this surah, if there is one.
    if (offline) return offline;
    throw e;
  }
}
