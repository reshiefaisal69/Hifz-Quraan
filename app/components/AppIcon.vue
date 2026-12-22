<script setup lang="ts">
// Line icons drawn for this app (24px grid, stroke follows the text colour).
defineProps<{ name: IconName; filled?: boolean }>();
</script>

<script lang="ts">
export type IconName =
  | "play" | "pause" | "next" | "prev" | "close" | "bookmark" | "copy" | "book" | "link" | "search"
  | "settings" | "more" | "play-from" | "repeat" | "download" | "check" | "trash" | "info" | "chevron" | "mic" | "eye";
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <polygon v-if="name === 'play'" points="7 4.5 19.5 12 7 19.5 7 4.5" />
    <template v-else-if="name === 'pause'"><rect x="6.5" y="4.5" width="3.5" height="15" rx="1" /><rect x="14" y="4.5" width="3.5" height="15" rx="1" /></template>
    <template v-else-if="name === 'next'"><polygon points="5 5 14.5 12 5 19 5 5" /><line x1="18.5" y1="5.5" x2="18.5" y2="18.5" /></template>
    <template v-else-if="name === 'prev'"><polygon points="19 19 9.5 12 19 5 19 19" /><line x1="5.5" y1="18.5" x2="5.5" y2="5.5" /></template>
    <template v-else-if="name === 'close'"><line x1="6.5" y1="6.5" x2="17.5" y2="17.5" /><line x1="17.5" y1="6.5" x2="6.5" y2="17.5" /></template>
    <path v-else-if="name === 'bookmark'" :fill="filled ? 'currentColor' : 'none'" d="M18.5 20.5 12 16l-6.5 4.5V5.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2z" />
    <template v-else-if="name === 'copy'"><rect x="9" y="9" width="11.5" height="11.5" rx="2" /><path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5" /></template>
    <template v-else-if="name === 'book'"><path d="M3 5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H3z" /><path d="M21 5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H21z" /></template>
    <template v-else-if="name === 'link'"><path d="M10 13.5a4.5 4.5 0 0 0 6.8.5l2.7-2.7a4.5 4.5 0 0 0-6.4-6.4l-1.5 1.5" /><path d="M14 10.5a4.5 4.5 0 0 0-6.8-.5l-2.7 2.7a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5" /></template>
    <template v-else-if="name === 'search'"><circle cx="11" cy="11" r="6.5" /><line x1="20.5" y1="20.5" x2="15.8" y2="15.8" /></template>
    <template v-else-if="name === 'settings'"><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="17" x2="20" y2="17" /><circle cx="9" cy="7" r="2.2" fill="var(--surface, #fff)" /><circle cx="15" cy="17" r="2.2" fill="var(--surface, #fff)" /></template>
    <template v-else-if="name === 'more'"><circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none" /></template>
    <template v-else-if="name === 'play-from'"><polygon points="4 5 11.5 9.5 4 14 4 5" /><line x1="14.5" y1="6.5" x2="20.5" y2="6.5" /><line x1="14.5" y1="12" x2="20.5" y2="12" /><line x1="4" y1="18.5" x2="20.5" y2="18.5" /></template>
    <template v-else-if="name === 'repeat'"><polyline points="16.5 2.5 20 6 16.5 9.5" /><path d="M4 11.5V10a4 4 0 0 1 4-4h12" /><polyline points="7.5 21.5 4 18 7.5 14.5" /><path d="M20 12.5V14a4 4 0 0 1-4 4H4" /></template>
    <template v-else-if="name === 'download'"><path d="M12 4v11" /><polyline points="7.5 10.5 12 15 16.5 10.5" /><path d="M4.5 19.5h15" /></template>
    <polyline v-else-if="name === 'check'" points="5 12.5 10 17.5 19 7" />
    <template v-else-if="name === 'trash'"><path d="M4.5 7h15" /><path d="M9.5 7V4.5h5V7" /><path d="M6.5 7l1 13h9l1-13" /></template>
    <template v-else-if="name === 'info'"><circle cx="12" cy="12" r="8.5" /><line x1="12" y1="11" x2="12" y2="16" /><circle cx="12" cy="8" r=".6" fill="currentColor" /></template>
    <polyline v-else-if="name === 'chevron'" points="9 6 15 12 9 18" />
    <template v-else-if="name === 'mic'"><rect x="9" y="3" width="6" height="11.5" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0" /><line x1="12" y1="17.5" x2="12" y2="21" /></template>
    <template v-else-if="name === 'eye'"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></template>
  </svg>
</template>
