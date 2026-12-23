<script setup lang="ts">
import { computed, ref, watch } from "vue";
import RichText from "~/components/RichText";
import AppIcon from "~/components/AppIcon.vue";
import { useChapters } from "~/composables/useQuranData";
import { browserFetcher, searchQuran } from "#shared/lib/quran/api";
import type { SearchResponse } from "#shared/lib/quran/types";
import { quickNavigate, verseHref } from "#shared/lib/quran/navigate";
import { parseVerseKey } from "#shared/lib/quran/verseKey";

useHead({ title: "Search" });
const route = useRoute();
const router = useRouter();
const { data: chapters } = await useChapters();
const initial = () => (typeof route.query.q === "string" ? route.query.q : "");
const input = ref(initial());
const query = ref(initial().trim());
const page = ref(1);
// Counts submits, so searching the same words again still searches.
const submits = ref(0);
const results = ref<SearchResponse | null>(null);
// The server can't search, so it must show the same "Searching…" the browser starts with.
const loading = ref(query.value.length >= 2);
const failed = ref(false);

watch(() => route.query.q, () => {
  input.value = initial();
  query.value = initial().trim();
  page.value = 1;
});

const nav = computed(() => quickNavigate(input.value, chapters.value ?? []));

let token = 0;
watch(
  [query, page, submits],
  async ([q, p]) => {
    if (import.meta.server || q.length < 2) {
      results.value = null;
      return;
    }
    const t = ++token;
    loading.value = true;
    failed.value = false;
    results.value = null;
    try {
      const r = await searchQuran(browserFetcher, q, p);
      if (t !== token) return;
      results.value = r;
      window.scrollTo({ top: 0 });
    } catch {
      if (t === token) failed.value = true;
    } finally {
      if (t === token) loading.value = false;
    }
  },
  { immediate: true },
);

function submit() {
  const q = input.value.trim();
  if (!q) return;
  void router.replace(`/search?q=${encodeURIComponent(q)}`);
  query.value = q;
  page.value = 1;
  submits.value++;
}

const nameOf = (key: string) => {
  const r = parseVerseKey(key);
  return r ? (chapters.value?.find((c) => c.id === r.chapter)?.name_simple ?? `Surah ${r.chapter}`) : key;
};
const hrefOf = (key: string) => {
  const r = parseVerseKey(key);
  return r ? verseHref(r.chapter, r.verse) : "/";
};
</script>

<template>
  <div class="reader">
    <section class="hero">
      <h1>Search</h1>
      <form role="search" class="row" style="flex-wrap: nowrap" @submit.prevent="submit">
        <label for="search-q" class="sr-only">Search the Quran</label>
        <div class="search-wrap" style="flex: 1">
          <AppIcon name="search" />
          <input id="search-q" v-model="input" class="search-input" type="search" maxlength="200" placeholder="Words in Arabic or English, a surah, or 2:255" autofocus>
        </div>
        <button class="btn btn-primary" type="submit">Search</button>
      </form>
    </section>

    <section v-if="nav.length" aria-label="Go to" class="stack" style="margin-top: 1rem">
      <h2 class="small muted" style="margin: 0">Go to</h2>
      <div class="row"><NuxtLink v-for="r in nav" :key="r.href" class="btn outline" :to="r.href">{{ r.label }}</NuxtLink></div>
    </section>

    <section v-if="query.length >= 2" aria-label="Verses" style="margin-top: 1.5rem">
      <p v-if="loading" class="loading" role="status">Searching…</p>
      <p v-if="failed" class="notice error" role="alert">Search isn't responding right now. Please try again.</p>
      <template v-if="results && !loading">
        <p class="muted small" aria-live="polite">{{ results.total_results }} result{{ results.total_results === 1 ? "" : "s" }} for “{{ query }}”</p>
        <article v-for="r in results.results" :key="r.verse_key" class="verse">
          <NuxtLink :to="hrefOf(r.verse_key)"><strong>{{ nameOf(r.verse_key) }} {{ r.verse_key }}</strong></NuxtLink>
          <RichText class="arabic" dir="rtl" lang="ar" :html="r.highlighted || r.text" :keep-classes="false" />
          <div v-for="(t, i) in r.translations ?? []" :key="i" class="translation">
            <RichText :html="t.text" :keep-classes="false" />
            <div v-if="t.name" class="translation-name">{{ t.name }}</div>
          </div>
        </article>
        <nav v-if="results.total_pages > 1" class="pager" aria-label="Search pages">
          <button class="btn outline" :disabled="page <= 1" @click="page--">Previous</button>
          <span class="muted small">Page {{ results.current_page }} of {{ results.total_pages }}</span>
          <button class="btn outline" :disabled="page >= results.total_pages" @click="page++">Next</button>
        </nav>
      </template>
    </section>
  </div>
</template>
