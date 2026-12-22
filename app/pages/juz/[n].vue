<script setup lang="ts">
import { computed } from "vue";
import QuranReader from "~/components/QuranReader.vue";
import { useChapters, useJuzs } from "~/composables/useQuranData";
import { parseIntInRange } from "#shared/lib/quran/verseKey";
import { describeJuz } from "#shared/lib/quran/juzMapping";
import { TOTAL_JUZ } from "#shared/lib/quran/constants";

const route = useRoute();
const n = computed(() => parseIntInRange(String(route.params.n), 1, TOTAL_JUZ));
if (!n.value) throw createError({ statusCode: 404, statusMessage: "Juz not found", fatal: true });
const { data: chapters } = await useChapters();
const { data: juzs } = await useJuzs();
const parts = computed(() => {
  const juz = juzs.value?.find((j) => j.juz_number === n.value);
  return juz ? describeJuz(juz) : undefined;
});
useHead(() => ({ title: `Juz ${n.value}` }));
</script>

<template>
  <div v-if="n">
    <header class="reader-header"><h1><span class="roundel">{{ n }}</span> Juz {{ n }}</h1></header>
    <QuranReader v-if="chapters" :key="n" :source="{ kind: 'juz', id: n }" :chapters="chapters" :play-label="`Juz ${n}`" :listen-parts="parts" />
    <p v-else class="notice error" role="alert">The Quran service is not responding. Please try again.</p>
    <nav class="pager" aria-label="Juz navigation">
      <NuxtLink v-if="n > 1" class="btn outline" :to="`/juz/${n - 1}`">Previous: Juz {{ n - 1 }}</NuxtLink><span v-else />
      <NuxtLink v-if="n < TOTAL_JUZ" class="btn outline" :to="`/juz/${n + 1}`">Next: Juz {{ n + 1 }}</NuxtLink><span v-else />
    </nav>
  </div>
</template>
