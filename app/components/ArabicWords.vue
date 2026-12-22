<script setup lang="ts">
import RichText from "./RichText";
import type { Verse } from "#shared/lib/quran/types";
import type { Settings } from "#shared/lib/store/settings";
import { tooltipFor, verseArabicText, wordText } from "~/utils/verseText";
import { getPlayer } from "~/composables/usePlayer";

defineProps<{ verse: Verse; settings: Settings }>();
// One of these per verse: take the player directly rather than usePlayer's extras.
const player = getPlayer();
</script>

<template>
  <RichText v-if="settings.script === 'tajweed' && verse.text_uthmani_tajweed" class="arabic" :html="verse.text_uthmani_tajweed" dir="rtl" lang="ar" />
  <p v-else-if="!verse.words?.length" class="arabic" dir="rtl" lang="ar" :data-script="settings.script">{{ verseArabicText(verse, settings.script) }}</p>
  <div v-else class="arabic words" dir="rtl" lang="ar" :data-script="settings.script">
    <template v-for="w in verse.words" :key="w.id">
      <span v-if="w.char_type_name !== 'word'" class="word word-end" :aria-label="`End of verse ${verse.verse_number}`">{{ wordText(w, settings.script) }}</span>
      <button
        v-else
        type="button"
        class="word"
        :aria-label="w.translation?.text ? `${wordText(w, settings.script)}: ${w.translation.text}. Play word` : `${wordText(w, settings.script)}. Play word`"
        @click="player.playWord(w.audio_url)"
      >
        <span>{{ wordText(w, settings.script) }}</span>
        <span v-if="settings.wordByWordInline.transliteration && w.transliteration?.text" class="word-sub">{{ w.transliteration.text }}</span>
        <span v-if="settings.wordByWordInline.translation && w.translation?.text" class="word-sub">{{ w.translation.text }}</span>
        <span v-if="tooltipFor(w, settings.wordTooltip)" class="word-tooltip" aria-hidden="true">{{ tooltipFor(w, settings.wordTooltip) }}</span>
      </button>
    </template>
  </div>
</template>
