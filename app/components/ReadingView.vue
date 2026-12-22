<script setup lang="ts">
// Mushaf-style continuous Arabic text, grouped by page.
import { computed } from "vue";
import RichText from "./RichText";
import type { Chapter, Verse } from "#shared/lib/quran/types";
import type { Settings } from "#shared/lib/store/settings";
import { chapterOf, verseArabicText } from "~/utils/verseText";

const props = defineProps<{
  verses: Verse[];
  settings: Settings;
  chapters: Map<number, Chapter>;
  activeKey: string | null;
  showSurahHeadings: boolean;
}>();
const emit = defineEmits<{ verseClick: [verse: Verse] }>();

const pages = computed(() => {
  const out: { page: number; verses: Verse[] }[] = [];
  for (const v of props.verses) {
    const last = out[out.length - 1];
    if (last && last.page === v.page_number) last.verses.push(v);
    else out.push({ page: v.page_number, verses: [v] });
  }
  return out;
});

function endMarker(verse: Verse): string {
  const end = verse.words?.find((w) => w.char_type_name === "end");
  return end?.text_uthmani ?? `(${verse.verse_number})`;
}
</script>

<template>
  <div class="reading-view">
    <section v-for="pg in pages" :key="pg.page" class="reading-page" :aria-label="`Page ${pg.page}`">
      <div class="reading-text" dir="rtl" lang="ar" :data-script="settings.script">
        <template v-for="v in pg.verses" :key="v.verse_key">
          <div v-if="showSurahHeadings && v.verse_number === 1 && chapters.get(chapterOf(v.verse_key))" class="surah-divider" dir="ltr">
            <span class="chapter-arabic">{{ chapters.get(chapterOf(v.verse_key))!.name_arabic }}</span>
            <strong>{{ chapters.get(chapterOf(v.verse_key))!.name_simple }}</strong>
          </div>
          <span
            :id="`verse-${v.verse_key}`"
            :data-verse-key="v.verse_key"
            role="button"
            tabindex="0"
            class="reading-verse"
            :class="{ 'is-active': activeKey === v.verse_key }"
            :aria-label="`Verse ${v.verse_key}. Play`"
            @click="emit('verseClick', v)"
            @keydown.enter.prevent="emit('verseClick', v)"
            @keydown.space.prevent="emit('verseClick', v)"
          >
            <RichText v-if="settings.script === 'tajweed' && v.text_uthmani_tajweed" as="span" :html="v.text_uthmani_tajweed" />
            <template v-else>{{ verseArabicText(v, settings.script) }}<span class="ayah-marker">{{ endMarker(v) }}</span></template>
          </span>{{ " " }}
        </template>
      </div>
      <div class="page-number">Page {{ pg.page }}</div>
    </section>
  </div>
</template>
