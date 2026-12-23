<script setup lang="ts">
// Recite from memory: the verses are hidden, you recite aloud, and each word
// appears as you say it. Mistakes show in red, with a short sound (Settings).

import { computed, onMounted, ref, shallowRef, watch } from "vue";
import AppIcon from "~/components/AppIcon.vue";
import { useChapters } from "~/composables/useQuranData";
import { useRecite } from "~/composables/useRecite";
import { usePlayer } from "~/composables/usePlayer";
import { useUi } from "~/composables/useUi";
import { browserFetcher, getVerses } from "#shared/lib/quran/api";
import { parseIntInRange } from "#shared/lib/quran/verseKey";
import { TOTAL_CHAPTERS, VERSE_COUNTS } from "#shared/lib/quran/constants";
import { makeExpected, type ExpectedWord } from "#shared/lib/recite/align";
import { RECITE_MODEL } from "#shared/lib/recite/model";
import { loadModel, modelDownloaded, modelState } from "~/utils/recite/recognizer";
import { refreshSpeechServerStatus, speechServerState } from "~/utils/recite/serverCheck";
import { useSettings } from "~/composables/useStores";

const route = useRoute();
const router = useRouter();
const parsedId = parseIntInRange(String(route.params.surah), 1, TOTAL_CHAPTERS);
if (!parsedId) throw createError({ statusCode: 404, statusMessage: "Surah not found", fatal: true });
const id: number = parsedId;
const verseCount = VERSE_COUNTS[id - 1] ?? 1;

const { data: chapters } = await useChapters();
const chapter = computed(() => chapters.value?.find((c) => c.id === id));
const { settings } = useSettings();
const { playParts } = usePlayer();
const { openSettings } = useUi();

const q = (name: string) => (typeof route.query[name] === "string" ? parseIntInRange(route.query[name] as string, 1, verseCount) : null);
const from = ref(q("from") ?? 1);
const to = ref(Math.max(from.value, q("to") ?? verseCount));
watch(from, (f) => {
  if (to.value < f) to.value = f;
});
watch(to, (t) => {
  if (from.value > t) from.value = t;
});
watch([from, to], ([f, t]) => {
  void router.replace({ query: { from: f, to: t } });
  void loadWords();
});

const expected = shallowRef<ExpectedWord[]>([]);
const loadError = ref<string | null>(null);
const loadingWords = ref(true);
const downloaded = ref<boolean | null>(null);

const recite = useRecite(() => expected.value);
const { state, words, extras, next, hinted, mistakes } = recite;

async function loadWords() {
  loadingWords.value = true;
  loadError.value = null;
  try {
    const firstPage = Math.floor((from.value - 1) / 50) + 1;
    const lastPage = Math.floor((to.value - 1) / 50) + 1;
    const out: ExpectedWord[] = [];
    for (let page = firstPage; page <= lastPage; page++) {
      const res = await getVerses(browserFetcher, { kind: "chapter", id }, { translations: [], page, perPage: 50 });
      for (const v of res.verses) {
        if (v.verse_number < from.value || v.verse_number > to.value) continue;
        for (const w of v.words ?? []) {
          if (w.char_type_name === "word" && w.text_uthmani) out.push(makeExpected(v.verse_key, w.position, w.text_uthmani));
        }
      }
    }
    expected.value = out;
    recite.reset();
  } catch {
    loadError.value = "Couldn't load the verses. Check your connection and try again.";
  } finally {
    loadingWords.value = false;
  }
}

onMounted(async () => {
  void loadWords();
  void refreshSpeechServerStatus();
  downloaded.value = await modelDownloaded();
  // Already on this device: start it now, so "Start reciting" is instant.
  if (downloaded.value) loadModel().catch(() => undefined);
});

/** The verses, each with its words and their results. */
interface Shown {
  verseKey: string;
  number: number;
  words: { index: number; text: string; status: string; heard?: string; tentative?: boolean; hinted: boolean }[];
  extrasAfter: Map<number, ExtraWord[]>;
  done: boolean;
  mistakes: number;
}
type ExtraWord = (typeof extras.value)[number];

const verses = computed<Shown[]>(() => {
  const out: Shown[] = [];
  const byAfter = new Map<number, ExtraWord[]>();
  for (const e of extras.value) byAfter.set(e.after, [...(byAfter.get(e.after) ?? []), e]);
  expected.value.forEach((w, index) => {
    let v = out[out.length - 1];
    if (!v || v.verseKey !== w.verseKey) {
      v = { verseKey: w.verseKey, number: Number(w.verseKey.split(":")[1]), words: [], extrasAfter: new Map(), done: true, mistakes: 0 };
      out.push(v);
    }
    const r = words.value[index] ?? { status: "pending" };
    v.words.push({ index, text: w.text, status: r.status, heard: r.heard, tentative: r.tentative, hinted: hinted.value.has(index) });
    const ex = byAfter.get(index);
    if (ex) v.extrasAfter.set(index, ex);
    if (r.status === "pending") v.done = false;
    if ((r.status === "wrong" || r.status === "skipped") && !r.tentative) v.mistakes++;
    v.mistakes += (ex ?? []).filter((e) => !e.tentative).length;
  });
  return out;
});

