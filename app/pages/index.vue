<script setup lang="ts">
import { computed, ref } from "vue";
import AppIcon from "~/components/AppIcon.vue";
import { useChapters, useJuzs } from "~/composables/useQuranData";
import { useReading } from "~/composables/useStores";
import { useUi } from "~/composables/useUi";
import { quickNavigate } from "#shared/lib/quran/navigate";
import { describeJuz } from "#shared/lib/quran/juzMapping";
import { parseVerseKey } from "#shared/lib/quran/verseKey";

const { data: chapters, error: chaptersError } = await useChapters();
const { data: juzs } = await useJuzs();
const { reading } = useReading();
const { openMemorise } = useUi();
const tab = ref<"surah" | "juz">("surah");
const query = ref("");
const order = ref<"asc" | "desc" | "revelation">("asc");

const nav = computed(() => (chapters.value ? quickNavigate(query.value, chapters.value) : []));
const sorted = computed(() => {
  const list = [...(chapters.value ?? [])];
  if (order.value === "desc") list.reverse();
  if (order.value === "revelation") list.sort((a, b) => a.revelation_order - b.revelation_order);
  return list;
});
const last = computed(() => (reading.value.lastRead ? parseVerseKey(reading.value.lastRead.verseKey) : null));
const lastChapter = computed(() => (last.value ? chapters.value?.find((c) => c.id === last.value!.chapter) : undefined));
const chapterName = (id: number) => chapters.value?.find((c) => c.id === id)?.name_simple ?? String(id);

function submit() {
  const first = nav.value[0];
  if (first) return navigateTo(first.href);
  if (query.value.trim()) return navigateTo(`/search?q=${encodeURIComponent(query.value.trim())}`);
}
</script>

<template>
  <div>
    <section class="hero">
      <h1>Hifz Quraan</h1>
      <p class="muted">Read, listen and memorise.</p>
      <form role="search" @submit.prevent="submit">
        <label for="home-search" class="sr-only">Search the Quran</label>
        <div class="search-wrap">
          <AppIcon name="search" />
          <input id="home-search" v-model="query" class="search-input" type="search" placeholder="Surah, verse (2:255), juz 30, page 1, or words" autocomplete="off">
        </div>
      </form>
      <ul v-if="query.trim()" class="quick-results" aria-label="Quick results">
        <li v-for="r in nav" :key="r.href"><NuxtLink :to="r.href">{{ r.label }}</NuxtLink></li>
        <li><NuxtLink :to="`/search?q=${encodeURIComponent(query.trim())}`">Search the Quran for “{{ query.trim() }}”</NuxtLink></li>
      </ul>
    </section>

    <ClientOnly>
      <div class="home-cards">
        <NuxtLink v-if="last && lastChapter" class="continue" :to="`/surah/${last.chapter}?verse=${last.verse}`">
          <span class="card-text">
            <span class="muted small">Continue where you stopped</span>
            <strong>{{ lastChapter.name_simple }}, verse {{ last.chapter }}:{{ last.verse }}</strong>
          </span>
          <span class="chapter-arabic" lang="ar">{{ lastChapter.name_arabic }}</span>
        </NuxtLink>
        <button type="button" class="memorise-card" @click="openMemorise({ chapter: last?.chapter ?? 78 })">
          <span class="card-text">
            <strong>Memorise a passage</strong>
            <span class="muted small">Pick verses and a reciter, repeat them, keep them offline</span>
          </span>
          <AppIcon name="repeat" />
        </button>
      </div>
    </ClientOnly>

    <div class="tabs" role="tablist" aria-label="Browse by">
      <button role="tab" class="tab" :aria-selected="tab === 'surah'" @click="tab = 'surah'">Surah</button>
      <button role="tab" class="tab" :aria-selected="tab === 'juz'" @click="tab = 'juz'">Juz</button>
      <span class="header-spacer" />
      <label v-if="tab === 'surah'" class="small row">
        <span class="sr-only">Sort surahs</span>
        <select v-model="order" class="select" aria-label="Sort surahs">
          <option value="asc">1 to 114</option>
          <option value="desc">114 to 1</option>
          <option value="revelation">Revelation order</option>
        </select>
      </label>
    </div>

    <template v-if="tab === 'surah'">
      <ul v-if="chapters" class="surah-list" role="tabpanel">
        <li v-for="c in sorted" :key="c.id">
          <NuxtLink :to="`/surah/${c.id}`" class="chapter-row">
            <span class="roundel">{{ c.id }}</span>
            <span class="chapter-names">
              <strong>{{ c.name_simple }}</strong>
              <span class="muted small">{{ c.translated_name?.name }}, {{ c.verses_count }} verses</span>
            </span>
            <span class="chapter-arabic" lang="ar">{{ c.name_arabic }}</span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else-if="chaptersError" class="notice error" role="alert">The surah list couldn't load. Refresh the page to try again.</p>
    </template>
    <ul v-else class="surah-list" role="tabpanel">
      <li v-for="n in 30" :key="n">
        <NuxtLink :to="`/juz/${n}`" class="chapter-row">
          <span class="roundel">{{ n }}</span>
          <span class="chapter-names">
            <strong>Juz {{ n }}</strong>
            <span v-if="juzs?.find((j) => j.juz_number === n)" class="muted small">
              {{ describeJuz(juzs.find((j) => j.juz_number === n)!).map((r) => `${chapterName(r.chapter)} ${r.from}-${r.to}`).join(", ") }}
            </span>
          </span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
