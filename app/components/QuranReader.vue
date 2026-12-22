<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import VerseCard from "./VerseCard.vue";
import ReadingView from "./ReadingView.vue";
import type { Chapter, Verse } from "#shared/lib/quran/types";
import type { VerseSource } from "#shared/lib/quran/api";
import type { RangePart } from "#shared/lib/audio/timeline";
import { TRANSLITERATION_RESOURCE_ID } from "#shared/lib/quran/constants";
import { setLastRead, toggleBookmark } from "#shared/lib/store/bookmarks";
import { versesInChapter } from "#shared/lib/quran/verseKey";
import { useReading, useSettings } from "~/composables/useStores";
import { usePlayer } from "~/composables/usePlayer";
import { useUi } from "~/composables/useUi";
import { useVersePages } from "~/composables/useVersePages";
import { chapterOf } from "~/utils/verseText";

const props = defineProps<{
  source: VerseSource;
  chapters: Chapter[];
  /** Verse key to scroll to once loaded, e.g. "2:255". */
  startAt?: string;
  playLabel: string;
  /** What "Listen" plays; for a juz this comes from the juz's verse mapping. */
  listenParts?: RangePart[];
}>();

const { settings, update } = useSettings();
const { reading, update: updateReading } = useReading();
const { playParts, state, currentVerseKey, player } = usePlayer();
const { openSettings, openMemorise, showToast } = useUi();
const chapterMap = computed(() => new Map(props.chapters.map((c) => [c.id, c])));
const s = computed(() => settings.value);

const translationIds = computed(() => {
  const ids = [...s.value.translationIds];
  if (s.value.showTransliteration && !ids.includes(TRANSLITERATION_RESOURCE_ID)) ids.push(TRANSLITERATION_RESOURCE_ID);
  return ids;
});
const pages = useVersePages(toRef(props, "source"), translationIds);
// Built from a string so that saving the last verse read (which changes the
// reading state while you scroll) doesn't re-render every verse.
const bookmarkKeys = computed(() => reading.value.bookmarks.map((b) => b.verseKey).join("|"));
const bookmarked = computed(() => new Set(bookmarkKeys.value ? bookmarkKeys.value.split("|") : []));

const nameOf = (key: string) => chapterMap.value.get(chapterOf(key))?.name_simple ?? "Surah";

/** The verses "Listen" plays when the page gives no explicit parts. */
const parts = computed<RangePart[]>(() => {
  if (props.listenParts?.length) return props.listenParts;
  if (props.source.kind === "chapter") return [{ chapter: props.source.id, from: 1, to: versesInChapter(props.source.id) }];
  // A mushaf page: the verses loaded for it, grouped by surah.
  const out: RangePart[] = [];
  for (const v of pages.verses.value) {
    const c = chapterOf(v.verse_key);
    const last = out[out.length - 1];
    if (last && last.chapter === c) last.to = v.verse_number;
    else out.push({ chapter: c, from: v.verse_number, to: v.verse_number });
  }
  return out;
});

const isThisPlaying = computed(() => state.status !== "idle" && state.label === props.playLabel);
const listenLabel = computed(() => (!isThisPlaying.value ? "Listen" : state.status === "playing" ? "Pause" : "Resume"));

function listen() {
  if (isThisPlaying.value && state.status !== "ended" && state.status !== "error") return player.toggle();
  void playParts(parts.value, props.playLabel);
}

function playVerse(key: string) {
  const c = chapterOf(key);
  const n = Number(key.split(":")[1]);
  void playParts([{ chapter: c, from: n, to: n }], `${nameOf(key)} ${key}`);
}

function playFrom(key: string) {
  void playParts(parts.value, props.playLabel, { startAt: key });
}

function memoriseFrom(key: string) {
  const c = chapterOf(key);
  const n = Number(key.split(":")[1]);
  openMemorise({ chapter: c, from: n, to: Math.min(versesInChapter(c), n + 9) });
}

function onVerseClick(v: Verse) {
  playVerse(v.verse_key);
}

function onCopied(what: "text" | "link") {
  showToast(what === "link" ? "Link copied" : "Verse copied");
}

// Keep loading until the requested verse is on screen, then scroll to it.
const scrolledTo = ref<string | null>(null);
watch(
  () => [pages.verses.value.length, pages.loading.value] as const,
  async () => {
    const target = props.startAt;
    if (!target || scrolledTo.value === target || pages.loading.value || pages.error.value) return;
    if (pages.verses.value.some((v) => v.verse_key === target)) {
      scrolledTo.value = target;
      await nextTick();
      document.getElementById(`verse-${target}`)?.scrollIntoView({ block: "start" });
    } else if (pages.hasMore.value) {
      void pages.loadMore();
    }
  },
);

// Infinite scroll and "last read" tracking.
const sentinel = ref<HTMLElement | null>(null);
const root = ref<HTMLElement | null>(null);
let moreObserver: IntersectionObserver | null = null;
let readObserver: IntersectionObserver | null = null;
let lastReadTimer: ReturnType<typeof setTimeout> | undefined;

