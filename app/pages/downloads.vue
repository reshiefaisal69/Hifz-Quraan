<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import AppIcon from "~/components/AppIcon.vue";
import { audioStore } from "~/utils/audioStore";
import { usePlayer } from "~/composables/usePlayer";
import { useUi } from "~/composables/useUi";
import { useSettings } from "~/composables/useStores";
import { formatBytes, type DownloadEntry } from "#shared/lib/audio/store";
import { introFor } from "#shared/lib/audio/intro";

useHead({ title: "Downloads" });
const { player } = usePlayer();
const { settings } = useSettings();
const { openMemorise } = useUi();
const estimate = ref<{ usage: number; quota: number } | null>(null);
const index = audioStore.index;
const downloads = computed(() => index.value.downloads);
const recentBytes = computed(() => index.value.recent.reduce((n, g) => n + g.bytes, 0));

onMounted(async () => {
  estimate.value = await audioStore.estimate();
});

function play(d: DownloadEntry) {
  player.setRate(settings.value.playbackRate);
  const repeat = { verseRepeat: settings.value.verseRepeat, rangeRepeat: settings.value.rangeRepeat };
  void player.play({
    parts: [{ chapter: d.chapter, from: d.from, to: d.to }],
    label: `${d.chapterName} ${d.chapter}:${d.from}-${d.to}`,
    reciterKey: d.reciterKey,
    reciterName: d.reciterName,
    repeat,
    intro: introFor(settings.value.surahIntro, repeat),
  });
}

async function remove(d: DownloadEntry) {
  await audioStore.deleteDownload(d.id);
  estimate.value = await audioStore.estimate();
}

async function clearRecent() {
  await audioStore.clearRecent();
  estimate.value = await audioStore.estimate();
}
</script>

<template>
  <div class="reader">
    <header class="reader-header">
      <h1>Downloads</h1>
      <p class="muted small">Recitations saved on this device play with no connection.</p>
    </header>
    <ClientOnly>
      <p v-if="!audioStore.available" class="notice">This browser can't keep recitations for offline use.</p>
      <template v-else>
        <p v-if="downloads.length === 0" class="notice">
          Nothing downloaded yet. Open <button type="button" class="link-btn" @click="openMemorise({ chapter: 78 })">Memorise a passage</button>,
          choose verses and a reciter, and tap Download for offline.
        </p>
        <ul v-else style="list-style: none; padding: 0; margin: 0">
          <li v-for="d in downloads" :key="d.id" class="download-row">
            <button type="button" class="icon-btn" :aria-label="`Play ${d.chapterName} ${d.from} to ${d.to}`" @click="play(d)"><AppIcon name="play" /></button>
            <span class="card-text">
              <strong>{{ d.chapterName }} {{ d.chapter }}:{{ d.from }}{{ d.to !== d.from ? `-${d.to}` : "" }}</strong>
              <span class="muted small">{{ d.reciterName }}, {{ formatBytes(d.bytes) }}</span>
            </span>
            <button type="button" class="icon-btn" :aria-label="`Remove ${d.chapterName} ${d.from} to ${d.to}`" @click="remove(d)"><AppIcon name="trash" /></button>
          </li>
        </ul>

        <h2 style="font-size: 1rem; margin-top: 2rem">Recently played</h2>
        <p class="muted small">
          The last {{ index.recent.length || 3 }} recitations you played are kept so replaying them uses no data ({{ formatBytes(recentBytes) }}).
          You can turn this off in Settings.
        </p>
        <button type="button" class="btn outline" :disabled="index.recent.length === 0" @click="clearRecent">Clear recently played</button>

        <p v-if="estimate" class="muted small" style="margin-top: 2rem">
          Hifz Quraan is using {{ formatBytes(estimate.usage) }} on this device. Your browser allows about {{ formatBytes(estimate.quota) }}.
        </p>
      </template>
    </ClientOnly>
  </div>
</template>
