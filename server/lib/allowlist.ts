// The API proxy only forwards requests that match one of these routes, with
// only the listed query parameters. Everything else is refused, so the proxy
// can't be used to reach other upstream paths.

export interface AllowedRoute {
  name: string;
  pattern: RegExp;
  params: readonly string[];
}

const VERSE_PARAMS = [
  "language", "words", "translations", "audio", "fields", "word_fields",
  "translation_fields", "page", "per_page",
] as const;

const N = "(\\d{1,3})";
const KEY = "(\\d{1,3}:\\d{1,3})";

export const ALLOWED_ROUTES: readonly AllowedRoute[] = [
  { name: "chapters", pattern: /^chapters$/, params: ["language"] },
  { name: "chapter", pattern: new RegExp(`^chapters/${N}$`), params: ["language"] },
  { name: "chapterInfo", pattern: new RegExp(`^chapters/${N}/info$`), params: ["language"] },
  { name: "juzs", pattern: /^juzs$/, params: [] },
  { name: "versesByChapter", pattern: new RegExp(`^verses/by_chapter/${N}$`), params: VERSE_PARAMS },
  { name: "versesByJuz", pattern: new RegExp(`^verses/by_juz/${N}$`), params: VERSE_PARAMS },
  { name: "versesByPage", pattern: new RegExp(`^verses/by_page/${N}$`), params: VERSE_PARAMS },
  { name: "versesByKey", pattern: new RegExp(`^verses/by_key/${KEY}$`), params: VERSE_PARAMS },
  { name: "translations", pattern: /^resources\/translations$/, params: ["language"] },
  { name: "tafsirs", pattern: /^resources\/tafsirs$/, params: ["language"] },
  { name: "recitations", pattern: /^resources\/recitations$/, params: ["language"] },
  { name: "chapterReciters", pattern: /^resources\/chapter_reciters$/, params: ["language"] },
  {
    name: "chapterAudio",
    pattern: new RegExp(`^chapter_recitations/(\\d{1,5})/${N}$`),
    params: ["segments"],
  },
  { name: "tafsirByAyah", pattern: new RegExp(`^tafsirs/(\\d{1,5})/by_ayah/${KEY}$`), params: [] },
  {
    name: "recitationAudio",
    pattern: /^quran\/recitations\/(\d{1,5})$/,
    params: ["chapter_number", "juz_number", "page_number"],
  },
  { name: "footnote", pattern: /^foot_notes\/(\d{1,10})$/, params: [] },
  { name: "search", pattern: /^search$/, params: ["q", "size", "page", "language"] },
];

const SIMPLE_VALUE = /^[A-Za-z0-9_,:.-]{1,200}$/;

export interface MatchedRequest {
  route: AllowedRoute;
  path: string;
  params: URLSearchParams;
}

/**
 * Matches a proxy request. `segments` are the path parts after /api/quran/.
 * Returns null when the path is not allowed. Unknown query parameters are
 * dropped; values that look unsafe make the request invalid.
 */
export function matchRequest(segments: readonly string[], query: URLSearchParams): MatchedRequest | null {
  if (segments.length === 0 || segments.length > 4) return null;
  if (segments.some((s) => s === "" || s === "." || s === ".." || /[/\\%?#]/.test(s))) return null;
  const path = segments.join("/");
  const route = ALLOWED_ROUTES.find((r) => r.pattern.test(path));
  if (!route) return null;

  const params = new URLSearchParams();
  for (const name of route.params) {
    const value = query.get(name);
    if (value === null) continue;
    if (name === "q") {
      const q = value.trim();
      if (q.length === 0 || q.length > 200) return null;
      params.set(name, q);
    } else {
      if (!SIMPLE_VALUE.test(value)) return null;
      params.set(name, value);
    }
  }
  if (route.name === "search" && !params.has("q")) return null;
  return { route, path, params };
}