/** Words added before the first verse of the passage. */
const extrasBefore = computed(() => extras.value.filter((e) => e.after === -1 && !e.tentative));
const currentVerse = computed(() => expected.value[Math.min(next.value, expected.value.length - 1)]?.verseKey ?? null);
/** Verses up to the one being recited; the rest stay out of sight. */
const visible = computed(() => {
  if (state.phase === "done") return verses.value.filter((v) => v.words.some((w) => w.status !== "pending"));
  const i = verses.value.findIndex((v) => v.verseKey === currentVerse.value);
  return verses.value.slice(0, i < 0 ? verses.value.length : i + 1);
});
const versesWithMistakes = computed(() => verses.value.filter((v) => v.mistakes > 0));
const recitedCount = computed(() => verses.value.filter((v) => v.words.some((w) => w.status !== "pending")).length);

const peeking = ref(false);
const opened = ref<number | null>(null);
const openedExtra = ref<string | null>(null);

function wordClass(w: Shown["words"][number], verseDone: boolean) {
  if (peeking.value && w.status === "pending") return "w-peek";
  if (w.status === "pending") return w.hinted ? "w-hint" : "w-hidden";
  if (w.tentative) return "w-hidden w-busy";
  if (w.status === "wrong") return "w-wrong";
  if (w.status === "skipped") return "w-skipped";
  return settings.value.reciteShowWords || verseDone || state.phase === "done" ? "w-ok" : "w-hidden w-said";
}

function listenToMistakes() {
  const parts = versesWithMistakes.value.map((v) => ({ chapter: id, from: v.number, to: v.number }));
  if (parts.length) void playParts(parts, `${chapter.value?.name_simple ?? "Surah"}: verses to revise`, { intro: null });
}

const slow = computed(() => modelState.lastCheckMs !== null && modelState.lastAudioMs !== null && modelState.lastCheckMs > modelState.lastAudioMs * 1.2);
const downloadPct = computed(() => Math.round((modelState.progress ?? 0) * 100));

useHead(() => ({ title: chapter.value ? `Recite ${chapter.value.name_simple} from memory` : "Recite from memory" }));
</script>

