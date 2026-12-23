<script setup lang="ts">
// "Memorise a passage": pick a surah, a verse range and a reciter, choose how
// many times each verse and the whole passage repeat, then play it, keep it
// offline, or (where allowed) save it as one MP3.

import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import ReciterPicker from "./ReciterPicker.vue";
import { useUi } from "~/composables/useUi";
import { useSettings } from "~/composables/useStores";
import { usePlayer } from "~/composables/usePlayer";
import { useChapters } from "~/composables/useQuranData";
import { downloadRange, saveRangeAsMp3, type DownloadProgress } from "~/utils/downloads";
import { audioStore } from "~/utils/audioStore";
import { fallbackReciter, reciterLabel } from "#shared/lib/audio/reciters";
import { useReciterList } from "~/utils/audioSources";
import { downloadId, formatBytes } from "#shared/lib/audio/store";
import { VERSE_COUNTS } from "#shared/lib/quran/constants";
import { isRepeating, startsSurah } from "#shared/lib/audio/intro";

const VERSE_REPEATS = [1, 2, 3, 4, 5, 7, 10, 15, 20];
const RANGE_REPEATS = [1, 2, 3, 5, 7, 10, 20, 0];

const { memorise, closeMemorise, showToast } = useUi();
const { settings, update } = useSettings();
const { playParts } = usePlayer();
const { data: chapters } = useChapters();
const reciters = useReciterList();
const sheet = ref<HTMLElement | null>(null);

const chapter = ref(1);
const from = ref(1);
const to = ref(7);
const reciterKey = ref(settings.value.reciterKey);
const verseRepeat = ref(settings.value.verseRepeat);
const rangeRepeat = ref(settings.value.rangeRepeat);
const busy = ref<null | "download" | "mp3">(null);
const progress = ref<DownloadProgress | null>(null);
const message = ref<{ text: string; error?: boolean } | null>(null);
let abort: AbortController | null = null;

const verseCount = computed(() => VERSE_COUNTS[chapter.value - 1] ?? 1);
const chapterName = computed(() => chapters.value?.find((c) => c.id === chapter.value)?.name_simple ?? `Surah ${chapter.value}`);
const reciter = computed(() => reciters.value?.find((r) => r.key === reciterKey.value) ?? fallbackReciter(reciterKey.value));
const verseOptions = computed(() => Array.from({ length: verseCount.value }, (_, i) => i + 1));
const downloaded = computed(() => audioStore.index.value.downloads.some((d) => d.id === downloadId(reciterKey.value, chapter.value, from.value, to.value)));

watch(memorise, async (preset) => {
  if (!preset) return;
  chapter.value = preset.chapter;
  from.value = preset.from ?? 1;
  to.value = preset.to ?? VERSE_COUNTS[preset.chapter - 1] ?? 1;
  reciterKey.value = settings.value.reciterKey;
  verseRepeat.value = settings.value.verseRepeat;
  rangeRepeat.value = settings.value.rangeRepeat;
  message.value = null;
  progress.value = null;
  await nextTick();
  sheet.value?.querySelector<HTMLElement>("select")?.focus();
});

watch(chapter, (c, old) => {
  if (old === undefined || !memorise.value || c === memorise.value.chapter) return;
  from.value = 1;
  to.value = VERSE_COUNTS[c - 1] ?? 1;
});
watch(from, (f) => {
  if (to.value < f) to.value = f;
});
watch(to, (t) => {
  if (from.value > t) from.value = t;
});

const summary = computed(() => {
  const verses = to.value - from.value + 1;
  const each = verseRepeat.value > 1 ? `, each ${verseRepeat.value} times` : "";
  const all = rangeRepeat.value === 0 ? ", until you stop" : rangeRepeat.value > 1 ? `, ${rangeRepeat.value} rounds` : "";
  return `${chapterName.value} ${chapter.value}:${from.value}${verses > 1 ? `-${to.value}` : ""}, ${verses} verse${verses > 1 ? "s" : ""}${each}${all}`;
});

/** The intro choices that apply to this passage: repeating, or normal listening. */
const introMode = computed(() => (isRepeating({ verseRepeat: verseRepeat.value, rangeRepeat: rangeRepeat.value }) ? "repeat" : "listen"));
const showIntro = computed(() => startsSurah({ chapter: chapter.value, from: from.value, to: to.value }));
const intro = computed(() => settings.value.surahIntro[introMode.value]);

function setIntro(part: "name" | "bismillah", on: boolean) {
  const cur = settings.value.surahIntro;
  update({ surahIntro: { ...cur, [introMode.value]: { ...cur[introMode.value], [part]: on } } });
}

function remember() {
  update({ reciterKey: reciterKey.value, verseRepeat: verseRepeat.value, rangeRepeat: rangeRepeat.value });
}

function play() {
  remember();
  void playParts([{ chapter: chapter.value, from: from.value, to: to.value }], `${chapterName.value} ${chapter.value}:${from.value}-${to.value}`, {
    reciterKey: reciterKey.value,
    reciterName: reciterLabel(reciter.value),
    repeat: { verseRepeat: verseRepeat.value, rangeRepeat: rangeRepeat.value },
  });
  closeMemorise();
}

const req = () => ({ reciter: reciter.value, chapter: chapter.value, chapterName: chapterName.value, from: from.value, to: to.value });

