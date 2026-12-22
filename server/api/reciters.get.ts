// Every reciter the player can use: Quran.com's chapter reciters (the list on
// Quran.com), Quran.com's ayah-by-ayah recitations, and Islamic Network's.
// A source that fails is left out and named in `unavailable`, so the list
// still loads.

import { upstream } from "../lib/upstream";
import {
  islamicNetworkReciters, mergeReciters, normalizeAyahRecitations, normalizeChapterReciters, type Reciter,
} from "../../shared/lib/audio/reciters";

export default defineEventHandler(async (event) => {
  const client = upstream();
  const language = new URLSearchParams({ language: "en" });
  const [chapter, ayah] = await Promise.allSettled([
    client.get("resources/chapter_reciters", language),
    client.get("resources/recitations", language),
  ]);
  const unavailable: string[] = [];
  const pick = (r: PromiseSettledResult<unknown>, name: string, normalize: (b: unknown) => Reciter[]) => {
    if (r.status === "fulfilled") {
      const list = normalize(r.value);
      if (list.length) return list;
    } else {
      console.error(`[api/reciters] ${name} failed:`, r.reason instanceof Error ? r.reason.message : r.reason);
    }
    unavailable.push(name);
    return [];
  };
  const byName = (a: Reciter, b: Reciter) => a.name.localeCompare(b.name) || (a.style ?? "").localeCompare(b.style ?? "");
  const reciters = mergeReciters([
    pick(chapter, "quran.com-chapter", normalizeChapterReciters).sort(byName),
    pick(ayah, "quran.com-ayah", normalizeAyahRecitations).sort(byName),
    islamicNetworkReciters(),
  ]);
  setResponseHeader(
    event,
    "Cache-Control",
    unavailable.length ? "no-store" : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  );
  return { reciters, unavailable };
});
