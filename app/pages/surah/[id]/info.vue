<script setup lang="ts">
import { computed } from "vue";
import RichText from "~/components/RichText";
import { nuxtFetcher, useChapters } from "~/composables/useQuranData";
import { getChapterInfo } from "#shared/lib/quran/api";
import { parseIntInRange } from "#shared/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "#shared/lib/quran/constants";

const route = useRoute();
const id = parseIntInRange(String(route.params.id), 1, TOTAL_CHAPTERS);
if (!id) throw createError({ statusCode: 404, statusMessage: "Surah not found", fatal: true });
const { data: chapters } = await useChapters();
const { data: info, error } = await useAsyncData(`chapter-info-${id}`, () => getChapterInfo(nuxtFetcher, id));
const chapter = computed(() => chapters.value?.find((c) => c.id === id));
useHead({ title: `Surah ${id} info` });
</script>

<template>
  <article>
    <header v-if="chapter" class="reader-header">
      <div class="surah-band"><span class="chapter-arabic" lang="ar">{{ chapter.name_arabic }}</span></div>
      <h1>About Surah {{ chapter.name_simple }}</h1>
      <p class="muted">{{ chapter.translated_name?.name }}, {{ chapter.verses_count }} verses, revelation order {{ chapter.revelation_order }}, pages {{ chapter.pages.join("–") }}</p>
      <p><NuxtLink class="btn outline" :to="`/surah/${id}`">Read the surah</NuxtLink></p>
    </header>
    <RichText v-if="info" class="prose" :html="info.text" />
    <p v-if="info?.source" class="muted small prose">Source: {{ info.source }}</p>
    <p v-if="error" class="notice error" role="alert">Couldn't load the surah information. Try again later.</p>
  </article>
</template>
