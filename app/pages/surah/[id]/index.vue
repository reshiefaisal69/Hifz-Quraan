<script setup lang="ts">
import { computed } from "vue";
import QuranReader from "~/components/QuranReader.vue";
import { useChapters } from "~/composables/useQuranData";
import { isValidVerse, parseIntInRange } from "#shared/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "#shared/lib/quran/constants";

const route = useRoute();
const id = computed(() => parseIntInRange(String(route.params.id), 1, TOTAL_CHAPTERS));
if (!id.value) throw createError({ statusCode: 404, statusMessage: "Surah not found", fatal: true });

const { data: chapters } = await useChapters();
const chapter = computed(() => chapters.value?.find((c) => c.id === id.value));
if (!chapters.value) throw createError({ statusCode: 502, statusMessage: "The Quran service is not responding. Please try again.", fatal: true });

const startAt = computed(() => {
  const v = typeof route.query.verse === "string" ? parseIntInRange(route.query.verse, 1, 286) : null;
  return v && id.value && isValidVerse(id.value, v) ? `${id.value}:${v}` : undefined;
});
const prev = computed(() => chapters.value?.find((c) => c.id === (id.value ?? 0) - 1));
const next = computed(() => chapters.value?.find((c) => c.id === (id.value ?? 0) + 1));

useHead(() => ({ title: chapter.value ? `Surah ${chapter.value.name_simple} (${chapter.value.translated_name?.name})` : `Surah ${id.value}` }));
</script>

<template>
  <div v-if="chapter">
    <header class="reader-header">
      <div class="surah-band"><span class="chapter-arabic" lang="ar">{{ chapter.name_arabic }}</span></div>
      <h1><span class="roundel">{{ chapter.id }}</span> {{ chapter.name_simple }}</h1>
      <p class="muted">
        {{ chapter.translated_name?.name }}, {{ chapter.verses_count }} verses, {{ chapter.revelation_place === "madinah" ? "Madani" : "Makki" }} ·
        <NuxtLink :to="`/surah/${chapter.id}/info`">Surah info</NuxtLink> ·
        <NuxtLink :to="`/recite/${chapter.id}`">Recite from memory</NuxtLink>
      </p>
    </header>
    <p v-if="chapter.bismillah_pre" class="bismillah" lang="ar" aria-label="Bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>
    <QuranReader :key="chapter.id" :source="{ kind: 'chapter', id: chapter.id }" :chapters="chapters!" :start-at="startAt" :play-label="`Surah ${chapter.name_simple}`" />
    <nav class="pager" aria-label="Surah navigation">
      <NuxtLink v-if="prev" class="btn outline" :to="`/surah/${prev.id}`">Previous: {{ prev.name_simple }}</NuxtLink><span v-else />
      <NuxtLink v-if="next" class="btn outline" :to="`/surah/${next.id}`">Next: {{ next.name_simple }}</NuxtLink><span v-else />
    </nav>
  </div>
</template>
