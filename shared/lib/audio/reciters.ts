// The reciters the player can use, from three audio sources:
//
// - "qa": Quran.com (Quran Foundation) ayah-by-ayah recitations, one file per verse.
// - "qc": Quran.com chapter recitations (the long list on Quran.com), one file per
//   surah with verse timings, so verses follow each other with no gap.
// - "in": Islamic Network's CDN (alquran.cloud), one file per verse.
//
// The audio stays on its own host: this app never re-hosts or proxies it.
// Quran Foundation's developer terms allow offline listening inside the app
// but not exporting their files, so only Islamic Network reciters (whose
// terms allow downloads for personal and educational use) can be saved as MP3.

export type ReciterSource = "qa" | "qc" | "in";

export interface Reciter {
  /** Stable id used in settings and links, e.g. "qa:7", "qc:12", "in:ar.alafasy". */
  key: string;
  source: ReciterSource;
  /** Id at the source: a number for Quran.com, an edition name for Islamic Network. */
  sourceId: string;
  name: string;
  style: string | null;
  /** Credit line for the audio provider. */
  provider: string;
  /** True when one file covers a whole surah (verse ranges come from timings). */
  chapterFiles: boolean;
  /** True when the source's terms let people save the audio as an MP3 file. */
  exportable: boolean;
}

export const PROVIDERS: Record<ReciterSource, string> = {
  qa: "Quran.com (Quran Foundation)",
  qc: "Quran.com (Quran Foundation)",
  in: "Islamic Network (alquran.cloud)",
};

/** Islamic Network audio editions and the bitrate each is served at. */
export const ISLAMIC_NETWORK_EDITIONS: readonly { id: string; name: string; style: string | null; kbps: number }[] = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy", style: "Murattal", kbps: 128 },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary", style: "Murattal", kbps: 128 },
  { id: "ar.parhizgar", name: "Mahmoud Khalil Al-Husary", style: "Muallim (teaching)", kbps: 64 },
  { id: "ar.minshawi", name: "Mohamed Siddiq al-Minshawi", style: "Murattal", kbps: 128 },
  { id: "ar.minshawimujawwad", name: "Mohamed Siddiq al-Minshawi", style: "Mujawwad", kbps: 64 },
  { id: "ar.abdulbasit", name: "Abdul Basit Abdul Samad", style: "Murattal", kbps: 192 },
  { id: "ar.abdulbasitmujawwad", name: "Abdul Basit Abdul Samad", style: "Mujawwad", kbps: 192 },
  { id: "ar.sudais", name: "Abdul Rahman Al-Sudais", style: "Murattal", kbps: 192 },
  { id: "ar.shuraim", name: "Saud Al-Shuraim", style: "Murattal", kbps: 128 },
  { id: "ar.ajamy", name: "Ahmed ibn Ali al-Ajamy", style: "Murattal", kbps: 128 },
  { id: "ar.muhammadayoub", name: "Muhammad Ayyoub", style: "Murattal", kbps: 128 },
  { id: "ar.hudhaify", name: "Ali Al-Hudhaify", style: "Murattal", kbps: 128 },
  { id: "ar.muhammadjibreel", name: "Muhammad Jibreel", style: "Murattal", kbps: 128 },
];

export const ISLAMIC_NETWORK_AUDIO_BASE = "https://cdn.islamic.network/quran/audio";

export const DEFAULT_RECITER_KEY = "qa:7"; // Mishary Rashid Alafasy, Quran.com

export function islamicNetworkReciters(): Reciter[] {
  return ISLAMIC_NETWORK_EDITIONS.map((e) => ({
    key: `in:${e.id}`,
    source: "in",
    sourceId: e.id,
    name: e.name,
    style: e.style,
    provider: PROVIDERS.in,
    chapterFiles: false,
    exportable: true,
  }));
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function cleanName(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null;
}

/** Quran.com's /resources/recitations (ayah by ayah). */
export function normalizeAyahRecitations(body: unknown): Reciter[] {
  const list = isObject(body) && Array.isArray(body.recitations) ? body.recitations : [];
  const out: Reciter[] = [];
  for (const r of list) {
    if (!isObject(r) || !Number.isInteger(r.id) || (r.id as number) <= 0) continue;
    const translated = isObject(r.translated_name) ? cleanName(r.translated_name.name) : null;
    const name = translated ?? cleanName(r.reciter_name);
    if (!name) continue;
    out.push({
      key: `qa:${r.id}`,
      source: "qa",
      sourceId: String(r.id),
      name,
      style: cleanName(r.style),
      provider: PROVIDERS.qa,
      chapterFiles: false,
      exportable: false,
    });
  }
  return out;
}

/** Quran.com's /resources/chapter_reciters (one file per surah). */
export function normalizeChapterReciters(body: unknown): Reciter[] {
  const list = isObject(body) && Array.isArray(body.reciters) ? body.reciters : [];
  const out: Reciter[] = [];
  for (const r of list) {
    if (!isObject(r) || !Number.isInteger(r.id) || (r.id as number) <= 0) continue;
    const translated = isObject(r.translated_name) ? cleanName(r.translated_name.name) : null;
    const name = translated ?? cleanName(r.name);
    if (!name) continue;
    const style = isObject(r.style) ? cleanName(r.style.name) : cleanName(r.style);
    const qirat = isObject(r.qirat) ? cleanName(r.qirat.name) : null;
    const styleText = [style, qirat && qirat.toLowerCase() !== "hafs" ? qirat : null].filter(Boolean).join(", ") || null;
    out.push({
      key: `qc:${r.id}`,
      source: "qc",
      sourceId: String(r.id),
      name,
      style: styleText,
      provider: PROVIDERS.qc,
      chapterFiles: true,
      exportable: false,
    });
  }
  return out;
}

export interface ParsedReciterKey {
  source: ReciterSource;
  sourceId: string;
}

/** Parses "qa:7", "qc:12" or "in:ar.alafasy"; null for anything else. */
export function parseReciterKey(key: unknown): ParsedReciterKey | null {
  if (typeof key !== "string") return null;
  const m = /^(qa|qc):(\d{1,5})$/.exec(key) ?? /^(in):(ar\.[a-z]{2,40})$/.exec(key);
  if (!m) return null;
  return { source: m[1] as ReciterSource, sourceId: m[2]! };
}

/** All reciters, Quran.com chapter reciters first (the Quran.com list), then the rest by name. */
export function mergeReciters(lists: Reciter[][]): Reciter[] {
  const seen = new Set<string>();
  const out: Reciter[] = [];
  for (const list of lists) {
    for (const r of list) {
      if (seen.has(r.key)) continue;
      seen.add(r.key);
      out.push(r);
    }
  }
  return out;
}

export function reciterLabel(r: Pick<Reciter, "name" | "style">): string {
  return r.style ? `${r.name} (${r.style})` : r.name;
}

/** A placeholder used before the list loads, so the saved choice still shows. */
export function fallbackReciter(key: string): Reciter {
  const parsed = parseReciterKey(key);
  const edition = parsed?.source === "in" ? ISLAMIC_NETWORK_EDITIONS.find((e) => e.id === parsed.sourceId) : undefined;
  return {
    key,
    source: parsed?.source ?? "qa",
    sourceId: parsed?.sourceId ?? "7",
    name: edition?.name ?? (key === DEFAULT_RECITER_KEY ? "Mishary Rashid Alafasy" : "Selected reciter"),
    style: edition?.style ?? null,
    provider: PROVIDERS[parsed?.source ?? "qa"],
    chapterFiles: parsed?.source === "qc",
    exportable: parsed?.source === "in",
  };
}
