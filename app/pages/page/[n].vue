<script setup lang="ts">
import { computed } from "vue";
import QuranReader from "~/components/QuranReader.vue";
import { useChapters } from "~/composables/useQuranData";
import { parseIntInRange } from "#shared/lib/quran/verseKey";
import { TOTAL_PAGES } from "#shared/lib/quran/constants";

const route = useRoute();
const n = computed(() => parseIntInRange(String(route.params.n), 1, TOTAL_PAGES));
if (!n.value) throw createError({ statusCode: 404, statusMessage: "Page not found", fatal: true });
const { data: chapters } = await useChapters();
useHead(() => ({ title: `Page ${n.value}` }));
</script>

<template>
  <div v-if="n">
    <header class="reader-header"><h1>Page {{ n }}</h1></header>
    <QuranReader v-if="chapters" :key="n" :source="{ kind: 'page', id: n }" :chapters="chapters" :play-label="`Page ${n}`" />
    <p v-else class="notice error" role="alert">The Quran service is not responding. Please try again.</p>
    <nav class="pager" aria-label="Page navigation">
      <NuxtLink v-if="n > 1" class="btn outline" :to="`/page/${n - 1}`">Previous page</NuxtLink><span v-else />
      <NuxtLink v-if="n < TOTAL_PAGES" class="btn outline" :to="`/page/${n + 1}`">Next page</NuxtLink><span v-else />
    </nav>
  </div>
</template>
