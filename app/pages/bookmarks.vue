<script setup lang="ts">
import { computed, ref } from "vue";
import { useChapters } from "~/composables/useQuranData";
import { useReading } from "~/composables/useStores";
import { toggleBookmark } from "#shared/lib/store/bookmarks";
import { compareVerseKeys } from "#shared/lib/quran/audio";
import { parseVerseKey } from "#shared/lib/quran/verseKey";
import { verseHref } from "#shared/lib/quran/navigate";

useHead({ title: "Bookmarks" });
const { data: chapters } = await useChapters();
const { reading, update } = useReading();
const order = ref<"recent" | "quran">("recent");
const list = computed(() =>
  order.value === "recent"
    ? [...reading.value.bookmarks].sort((a, b) => b.createdAt - a.createdAt)
    : [...reading.value.bookmarks].sort((a, b) => compareVerseKeys(a.verseKey, b.verseKey)),
);
const label = (key: string) => {
  const r = parseVerseKey(key);
  return r ? `${chapters.value?.find((c) => c.id === r.chapter)?.name_simple ?? `Surah ${r.chapter}`} ${key}` : key;
};
const href = (key: string) => {
  const r = parseVerseKey(key);
  return r ? verseHref(r.chapter, r.verse) : "/";
};
</script>

<template>
  <div class="reader">
    <header class="reader-header">
      <h1>Bookmarks</h1>
      <p class="muted small">Saved on this device only.</p>
    </header>
    <ClientOnly>
      <p v-if="reading.lastRead" class="notice">Last read: <NuxtLink :to="href(reading.lastRead.verseKey)">{{ label(reading.lastRead.verseKey) }}</NuxtLink></p>
      <p v-if="list.length === 0" class="notice">No bookmarks yet. Tap the bookmark on any verse to save it here.</p>
      <template v-else>
        <label class="small row" style="margin: 1rem 0">
          Sort
          <select v-model="order" class="select" aria-label="Sort bookmarks">
            <option value="recent">Most recent</option>
            <option value="quran">Quran order</option>
          </select>
        </label>
        <ul style="list-style: none; padding: 0; margin: 0">
          <li v-for="b in list" :key="b.verseKey" class="download-row">
            <NuxtLink :to="href(b.verseKey)" style="flex: 1">{{ label(b.verseKey) }}</NuxtLink>
            <button type="button" class="btn outline" :aria-label="`Remove bookmark ${b.verseKey}`" @click="update((s) => toggleBookmark(s, b.verseKey))">Remove</button>
          </li>
        </ul>
      </template>
    </ClientOnly>
  </div>
</template>
