// Loads a surah, juz or page 50 verses at a time, for the reader.

import { computed, ref, shallowRef, watch, type Ref } from "vue";
import type { Verse } from "#shared/lib/quran/types";
import { browserFetcher, getVerses, type VerseSource } from "#shared/lib/quran/api";

export function useVersePages(source: Ref<VerseSource>, translations: Ref<number[]>, initial?: { verses: Verse[]; nextPage: number | null; total: number | null }) {
  const key = computed(() => `${source.value.kind}:${source.value.id}:${translations.value.join(",")}`);
  const verses = shallowRef<Verse[]>(initial?.verses ?? []);
  const nextPage = ref<number | null>(initial ? initial.nextPage : 1);
  const total = ref<number | null>(initial?.total ?? null);
  const error = ref<string | null>(null);
  const loading = ref(false);
  let inFlight: string | null = null;
  let loadedKey = initial ? key.value : "";

  async function loadMore() {
    if (nextPage.value === null || error.value) return;
    const page = nextPage.value;
    const k = key.value;
    const token = `${k}#${page}`;
    if (inFlight === token) return;
    inFlight = token;
    loading.value = true;
    try {
      const res = await getVerses(browserFetcher, source.value, { translations: translations.value, page, perPage: 50 });
      if (inFlight !== token) return;
      const seen = new Set(verses.value.map((v) => v.verse_key));
      verses.value = [...verses.value, ...res.verses.filter((v) => !seen.has(v.verse_key))];
      nextPage.value = res.pagination.next_page ?? null;
      total.value = res.pagination.total_records ?? total.value;
      loadedKey = k;
    } catch (e) {
      if (inFlight === token) error.value = e instanceof Error ? e.message : "Couldn't load verses.";
    } finally {
      if (inFlight === token) {
        inFlight = null;
        loading.value = false;
      }
    }
  }

  function reset() {
    inFlight = null;
    verses.value = [];
    nextPage.value = 1;
    total.value = null;
    error.value = null;
    loading.value = false;
  }

  watch(key, (k) => {
    if (k === loadedKey) return;
    reset();
    void loadMore();
  });

  function retry() {
    error.value = null;
    void loadMore();
  }

  return { verses, loading, error, total, hasMore: computed(() => nextPage.value !== null), loadMore, retry, start: () => (verses.value.length || nextPage.value === null ? undefined : loadMore()) };
}