/** Saves the verse on screen once scrolling settles, not for every verse that passes by. */
function rememberLastRead(key: string) {
  clearTimeout(lastReadTimer);
  lastReadTimer = setTimeout(() => updateReading((prev) => setLastRead(prev, key)), 700);
}

watch(sentinel, (el) => {
  moreObserver?.disconnect();
  if (!el || typeof IntersectionObserver === "undefined") return;
  moreObserver = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && pages.loadMore(), { rootMargin: "900px" });
  moreObserver.observe(el);
});

watch(
  () => [pages.verses.value, s.value.readingMode] as const,
  async () => {
    await nextTick();
    readObserver?.disconnect();
    if (!root.value || typeof IntersectionObserver === "undefined") return;
    readObserver = new IntersectionObserver(
      (entries) => {
        const key = entries.filter((e) => e.isIntersecting).map((e) => (e.target as HTMLElement).dataset.verseKey)[0];
        if (key) rememberLastRead(key);
      },
      { threshold: 0.6 },
    );
    root.value.querySelectorAll("[data-verse-key]").forEach((el) => readObserver!.observe(el));
  },
  { flush: "post" },
);

// Follow the recitation.
watch(currentVerseKey, (key) => {
  if (!key || !s.value.autoScroll) return;
  document.getElementById(`verse-${key}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
});

onMounted(() => void pages.start());
onBeforeUnmount(() => {
  clearTimeout(lastReadTimer);
  moreObserver?.disconnect();
  readObserver?.disconnect();
});
</script>

<template>
  <div ref="root">
    <div class="reader-toolbar">
      <button type="button" class="btn btn-primary" @click="listen">
        <AppIcon :name="isThisPlaying && state.status === 'playing' ? 'pause' : 'play'" /> {{ listenLabel }}
      </button>
      <div class="switch" role="group" aria-label="View">
        <button type="button" :aria-pressed="s.readingMode === 'translation'" @click="update({ readingMode: 'translation' })">Verse by verse</button>
        <button type="button" :aria-pressed="s.readingMode === 'reading'" @click="update({ readingMode: 'reading' })">Reading</button>
      </div>
      <button v-if="source.kind === 'chapter'" type="button" class="icon-btn" aria-label="Memorise a passage" title="Memorise a passage" @click="openMemorise({ chapter: source.id })"><AppIcon name="repeat" /></button>
      <button type="button" class="icon-btn" aria-label="Settings" @click="openSettings"><AppIcon name="settings" /></button>
    </div>

    <ReadingView
      v-if="s.readingMode === 'reading'"
      :verses="pages.verses.value"
      :settings="s"
      :chapters="chapterMap"
      :active-key="currentVerseKey"
      :show-surah-headings="source.kind !== 'chapter'"
      @verse-click="onVerseClick"
    />
    <div v-else class="reader">
      <template v-for="v in pages.verses.value" :key="v.verse_key">
        <div v-if="source.kind !== 'chapter' && v.verse_number === 1 && chapterMap.get(chapterOf(v.verse_key))" class="surah-divider">
          <span class="chapter-arabic">{{ chapterMap.get(chapterOf(v.verse_key))!.name_arabic }}</span>
          <strong>{{ chapterMap.get(chapterOf(v.verse_key))!.name_simple }}</strong>
        </div>
        <VerseCard
          :verse="v"
          :settings="s"
          :chapter-name="nameOf(v.verse_key)"
          :active="currentVerseKey === v.verse_key"
          :bookmarked="bookmarked.has(v.verse_key)"
          @play="playVerse"
          @play-from="playFrom"
          @memorise="memoriseFrom"
          @toggle-bookmark="(k) => updateReading((prev) => toggleBookmark(prev, k))"
          @copied="onCopied"
        />
      </template>
    </div>

    <div v-if="pages.error.value" class="notice error reader" role="alert">
      {{ pages.error.value }} <button type="button" class="btn outline" @click="pages.retry">Try again</button>
    </div>
    <div v-if="pages.loading.value || (pages.verses.value.length === 0 && pages.hasMore.value && !pages.error.value)" class="reader stack" role="status" aria-label="Loading verses" style="padding: 1.5rem 0">
      <div v-for="n in 3" :key="n" class="stack" style="gap: .6rem">
        <div class="skeleton" style="height: 2.4rem; width: 80%; margin-left: auto" />
        <div class="skeleton" style="height: 1rem; width: 95%" />
        <div class="skeleton" style="height: 1rem; width: 60%" />
      </div>
    </div>
    <div v-if="pages.hasMore.value && pages.verses.value.length > 0 && !pages.loading.value && !pages.error.value" ref="sentinel" class="loading">
      <button type="button" class="btn outline" @click="pages.loadMore">Load more verses</button>
    </div>
  </div>
</template>
