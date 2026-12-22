<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import RichText from "~/components/RichText";
import ArabicWords from "~/components/ArabicWords.vue";
import { useChapters } from "~/composables/useQuranData";
import { useSettings } from "~/composables/useStores";
import { browserFetcher, getTafsir, getTafsirs, getVerseByKey } from "#shared/lib/quran/api";
import type { Tafsir, TafsirResource, Verse } from "#shared/lib/quran/types";
import { parseVerseKey, versesInChapter } from "#shared/lib/quran/verseKey";

const route = useRoute();
const parsed = parseVerseKey(decodeURIComponent(String(route.params.key)));
if (!parsed) throw createError({ statusCode: 404, statusMessage: "Verse not found", fatal: true });
const key = `${parsed.chapter}:${parsed.verse}`;
const { data: chapters } = await useChapters();
const chapter = computed(() => chapters.value?.find((c) => c.id === parsed.chapter));
const { settings, update } = useSettings();
const verse = shallowRef<Verse | null>(null);
const verseError = ref(false);
const tafsirs = shallowRef<TafsirResource[] | null>(null);
const tafsir = shallowRef<Tafsir | null | undefined>(undefined);
const tafsirError = ref(false);
const count = versesInChapter(parsed.chapter);
useHead({ title: `Tafsir ${key}` });

onMounted(async () => {
  getVerseByKey(browserFetcher, key, [...settings.value.translationIds]).then((v) => (verse.value = v), () => (verseError.value = true));
  getTafsirs(browserFetcher).then((t) => (tafsirs.value = t), () => undefined);
});

watch(
  () => settings.value.tafsirId,
  async (id) => {
    if (import.meta.server) return;
    tafsir.value = undefined;
    tafsirError.value = false;
    try {
      tafsir.value = await getTafsir(browserFetcher, id, key);
    } catch {
      tafsirError.value = true;
    }
  },
  { immediate: true },
);
</script>

<template>
  <article class="reader">
    <header class="reader-header">
      <h1>Tafsir of {{ chapter?.name_simple ?? "Surah" }} {{ key }}</h1>
      <div class="row" style="justify-content: center">
        <NuxtLink class="btn outline" :to="`/surah/${parsed!.chapter}?verse=${parsed!.verse}`">Open in surah</NuxtLink>
        <select class="select" aria-label="Choose tafsir" :value="settings.tafsirId" :disabled="!tafsirs" @change="update({ tafsirId: Number(($event.target as HTMLSelectElement).value) })">
          <option v-if="!tafsirs" :value="settings.tafsirId">Loading…</option>
          <option v-for="t in tafsirs ?? []" :key="t.id" :value="t.id">{{ t.translated_name?.name ?? t.name }} ({{ t.language_name }})</option>
        </select>
      </div>
    </header>

    <div v-if="verse" class="verse">
      <ArabicWords :verse="verse" :settings="settings" />
      <div v-for="t in verse.translations ?? []" :key="t.resource_id" class="translation"><RichText :html="t.text" :keep-classes="false" /></div>
    </div>
    <p v-else-if="verseError" class="notice error" role="alert">Couldn't load this verse.</p>
    <p v-else class="loading" role="status">Loading verse…</p>

    <section aria-label="Tafsir text" class="prose" style="margin-top: 1.5rem">
      <p v-if="tafsir === undefined && !tafsirError" class="loading" role="status">Loading tafsir…</p>
      <p v-if="tafsirError" class="notice error" role="alert">Couldn't load this tafsir. Try another one.</p>
      <p v-if="tafsir === null" class="notice">This tafsir has no entry for this verse.</p>
      <template v-if="tafsir">
        <p class="muted small">{{ tafsir.resource_name }}</p>
        <RichText :html="tafsir.text" />
      </template>
    </section>

    <nav class="pager" aria-label="Verse navigation">
      <NuxtLink v-if="parsed!.verse > 1" class="btn outline" :to="`/tafsir/${parsed!.chapter}:${parsed!.verse - 1}`">Previous: {{ parsed!.chapter }}:{{ parsed!.verse - 1 }}</NuxtLink><span v-else />
      <NuxtLink v-if="parsed!.verse < count" class="btn outline" :to="`/tafsir/${parsed!.chapter}:${parsed!.verse + 1}`">Next: {{ parsed!.chapter }}:{{ parsed!.verse + 1 }}</NuxtLink><span v-else />
    </nav>
  </article>
</template>
