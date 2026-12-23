<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { usePlayer } from "~/composables/usePlayer";
import { useSettings } from "~/composables/useStores";
import { useUi } from "~/composables/useUi";
import { PLAYBACK_RATES } from "#shared/lib/store/settings";

const VERSE_REPEATS = [1, 2, 3, 5, 7, 10, 20];
const RANGE_REPEATS = [1, 2, 3, 5, 10, 0];

const { player, state } = usePlayer();
const { settings, update } = useSettings();
const { openMemorise } = useUi();
const dock = ref<HTMLElement | null>(null);

const visible = computed(() => state.status !== "idle");
const p = computed(() => state.progress);
const busy = computed(() => state.status === "loading");

const verseRepeat = computed(() => state.request?.repeat.verseRepeat ?? settings.value.verseRepeat);
const rangeRepeat = computed(() => state.request?.repeat.rangeRepeat ?? settings.value.rangeRepeat);
const verseChoices = computed(() => [...new Set([...VERSE_REPEATS, verseRepeat.value])].sort((a, b) => a - b));
const rangeChoices = computed(() => {
  const finite = [...new Set([...RANGE_REPEATS.filter(Boolean), rangeRepeat.value].filter(Boolean))].sort((a, b) => a - b);
  return [...finite, 0];
});

/** One tick per verse for short selections; a plain bar for long ones. */
const ticks = computed(() => {
  const total = p.value?.verses ?? 0;
  if (!total) return [];
  if (total <= 60) return Array.from({ length: total }, (_, i) => (i + 1 < p.value!.verse ? "done" : i + 1 === p.value!.verse ? "now" : ""));
  const done = Math.round(((p.value!.verse - 1) / total) * 60);
  return Array.from({ length: 60 }, (_, i) => (i < done ? "done" : i === done ? "now" : ""));
});

const subline = computed(() => {
  if (state.status === "error") return state.error;
  if (state.loadingText) return state.loadingText;
  if (busy.value && !p.value) return "Loading recitation…";
  if (state.status === "ended") return "Finished. Press play to start again.";
  if (!p.value) return state.reciterName;
  if (state.announcing) return state.announcing;
  if (p.value.intro) return p.value.intro === "bismillah" ? "Bismillah" : "Introducing the surah";
  const round = p.value.rounds === 1 ? "" : p.value.rounds === 0 ? `, round ${p.value.round}` : `, round ${p.value.round} of ${p.value.rounds}`;
  return `Verse ${p.value.verseKey}, ${p.value.verse} of ${p.value.verses}${round}`;
});

function setVerseRepeat(n: number) {
  update({ verseRepeat: n });
  player.setRepeat({ verseRepeat: n, rangeRepeat: rangeRepeat.value });
}
function setRangeRepeat(n: number) {
  update({ rangeRepeat: n });
  player.setRepeat({ verseRepeat: verseRepeat.value, rangeRepeat: n });
}
function setRate(r: number) {
  update({ playbackRate: r });
  player.setRate(r);
}
function repeatPassage() {
  const parts = state.request?.parts;
  const chapter = Number(p.value?.verseKey.split(":")[0]) || parts?.[0]?.chapter || 1;
  const part = parts?.find((x) => x.chapter === chapter);
  openMemorise({ chapter, from: part?.from, to: part?.to });
}

// Lets the page leave room for the dock (the --dock-h variable).
let observer: ResizeObserver | null = null;
watch(dock, (el) => {
  observer?.disconnect();
  if (!el || typeof ResizeObserver === "undefined") {
    document.documentElement.style.setProperty("--dock-h", "0px");
    return;
  }
  observer = new ResizeObserver(() => document.documentElement.style.setProperty("--dock-h", `${el.offsetHeight}px`));
  observer.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <Transition name="dock">
    <div v-if="visible" ref="dock" class="dock" role="region" aria-label="Recitation player">
      <div class="rail" :class="{ 'is-bar': (p?.verses ?? 0) > 60 }" aria-hidden="true">
        <i v-for="(t, i) in ticks" :key="i" :class="{ 'is-done': t === 'done', 'is-now': t === 'now' }" />
      </div>
      <div class="container dock-inner">
        <div class="dock-meta" aria-live="polite">
          <span class="dock-title">{{ state.label }}<span class="muted" style="font-weight: 400"> · {{ state.reciterName }}</span></span>
          <span class="dock-sub" :class="{ error: state.status === 'error' }">{{ subline }}</span>
          <span v-if="p && p.repeats > 1" class="dock-repeat">
            Repeat {{ p.repeat }} of {{ p.repeats }}
            <span v-if="p.repeats <= 10" class="repeat-dots" aria-hidden="true"><span v-for="n in p.repeats" :key="n" class="dot" :class="{ 'is-on': n <= p.repeat }" /></span>
          </span>
        </div>
        <button type="button" class="icon-btn dock-close" aria-label="Stop and close the player" @click="player.stop()"><AppIcon name="close" /></button>
        <div class="dock-transport">
          <button type="button" class="icon-btn" aria-label="Previous verse" :disabled="!p" @click="player.previous()"><AppIcon name="prev" /></button>
          <button type="button" class="play-btn" :aria-label="state.status === 'playing' ? 'Pause' : 'Play'" :disabled="state.status === 'error' && !state.request" @click="state.status === 'error' && state.request ? player.play(state.request) : player.toggle()">
            <span v-if="busy" class="spinner" aria-hidden="true" />
            <AppIcon v-else :name="state.status === 'playing' ? 'pause' : 'play'" />
          </button>
          <button type="button" class="icon-btn" aria-label="Next verse" :disabled="!p" @click="player.next()"><AppIcon name="next" /></button>
          <button type="button" class="icon-btn" aria-label="Repeat a passage" title="Repeat a passage" @click="repeatPassage"><AppIcon name="repeat" /></button>
        </div>
        <div class="dock-options">
          <label class="mini-field">
            <span>Speed</span>
            <select aria-label="Playback speed" :value="state.rate" @change="setRate(Number(($event.target as HTMLSelectElement).value))">
              <option v-for="r in PLAYBACK_RATES" :key="r" :value="r">{{ r }}×</option>
            </select>
          </label>
          <label class="mini-field">
            <span>Each verse</span>
            <select aria-label="Times to play each verse" :value="verseRepeat" @change="setVerseRepeat(Number(($event.target as HTMLSelectElement).value))">
              <option v-for="r in verseChoices" :key="r" :value="r">{{ r }}×</option>
            </select>
          </label>
          <label class="mini-field">
            <span>All verses</span>
            <select aria-label="Times to play the selection" :value="rangeRepeat" @change="setRangeRepeat(Number(($event.target as HTMLSelectElement).value))">
              <option v-for="r in rangeChoices" :key="r" :value="r">{{ r === 0 ? "∞" : `${r}×` }}</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  </Transition>
</template>
