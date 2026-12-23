<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import ReciterPicker from "./ReciterPicker.vue";
import { useUi } from "~/composables/useUi";
import { useSettings } from "~/composables/useStores";
import { usePlayer } from "~/composables/usePlayer";
import { useInstall } from "~/composables/useInstall";
import { PLAYBACK_RATES, type Settings } from "#shared/lib/store/settings";
import { browserFetcher, getTafsirs, getTranslations } from "#shared/lib/quran/api";
import type { TafsirResource, TranslationResource } from "#shared/lib/quran/types";
import { RECITE_MODEL } from "#shared/lib/recite/model";
import { checkModelSpeed, modelDownloaded, modelState, removeModel } from "~/utils/recite/recognizer";
import { refreshSpeechServerStatus, speechServerState } from "~/utils/recite/serverCheck";

const MAX_TRANSLATIONS = 5;
const { settingsOpen, closeSettings } = useUi();
const { settings, update, reset } = useSettings();
const { player } = usePlayer();
const { installed, ios, canInstall, install } = useInstall();
const panel = ref<HTMLElement | null>(null);
const filter = ref("");
const translations = shallowRef<TranslationResource[] | null>(null);
const tafsirs = shallowRef<TafsirResource[] | null>(null);
const loadError = ref(false);
let lastFocus: HTMLElement | null = null;

const s = computed(() => settings.value);

const reciterKey = computed({
  get: () => s.value.reciterKey,
  set: (reciterKey: string) => update({ reciterKey }),
});

