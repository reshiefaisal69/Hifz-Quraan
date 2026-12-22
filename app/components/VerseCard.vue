<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import ArabicWords from "./ArabicWords.vue";
import RichText from "./RichText";
import type { Verse } from "#shared/lib/quran/types";
import type { Settings } from "#shared/lib/store/settings";
import { TRANSLITERATION_RESOURCE_ID } from "#shared/lib/quran/constants";
import { browserFetcher, getFootnote } from "#shared/lib/quran/api";
import { htmlToText } from "#shared/lib/html/sanitize";
import { chapterOf, verseArabicText } from "~/utils/verseText";

const props = defineProps<{
  verse: Verse;
  settings: Settings;
  chapterName: string;
  active: boolean;
  bookmarked: boolean;
}>();
const emit = defineEmits<{
  play: [verseKey: string];
  playFrom: [verseKey: string];
  memorise: [verseKey: string];
  toggleBookmark: [verseKey: string];
  copied: [what: "text" | "link"];
}>();

const menuOpen = ref(false);
const menuRoot = ref<HTMLElement | null>(null);
const footnote = ref<{ id: string; text: string | null; error?: boolean } | null>(null);
const chapterId = computed(() => chapterOf(props.verse.verse_key));
const translations = computed(() => (props.verse.translations ?? []).filter((t) => t.resource_id !== TRANSLITERATION_RESOURCE_ID));
const transliteration = computed(() => (props.verse.translations ?? []).find((t) => t.resource_id === TRANSLITERATION_RESOURCE_ID));

async function copy(kind: "text" | "link") {
  menuOpen.value = false;
  const link = `${window.location.origin}/surah/${chapterId.value}?verse=${props.verse.verse_number}`;
  const text =
    kind === "link"
      ? link
      : [
          verseArabicText(props.verse, props.settings.script === "tajweed" ? "uthmani" : props.settings.script),
          ...translations.value.map((t) => htmlToText(t.text)),
          `${props.chapterName} ${props.verse.verse_key}`,
        ].join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    emit("copied", kind);
  } catch {
    // Clipboard blocked: nothing to do.
  }
}

function showFootnote(id: string) {
  if (footnote.value?.id === id) {
    footnote.value = null;
    return;
  }
  footnote.value = { id, text: null };
  getFootnote(browserFetcher, id).then(
    (text) => {
      if (footnote.value?.id === id) footnote.value = { id, text };
    },
    () => {
      if (footnote.value?.id === id) footnote.value = { id, text: null, error: true };
    },
  );
}

function onDocClick(e: Event) {
  if (menuRoot.value && !menuRoot.value.contains(e.target as Node)) menuOpen.value = false;
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") menuOpen.value = false;
}
watch(menuOpen, (open) => {
  if (open) {
    document.addEventListener("pointerdown", onDocClick);
    document.addEventListener("keydown", onKey);
  } else {
    document.removeEventListener("pointerdown", onDocClick);
    document.removeEventListener("keydown", onKey);
  }
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocClick);
  document.removeEventListener("keydown", onKey);
});
</script>

<template>
  <article :id="`verse-${verse.verse_key}`" :data-verse-key="verse.verse_key" class="verse" :class="{ 'is-active': active }" :aria-label="`Verse ${verse.verse_key}`">
    <div class="verse-head">
      <span class="verse-key">
        <span class="roundel">{{ verse.verse_number }}</span>
        <span class="verse-key-text">{{ verse.verse_key }}</span>
      </span>
      <div class="verse-actions">
        <button type="button" class="icon-btn" :aria-label="`Play verse ${verse.verse_key}`" title="Play this verse" @click="emit('play', verse.verse_key)"><AppIcon name="play" /></button>
        <button type="button" class="icon-btn" :aria-label="`Play from verse ${verse.verse_key}`" title="Play from here" @click="emit('playFrom', verse.verse_key)"><AppIcon name="play-from" /></button>
        <button type="button" class="icon-btn" :aria-pressed="bookmarked" :aria-label="bookmarked ? 'Remove bookmark' : 'Bookmark verse'" @click="emit('toggleBookmark', verse.verse_key)">
          <AppIcon name="bookmark" :filled="bookmarked" />
        </button>
        <div ref="menuRoot" class="menu-wrap">
          <button type="button" class="icon-btn" aria-haspopup="menu" :aria-expanded="menuOpen" :aria-label="`More for verse ${verse.verse_key}`" @click="menuOpen = !menuOpen"><AppIcon name="more" /></button>
          <Transition name="menu">
            <div v-if="menuOpen" class="menu" role="menu">
              <button type="button" class="menu-item" role="menuitem" @click="menuOpen = false; emit('memorise', verse.verse_key)"><AppIcon name="repeat" /> Memorise from here</button>
              <NuxtLink class="menu-item" role="menuitem" :to="`/recite/${chapterId}?from=${verse.verse_number}`"><AppIcon name="mic" /> Recite from memory from here</NuxtLink>
              <button type="button" class="menu-item" role="menuitem" @click="copy('text')"><AppIcon name="copy" /> Copy text</button>
              <button type="button" class="menu-item" role="menuitem" @click="copy('link')"><AppIcon name="link" /> Copy link</button>
              <NuxtLink class="menu-item" role="menuitem" :to="`/tafsir/${verse.verse_key}`"><AppIcon name="book" /> Tafsir</NuxtLink>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <ArabicWords :verse="verse" :settings="settings" />

    <RichText v-if="settings.showTransliteration && transliteration" class="transliteration" :html="transliteration.text" :keep-classes="false" />

    <div v-for="t in translations" :key="t.resource_id" class="translation">
      <div v-if="translations.length > 1" class="translation-name">{{ t.resource_name }}</div>
      <RichText :html="t.text" :keep-classes="false" footnotes @footnote="showFootnote" />
    </div>

    <div v-if="footnote" class="footnote" role="note">
      <RichText v-if="footnote.text" :html="footnote.text" :keep-classes="false" />
      <template v-else>{{ footnote.error ? "Couldn't load this footnote." : "Loading footnote…" }}</template>
    </div>
  </article>
</template>
