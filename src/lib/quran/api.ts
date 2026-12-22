import type {
  AudioFile, Chapter, ChapterInfo, Juz, Recitation, SearchResponse, SearchResult,
  Tafsir, TafsirResource, TranslationResource, Verse, VersesResponse,
} from "./types";
import { resolveAudioUrl } from "./audio";

/** Fetches a JSON resource by its API path (relative to the v4 root). */
export type QuranFetcher = (path: string, params?: Record<string, string | number | undefined>) => Promise<unknown>;

export function toSearchParams(params: Record<string, string | number | undefined> = {}): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  }
  return sp;
}

/** Browser fetcher: goes through this app's /api/quran proxy. */
export const browserFetcher: QuranFetcher = async (path, params) => {
  const qs = toSearchParams(params).toString();
  const res = await fetch(`/api/quran/${path}${qs ? `?${qs}` : ""}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(res.status === 404 ? "Not found" : "Could not load Quran data. Please try again.");
  return res.json();
};

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function arrayField<T>(body: unknown, field: string): T[] {
  if (!isObject(body) || !Array.isArray(body[field])) throw new Error(`Unexpected response: missing ${field}`);
  return body[field] as T[];
}

export async function getChapters(fetcher: QuranFetcher, language = "en"): Promise<Chapter[]> {
  const chapters = arrayField<Chapter>(await fetcher("chapters", { language }), "chapters");
  return [...chapters].sort((a, b) => a.id - b.id);
}

export async function getChapterInfo(fetcher: QuranFetcher, chapter: number, language = "en"): Promise<ChapterInfo> {
  const body = await fetcher(`chapters/${chapter}/info`, { language });
  if (!isObject(body) || !isObject(body.chapter_info)) throw new Error("Unexpected response: missing chapter_info");
  return body.chapter_info as unknown as ChapterInfo;
}

/** The legacy /juzs endpoint has been known to repeat entries; keep one per juz number. */
export function normalizeJuzs(juzs: Juz[]): Juz[] {
  const byNumber = new Map<number, Juz>();
  for (const j of juzs) {
    if (Number.isInteger(j.juz_number) && j.juz_number >= 1 && j.juz_number <= 30 && !byNumber.has(j.juz_number)) {
      byNumber.set(j.juz_number, j);
    }
  }
  return [...byNumber.values()].sort((a, b) => a.juz_number - b.juz_number);
}

export async function getJuzs(fetcher: QuranFetcher): Promise<Juz[]> {
  return normalizeJuzs(arrayField<Juz>(await fetcher("juzs"), "juzs"));
}

export type VerseSource =
  | { kind: "chapter"; id: number }
  | { kind: "juz"; id: number }
  | { kind: "page"; id: number };

export interface VerseQuery {
  translations: number[];
  wordByWordLanguage?: string;
  page?: number;
  perPage?: number;
}

export function versesPath(source: VerseSource): string {
  const seg = source.kind === "chapter" ? "by_chapter" : source.kind === "juz" ? "by_juz" : "by_page";
  return `verses/${seg}/${source.id}`;
}

export const VERSE_FIELDS = "text_uthmani,text_indopak,text_uthmani_tajweed,chapter_id,sajdah_number";
export const WORD_FIELDS = "text_uthmani,text_indopak";

export async function getVerses(fetcher: QuranFetcher, source: VerseSource, q: VerseQuery): Promise<VersesResponse> {
  const body = await fetcher(versesPath(source), {
    language: q.wordByWordLanguage ?? "en",
    words: "true",
    translations: q.translations.length ? q.translations.join(",") : undefined,
    fields: VERSE_FIELDS,
    word_fields: WORD_FIELDS,
    translation_fields: "resource_name",
    page: q.page ?? 1,
    per_page: q.perPage ?? 50,
  });
  const verses = arrayField<VersesResponse["verses"][number]>(body, "verses");
  const pagination = (isObject(body) && isObject(body.pagination) ? body.pagination : null) as VersesResponse["pagination"] | null;
  return {
    verses,
    pagination: pagination ?? { per_page: verses.length, current_page: 1, next_page: null, total_pages: 1, total_records: verses.length },
  };
}

export async function getVerseByKey(fetcher: QuranFetcher, verseKey: string, translations: number[]): Promise<Verse> {
  const body = await fetcher(`verses/by_key/${verseKey}`, {
    language: "en",
    words: "true",
    translations: translations.length ? translations.join(",") : undefined,
    fields: VERSE_FIELDS,
    word_fields: WORD_FIELDS,
    translation_fields: "resource_name",
  });
  if (!isObject(body) || !isObject(body.verse)) throw new Error("Unexpected response: missing verse");
  return body.verse as unknown as Verse;
}

export async function getTranslations(fetcher: QuranFetcher): Promise<TranslationResource[]> {
  return arrayField<TranslationResource>(await fetcher("resources/translations", { language: "en" }), "translations");
}

export async function getTafsirs(fetcher: QuranFetcher): Promise<TafsirResource[]> {
  return arrayField<TafsirResource>(await fetcher("resources/tafsirs", { language: "en" }), "tafsirs");
}

export async function getRecitations(fetcher: QuranFetcher): Promise<Recitation[]> {
  return arrayField<Recitation>(await fetcher("resources/recitations", { language: "en" }), "recitations");
}

/**
 * Tafsir by ayah. The API has documented two shapes: the text directly on
 * `tafsir`, or a `tafsir.verses` map keyed by verse key. Accept both.
 */
export function normalizeTafsir(body: unknown, verseKey: string): Tafsir | null {
  if (!isObject(body) || !isObject(body.tafsir)) return null;
  const t = body.tafsir;
  if (typeof t.text === "string") {
    return { resource_id: Number(t.resource_id) || 0, resource_name: String(t.resource_name ?? ""), text: t.text };
  }
  if (isObject(t.verses)) {
    const entry = (t.verses[verseKey] ?? Object.values(t.verses)[0]) as Record<string, unknown> | undefined;
    if (isObject(entry) && typeof entry.text === "string") {
      return { resource_id: Number(entry.resource_id) || 0, resource_name: String(entry.resource_name ?? ""), text: entry.text };
    }
  }
  return null;
}

export async function getTafsir(fetcher: QuranFetcher, tafsirId: number, verseKey: string): Promise<Tafsir | null> {
  return normalizeTafsir(await fetcher(`tafsirs/${tafsirId}/by_ayah/${verseKey}`), verseKey);
}

export async function getAudioFiles(fetcher: QuranFetcher, recitationId: number, source: VerseSource): Promise<AudioFile[]> {
  const filter =
    source.kind === "chapter" ? { chapter_number: source.id } : source.kind === "juz" ? { juz_number: source.id } : { page_number: source.id };
  const files = arrayField<AudioFile>(await fetcher(`quran/recitations/${recitationId}`, filter), "audio_files");
  return files.filter((f) => typeof f.verse_key === "string" && typeof f.url === "string");
}

/** Normalizes the legacy search response ({ search: {...} }). */
export function normalizeSearch(body: unknown, query: string): SearchResponse {
  const s = isObject(body) && isObject(body.search) ? body.search : null;
  const results = s && Array.isArray(s.results) ? (s.results as SearchResult[]) : [];
  return {
    query,
    total_results: s && typeof s.total_results === "number" ? s.total_results : results.length,
    current_page: s && typeof s.current_page === "number" ? s.current_page : 1,
    total_pages: s && typeof s.total_pages === "number" ? s.total_pages : 1,
    results: results.filter((r) => typeof r.verse_key === "string"),
  };
}

export async function searchQuran(fetcher: QuranFetcher, query: string, page = 1, size = 20): Promise<SearchResponse> {
  return normalizeSearch(await fetcher("search", { q: query, page, size, language: "en" }), query);
}

export async function getFootnote(fetcher: QuranFetcher, id: string): Promise<string> {
  const body = await fetcher(`foot_notes/${id}`);
  if (!isObject(body) || !isObject(body.foot_note) || typeof body.foot_note.text !== "string") {
    throw new Error("Unexpected response: missing foot_note");
  }
  return body.foot_note.text;
}

export { resolveAudioUrl };