async function loadLists() {
  loadError.value = false;
  try {
    const [t, f] = await Promise.all([translations.value ?? getTranslations(browserFetcher), tafsirs.value ?? getTafsirs(browserFetcher)]);
    translations.value = t;
    tafsirs.value = f;
  } catch {
    loadError.value = true;
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") closeSettings();
  if (e.key !== "Tab" || !panel.value) return;
  // Keep keyboard focus inside the drawer while it is open.
  const items = [...panel.value.querySelectorAll<HTMLElement>("button, input, select, a[href]")].filter((el) => !el.hasAttribute("disabled"));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

const modelOnDevice = ref<boolean | null>(null);
const speed = ref<string | null>(null);

async function refreshModel() {
  modelOnDevice.value = await modelDownloaded();
}

async function deleteModel() {
  await removeModel();
  speed.value = null;
  await refreshModel();
}

async function testSpeed() {
  speed.value = modelOnDevice.value ? "Checking…" : `Downloading the speech model (up to ${RECITE_MODEL.sizeMb} MB)…`;
  try {
    const r = await checkModelSpeed();
    const where = r.device === "webgpu" ? "graphics chip" : r.manyCores ? "processor, several cores" : "processor, one core";
    speed.value = `${(r.audioMs / 1000).toFixed(0)} s of recitation checked in ${(r.ms / 1000).toFixed(1)} s on this device (${where}).`;
  } catch (e) {
    speed.value = (e as Error).message;
  }
  await refreshModel();
}

watch(settingsOpen, async (open) => {
  if (open) {
    void refreshModel();
    void refreshSpeechServerStatus();
    lastFocus = document.activeElement as HTMLElement | null;
    window.addEventListener("keydown", onKey);
    void loadLists();
    await nextTick();
    panel.value?.querySelector<HTMLElement>(".panel-head button")?.focus();
  } else {
    window.removeEventListener("keydown", onKey);
    lastFocus?.focus?.();
  }
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

const visibleTranslations = computed(() => {
  const f = filter.value.trim().toLowerCase();
  const list = (translations.value ?? []).filter((t) => !f || `${t.name} ${t.author_name} ${t.language_name}`.toLowerCase().includes(f));
  const ids = s.value.translationIds;
  return [...list].sort(
    (a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)) || a.language_name.localeCompare(b.language_name) || a.name.localeCompare(b.name),
  );
});

/** Only count translations that exist in the list (an old saved id may not). */
const selectedCount = computed(() =>
  translations.value ? s.value.translationIds.filter((id) => translations.value!.some((t) => t.id === id)).length : s.value.translationIds.length,
);

function toggleTranslation(id: number) {
  update((prev) => {
    const has = prev.translationIds.includes(id);
    if (!has && prev.translationIds.length >= MAX_TRANSLATIONS) return prev;
    return { ...prev, translationIds: has ? prev.translationIds.filter((x) => x !== id) : [...prev.translationIds, id] };
  });
}

/** Turns one part of the surah intro on or off, for normal listening or for repeating. */
function setIntro(mode: keyof Settings["surahIntro"], part: "name" | "bismillah", on: boolean) {
  const cur = s.value.surahIntro;
  update({ surahIntro: { ...cur, [mode]: { ...cur[mode], [part]: on } } });
}

function set<K extends keyof Settings>(key: K, value: Settings[K]) {
  update({ [key]: value } as Partial<Settings>);
  if (key === "playbackRate") player.setRate(value as number);
}

const themes = [
  { value: "light", label: "Light" },
  { value: "sepia", label: "Sepia" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Auto" },
] as const;
const scripts = [
  { value: "uthmani", label: "Uthmani" },
  { value: "indopak", label: "IndoPak" },
  { value: "tajweed", label: "Tajweed colours" },
] as const;
</script>

<template>
  <Transition name="fade"><div v-if="settingsOpen" class="overlay" aria-hidden="true" @click="closeSettings" /></Transition>
  <Transition name="slide">
    <aside v-if="settingsOpen" ref="panel" class="drawer" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div class="panel-head">
        <h2 id="settings-title">Settings</h2>
        <button type="button" class="icon-btn" aria-label="Close settings" @click="closeSettings"><AppIcon name="close" /></button>
      </div>

      <h3>Theme</h3>
      <div class="segmented" role="group" aria-label="Theme">
        <button v-for="t in themes" :key="t.value" type="button" class="btn" :aria-pressed="s.theme === t.value" @click="set('theme', t.value)">{{ t.label }}</button>
      </div>

      <h3>Reading</h3>
      <div class="field" role="group" aria-label="Arabic script">
        <span>Arabic script</span>
        <div class="segmented">
          <button v-for="o in scripts" :key="o.value" type="button" class="btn" :aria-pressed="s.script === o.value" @click="set('script', o.value)">{{ o.label }}</button>
        </div>
      </div>
      <div class="field">
        <span>Arabic font size</span>
        <div class="stepper">
          <button type="button" class="icon-btn" aria-label="Decrease Arabic font size" :disabled="s.arabicFontSize <= 1" @click="set('arabicFontSize', s.arabicFontSize - 1)">−</button>
          <output aria-label="Arabic font size">{{ s.arabicFontSize }}</output>
          <button type="button" class="icon-btn" aria-label="Increase Arabic font size" :disabled="s.arabicFontSize >= 10" @click="set('arabicFontSize', s.arabicFontSize + 1)">+</button>
        </div>
      </div>

      <h3>Translations</h3>
      <div class="field">
        <span>Translation font size</span>
        <div class="stepper">
          <button type="button" class="icon-btn" aria-label="Decrease translation font size" :disabled="s.translationFontSize <= 1" @click="set('translationFontSize', s.translationFontSize - 1)">−</button>
          <output aria-label="Translation font size">{{ s.translationFontSize }}</output>
          <button type="button" class="icon-btn" aria-label="Increase translation font size" :disabled="s.translationFontSize >= 10" @click="set('translationFontSize', s.translationFontSize + 1)">+</button>
        </div>
      </div>
      <label class="check"><input type="checkbox" :checked="s.showTransliteration" @change="set('showTransliteration', ($event.target as HTMLInputElement).checked)"> Show transliteration</label>
      <div class="field">
        <span>Choose up to {{ MAX_TRANSLATIONS }} ({{ selectedCount }} selected)</span>
        <input v-model="filter" type="search" placeholder="Filter by language or name" aria-label="Filter translations">
        <div class="option-list">
          <p v-if="!translations && !loadError" class="muted small">Loading translations…</p>
          <p v-if="loadError" class="error small">Couldn't load the lists. <button type="button" class="link-btn" @click="loadLists">Try again</button></p>
          <label v-for="t in visibleTranslations" :key="t.id" class="check">
            <input
              type="checkbox"
              :checked="s.translationIds.includes(t.id)"
              :disabled="!s.translationIds.includes(t.id) && s.translationIds.length >= MAX_TRANSLATIONS"
              @change="toggleTranslation(t.id)"
            >
            <span>{{ t.translated_name?.name ?? t.name }} <span class="muted small">{{ t.language_name }}</span></span>
          </label>
        </div>
      </div>

      <h3>Word by word</h3>
      <label class="check"><input type="checkbox" :checked="s.wordByWordInline.translation" @change="set('wordByWordInline', { ...s.wordByWordInline, translation: ($event.target as HTMLInputElement).checked })"> Show translation under each word</label>
      <label class="check"><input type="checkbox" :checked="s.wordByWordInline.transliteration" @change="set('wordByWordInline', { ...s.wordByWordInline, transliteration: ($event.target as HTMLInputElement).checked })"> Show transliteration under each word</label>
      <label class="field">
        <span>On hover (with a mouse)</span>
        <select :value="s.wordTooltip" @change="set('wordTooltip', ($event.target as HTMLSelectElement).value as Settings['wordTooltip'])">
          <option value="translation">Translation</option>
          <option value="transliteration">Transliteration</option>
          <option value="both">Both</option>
          <option value="none">Nothing</option>
        </select>
      </label>

      <h3>App on this device</h3>
      <p v-if="installed" class="small" style="margin-top: 0">Hifz Quraan is installed on this device.</p>
      <template v-else>
        <button v-if="canInstall" type="button" class="btn outline" @click="install">Install on this device</button>
        <p class="muted small" :style="canInstall ? '' : 'margin-top: 0'">
          <template v-if="canInstall">It opens from your home screen in its own window, and works offline.</template>
          <template v-else-if="ios">In Safari, tap Share, then Add to Home Screen.</template>
          <template v-else>In your browser's menu, choose Install app or Add to Home screen.</template>
        </p>
      </template>

      <h3>Audio</h3>
      <ReciterPicker v-model="reciterKey" />
      <label class="field">
        <span>Speed</span>
        <select :value="s.playbackRate" @change="set('playbackRate', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="r in PLAYBACK_RATES" :key="r" :value="r">{{ r }}×</option>
        </select>
      </label>
      <label class="check"><input type="checkbox" :checked="s.autoScroll" @change="set('autoScroll', ($event.target as HTMLInputElement).checked)"> Scroll to the verse being recited</label>
      <label class="check"><input type="checkbox" :checked="s.keepRecent" @change="set('keepRecent', ($event.target as HTMLInputElement).checked)"> Keep the last 3 recitations on this device</label>
      <p class="muted small" style="margin-top: 0">Replaying them then uses no data. Long surahs from whole-surah reciters are streamed instead; download them to keep them.</p>

      <h3>Before a surah</h3>
      <p class="muted small" style="margin-top: 0">When a surah plays from its first verse. Your device's voice says the name; Bismillah is in the reciter's voice. At-Tawbah has no Bismillah, and in Al-Fatihah it is the first verse.</p>
      <span class="field-label">Normal listening</span>
      <label class="check"><input type="checkbox" :checked="s.surahIntro.listen.name" @change="setIntro('listen', 'name', ($event.target as HTMLInputElement).checked)"> Say the surah's name and if it is Makki or Madani</label>
      <label class="check"><input type="checkbox" :checked="s.surahIntro.listen.bismillah" @change="setIntro('listen', 'bismillah', ($event.target as HTMLInputElement).checked)"> Play Bismillah</label>
      <span class="field-label">When verses or the passage repeat</span>
      <label class="check"><input type="checkbox" :checked="s.surahIntro.repeat.name" @change="setIntro('repeat', 'name', ($event.target as HTMLInputElement).checked)"> Say the surah's name and if it is Makki or Madani</label>
      <label class="check"><input type="checkbox" :checked="s.surahIntro.repeat.bismillah" @change="setIntro('repeat', 'bismillah', ($event.target as HTMLInputElement).checked)"> Play Bismillah</label>

      <h3>Recite from memory</h3>
      <label class="check"><input type="checkbox" :checked="s.reciteSound" @change="set('reciteSound', ($event.target as HTMLInputElement).checked)"> Play a short sound on a mistake</label>
      <label class="check"><input type="checkbox" :checked="s.reciteVibrate" @change="set('reciteVibrate', ($event.target as HTMLInputElement).checked)"> Vibrate on a mistake</label>
      <label class="check"><input type="checkbox" :checked="s.reciteShowWords" @change="set('reciteShowWords', ($event.target as HTMLInputElement).checked)"> Show words as I recite them</label>
      <div class="field" role="group" aria-label="How strict">
        <span>How strict</span>
        <div class="segmented">
          <button type="button" class="btn" :aria-pressed="s.reciteStrictness === 'lenient'" @click="set('reciteStrictness', 'lenient')">Lenient</button>
          <button type="button" class="btn" :aria-pressed="s.reciteStrictness === 'strict'" @click="set('reciteStrictness', 'strict')">Strict</button>
        </div>
      </div>
      <p class="muted small" style="margin-top: 0">Lenient forgives small slips inside a word. Tashkeel and tajweed aren't checked yet, only the words.</p>
      <label v-if="speechServerState.status !== 'not-set-up'" class="check"><input type="checkbox" :checked="s.reciteServer" @change="set('reciteServer', ($event.target as HTMLInputElement).checked)"> Check again on the Hifz Quraan server (more accurate)</label>
      <p v-if="speechServerState.status !== 'not-set-up'" class="muted small" style="margin-top: 0">
        After each pause, what you recited is sent to the app's own server, checked by a bigger model and not kept.
        <template v-if="speechServerState.status === 'unavailable'">The server isn't answering right now, so the model on this device is used.</template>
      </p>
      <div class="field">
        <span>Speech model</span>
        <p class="small" style="margin: 0">
          <template v-if="modelOnDevice">On this device, for the words that appear as you recite.</template>
          <template v-else>Not downloaded yet (up to {{ RECITE_MODEL.sizeMb }} MB). It downloads the first time you recite.</template>
        </p>
        <div class="recite-buttons">
          <button type="button" class="btn outline" :disabled="modelState.status === 'loading'" @click="testSpeed">Test speed on this device</button>
          <button v-if="modelOnDevice" type="button" class="btn outline" @click="deleteModel"><AppIcon name="trash" /> Remove</button>
        </div>
        <p v-if="speed" class="small muted" role="status" style="margin: 0">{{ speed }}</p>
      </div>

      <h3>Tafsir</h3>
      <label class="field">
        <span>Default tafsir</span>
        <select :value="s.tafsirId" :disabled="!tafsirs" @change="set('tafsirId', Number(($event.target as HTMLSelectElement).value))">
          <option v-if="!tafsirs" :value="s.tafsirId">Loading…</option>
          <option v-for="t in tafsirs ?? []" :key="t.id" :value="t.id">{{ t.translated_name?.name ?? t.name }} ({{ t.language_name }})</option>
        </select>
      </label>

      <h3>Reset</h3>
      <button type="button" class="btn outline" @click="reset">Reset all settings</button>
      <p class="muted small">Settings, bookmarks, your reading place and downloads are saved on this device only.</p>
    </aside>
  </Transition>
</template>