async function download() {
  remember();
  busy.value = "download";
  message.value = null;
  abort = new AbortController();
  try {
    const entry = await downloadRange(req(), (p) => (progress.value = p), abort.signal);
    message.value = {
      text:
        entry.from === from.value && entry.to === to.value
          ? `Saved for offline listening (${formatBytes(entry.bytes)}).`
          : `This reciter has no verse timings for this surah, so the whole surah was saved (${formatBytes(entry.bytes)}).`,
    };
    showToast("Saved for offline listening");
  } catch (e) {
    message.value = { text: (e as Error).message, error: true };
  } finally {
    busy.value = null;
    progress.value = null;
    abort = null;
  }
}

async function saveMp3() {
  remember();
  busy.value = "mp3";
  message.value = null;
  try {
    const name = await saveRangeAsMp3(req(), { verseRepeat: verseRepeat.value, rangeRepeat: rangeRepeat.value }, (p) => (progress.value = p));
    message.value = { text: `Saved “${name}”. Your browser puts it in your Downloads folder.` };
  } catch (e) {
    message.value = { text: (e as Error).message, error: true };
  } finally {
    busy.value = null;
    progress.value = null;
  }
}

function cancel() {
  abort?.abort();
}

/** Recite the passage from memory, with the app checking it. */
function testMe() {
  const target = `/recite/${chapter.value}?from=${from.value}&to=${to.value}`;
  closeMemorise();
  void navigateTo(target);
}

function close() {
  if (busy.value === "download") cancel();
  closeMemorise();
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") close();
}
watch(memorise, (open) => {
  if (open) window.addEventListener("keydown", onKey);
  else window.removeEventListener("keydown", onKey);
});

</script>

<template>
  <Transition name="fade"><div v-if="memorise" class="overlay" aria-hidden="true" @click="close" /></Transition>
  <Transition name="rise">
    <section v-if="memorise" ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="memorise-title">
      <div class="sheet-grip" aria-hidden="true" />
      <div class="panel-head">
        <h2 id="memorise-title">Memorise a passage</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="close"><AppIcon name="close" /></button>
      </div>

      <label class="field">
        <span>Surah</span>
        <select v-model.number="chapter">
          <option v-for="n in 114" :key="n" :value="n">{{ n }}. {{ chapters?.find((c) => c.id === n)?.name_simple ?? `Surah ${n}` }}</option>
        </select>
      </label>
      <div class="two-col">
        <label class="field">
          <span>From verse</span>
          <select v-model.number="from"><option v-for="n in verseOptions" :key="n" :value="n">{{ n }}</option></select>
        </label>
        <label class="field">
          <span>To verse</span>
          <select v-model.number="to"><option v-for="n in verseOptions" :key="n" :value="n">{{ n }}</option></select>
        </label>
      </div>

      <ReciterPicker v-model="reciterKey" />

      <div class="two-col">
        <label class="field">
          <span>Play each verse</span>
          <select v-model.number="verseRepeat"><option v-for="n in VERSE_REPEATS" :key="n" :value="n">{{ n === 1 ? "Once" : `${n} times` }}</option></select>
        </label>
        <label class="field">
          <span>Play the passage</span>
          <select v-model.number="rangeRepeat"><option v-for="n in RANGE_REPEATS" :key="n" :value="n">{{ n === 0 ? "Until I stop" : n === 1 ? "Once" : `${n} times` }}</option></select>
        </label>
      </div>

      <fieldset v-if="showIntro" class="intro-choices">
        <legend class="field-label">Before the surah{{ introMode === "repeat" ? ", when repeating" : "" }}</legend>
        <label class="check"><input type="checkbox" :checked="intro.name" @change="setIntro('name', ($event.target as HTMLInputElement).checked)"> Say its name and if it is Makki or Madani</label>
        <label v-if="chapter !== 1 && chapter !== 9" class="check"><input type="checkbox" :checked="intro.bismillah" @change="setIntro('bismillah', ($event.target as HTMLInputElement).checked)"> Play Bismillah</label>
      </fieldset>

      <p class="muted small" style="margin: 0">{{ summary }}</p>

      <div v-if="progress" class="stack" style="gap: .35rem; margin-top: .9rem" role="status">
        <div class="meter"><i :style="{ width: `${Math.round((progress.file - 1 + (progress.files === 1 ? 0.5 : 1)) / progress.files * 100)}%` }" /></div>
        <span class="small muted">Downloading file {{ progress.file }} of {{ progress.files }}, {{ formatBytes(progress.bytes) }}</span>
      </div>
      <p v-if="message" class="small" :class="{ error: message.error }" role="status" style="margin: .75rem 0 0">{{ message.text }}</p>

      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" :disabled="!!busy" @click="play"><AppIcon name="play" /> Play and repeat</button>
        <button v-if="busy === 'download'" type="button" class="btn outline" @click="cancel">Cancel download</button>
        <button v-else type="button" class="btn outline" :disabled="!!busy || downloaded" @click="download">
          <AppIcon :name="downloaded ? 'check' : 'download'" /> {{ downloaded ? "Downloaded" : "Download for offline" }}
        </button>
        <button v-if="reciter.exportable" type="button" class="btn outline" :disabled="!!busy" @click="saveMp3"><AppIcon name="download" /> Save MP3</button>
        <button type="button" class="btn outline" :disabled="!!busy" @click="testMe"><AppIcon name="mic" /> Test me</button>
      </div>
      <p class="muted small" style="margin-bottom: 0">
        Downloads play in Hifz Quraan with no connection.
        <template v-if="!reciter.exportable">Quran.com recitations stay inside the app under their terms; Islamic Network reciters can also be saved as an MP3 file.</template>
      </p>
    </section>
  </Transition>
</template>
