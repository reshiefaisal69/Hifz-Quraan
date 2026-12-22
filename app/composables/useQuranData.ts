// Quran data for pages. On the server these calls go straight to the
// /api/quran handler (no HTTP round trip); in the browser they use fetch.

import type { QuranFetcher } from "#shared/lib/quran/api";
import { getChapters, getJuzs, toSearchParams } from "#shared/lib/quran/api";
import type { Chapter, Juz } from "#shared/lib/quran/types";

export const nuxtFetcher: QuranFetcher = async (path, params) => {
  const qs = toSearchParams(params).toString();
  try {
    return await $fetch<unknown>(`/api/quran/${path}${qs ? `?${qs}` : ""}`);
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    throw new Error(status === 404 ? "Not found" : "Could not load Quran data. Please try again.", { cause: e });
  }
};

/** Reuse data already loaded on this visit instead of fetching it again. */
const reuse = <T>(key: string, nuxtApp: ReturnType<typeof useNuxtApp>): T | undefined =>
  (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as T | undefined;

export function useChapters() {
  return useAsyncData<Chapter[]>("chapters", () => getChapters(nuxtFetcher), {
    getCachedData: (key, nuxtApp) => reuse<Chapter[]>(key, nuxtApp),
  });
}

export function useJuzs() {
  return useAsyncData<Juz[]>("juzs", () => getJuzs(nuxtFetcher), {
    getCachedData: (key, nuxtApp) => reuse<Juz[]>(key, nuxtApp),
  });
}
