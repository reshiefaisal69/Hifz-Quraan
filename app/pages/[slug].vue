<script setup lang="ts">
// Short links: /2:255 opens that verse, /36 opens Surah Ya-Sin.
import { parseIntInRange, parseVerseKey } from "#shared/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "#shared/lib/quran/constants";

const route = useRoute();
const slug = decodeURIComponent(String(route.params.slug));
const ref = parseVerseKey(slug);
const chapter = ref ? null : parseIntInRange(slug, 1, TOTAL_CHAPTERS);
if (ref) await navigateTo(`/surah/${ref.chapter}?verse=${ref.verse}`, { redirectCode: 307 });
else if (chapter) await navigateTo(`/surah/${chapter}`, { redirectCode: 307 });
else throw createError({ statusCode: 404, statusMessage: "Page not found", fatal: true });
</script>

<template>
  <div />
</template>