<template>
  <div class="recite">
    <header class="reader-header">
      <p class="muted small" style="margin: 0">Recite from memory</p>
      <h1><span class="roundel">{{ id }}</span> {{ chapter?.name_simple ?? `Surah ${id}` }}</h1>
    </header>

    <section v-if="state.phase === 'setup'" class="recite-setup">
      <div class="two-col">
        <label class="field">
          <span>From verse</span>
          <select v-model.number="from"><option v-for="n in verseCount" :key="n" :value="n">{{ n }}</option></select>
        </label>
        <label class="field">
          <span>To verse</span>
          <select v-model.number="to"><option v-for="n in verseCount" :key="n" :value="n">{{ n }}</option></select>
        </label>
      </div>
      <p class="muted small">
        The verses are hidden. Recite aloud and each word appears as you say it. Mistakes show in red<template v-if="settings.reciteSound"> with a short sound</template>.
        You can change this in <button type="button" class="link-btn" @click="openSettings">Settings</button>.
      </p>
      <p v-if="downloaded === false" class="muted small">
        The first time, the app downloads a speech model trained on Quran recitation (up to {{ RECITE_MODEL.sizeMb }} MB, once).
        It runs on this device. Wi-Fi is a good idea.
      </p>
      <p class="muted small">
        <template v-if="settings.reciteServer && speechServerState.status === 'available'">
          After each pause, your recitation is also checked on the Hifz Quraan server by a bigger model, for accuracy. It isn't kept.
          You can turn this off in Settings.
        </template>
        <template v-else>Your recitation is checked on this device and never leaves it.</template>
      </p>
      <p v-if="loadError" class="error small" role="alert">{{ loadError }} <button type="button" class="link-btn" @click="loadWords">Try again</button></p>
      <p v-if="state.error" class="error small" role="alert">{{ state.error }}</p>
      <button type="button" class="btn btn-primary mic-btn" :disabled="loadingWords || !!loadError || !expected.length" @click="recite.start">
        <AppIcon name="mic" /> {{ downloaded === false ? `Download and start` : "Start reciting" }}
      </button>
    </section>

    <section v-if="state.phase === 'starting'" class="recite-setup" role="status">
      <template v-if="modelState.status === 'loading' && modelState.progress !== null && modelState.progress < 1">
        <div class="meter"><i :style="{ width: `${downloadPct}%` }" /></div>
        <p class="small muted">Downloading the speech model, {{ modelState.loadedMb.toFixed(0) }} of {{ modelState.totalMb.toFixed(0) }} MB</p>
      </template>
      <p v-else class="small muted">Getting ready…</p>
    </section>

    <div v-if="state.phase !== 'setup' && state.phase !== 'starting'" class="recite-verses" lang="ar" dir="rtl">
      <div v-for="v in visible" :key="v.verseKey" class="recite-verse" :class="{ current: v.verseKey === currentVerse && state.phase !== 'done' }">
        <p class="recite-line" :style="{ fontSize: `var(--arabic-size)` }">
          <template v-for="w in v.words" :key="w.index">
            <span v-if="w.index === 0 && extrasBefore.length" class="w-extra" role="button" tabindex="0" aria-label="Added word" @click="openedExtra = extrasBefore.map((e) => e.heard).join(' ')">+</span>
            <span
              class="w"
              :class="wordClass(w, v.done)"
              :role="w.status === 'wrong' || w.status === 'skipped' ? 'button' : undefined"
              :tabindex="w.status === 'wrong' || w.status === 'skipped' ? 0 : undefined"
              @click="w.status === 'wrong' || w.status === 'skipped' ? (opened = opened === w.index ? null : w.index) : undefined"
            >{{ w.text }}</span>
            <span v-if="v.extrasAfter.get(w.index)?.some((e) => !e.tentative)" class="w-extra" role="button" tabindex="0" aria-label="Added word" @click="openedExtra = v.extrasAfter.get(w.index)!.map((e) => e.heard).join(' ')">+</span>
            {{ " " }}
          </template>
          <span class="roundel" dir="ltr">{{ v.number }}</span>
        </p>
        <template v-for="w in v.words" :key="`d${w.index}`">
          <div v-if="opened === w.index" class="recite-note" dir="ltr" lang="en">
            <span v-if="w.status === 'wrong'">You said <b lang="ar">{{ w.heard }}</b>. </span>
            <span v-else>This word was skipped. </span>
            <button type="button" class="link-btn" @click="recite.markCorrect(w.index); opened = null">That was right</button>
          </div>
        </template>
      </div>
      <p v-if="openedExtra" class="recite-note" dir="ltr" lang="en">Added: <b lang="ar">{{ openedExtra }}</b> <button type="button" class="link-btn" @click="openedExtra = null">OK</button></p>
    </div>

    <section v-if="state.phase === 'listening' || state.phase === 'finishing'" class="recite-controls">
      <p class="small muted" role="status" style="margin: 0">
        {{ state.phase === "finishing" ? "Checking the last words…" : state.speaking ? "Listening…" : "Listening. Recite when you're ready." }}
        <template v-if="slow"> This device checks slowly, so words appear after you pause.</template>
      </p>
      <p v-if="state.error" class="error small" role="alert">{{ state.error }}</p>
      <div class="recite-buttons">
        <button type="button" class="btn outline" @pointerdown="peeking = true" @pointerup="peeking = false" @pointerleave="peeking = false" @keydown.space.prevent="peeking = true" @keyup.space="peeking = false">
          <AppIcon name="eye" /> Hold to peek
        </button>
        <button type="button" class="btn outline" @click="recite.hint">Hint</button>
        <button type="button" class="btn outline" @click="recite.restartVerse"><AppIcon name="repeat" /> Verse again</button>
      </div>
      <button type="button" class="btn btn-primary mic-btn" :class="{ live: state.speaking }" :disabled="state.phase === 'finishing'" @click="recite.finish">
        <AppIcon name="mic" /> Stop
      </button>
    </section>

    <section v-if="state.phase === 'done'" class="recite-summary">
      <h2>{{ mistakes === 0 ? "No mistakes" : `${mistakes} mistake${mistakes === 1 ? "" : "s"}` }}</h2>
      <p class="muted">
        {{ recitedCount }} verse{{ recitedCount === 1 ? "" : "s" }} recited<template v-if="versesWithMistakes.length">, mistakes in
          {{ versesWithMistakes.map((v) => v.verseKey).join(", ") }}</template>.
      </p>
      <div class="recite-buttons">
        <button type="button" class="btn btn-primary" @click="recite.startOver"><AppIcon name="mic" /> Recite again</button>
        <button v-if="versesWithMistakes.length" type="button" class="btn outline" @click="listenToMistakes"><AppIcon name="play" /> Listen to those verses</button>
        <NuxtLink class="btn outline" :to="`/surah/${id}?verse=${from}`">Read the surah</NuxtLink>
      </div>
    </section>

    <p class="muted small recite-credit">Speech model: {{ RECITE_MODEL.credit }}. It can make mistakes and doesn't replace a teacher.</p>
  </div>
</template>
