<script setup lang="ts">
import { computed, nextTick, ref, useId } from "vue";
import AppIcon from "./AppIcon.vue";
import { fallbackReciter, reciterLabel, type Reciter, type ReciterSource } from "#shared/lib/audio/reciters";
import { useReciterList } from "~/utils/audioSources";

const model = defineModel<string>({ required: true });
const reciters = useReciterList();
const open = ref(false);
const filter = ref("");
const filterEl = ref<HTMLInputElement | null>(null);
const listId = useId();

const current = computed(() => reciters.value?.find((r) => r.key === model.value) ?? fallbackReciter(model.value));

const GROUPS: { source: ReciterSource; title: string }[] = [
  { source: "qc", title: "Quran.com: whole surah files, verses play with no gap" },
  { source: "qa", title: "Quran.com: verse by verse files" },
  { source: "in", title: "Islamic Network: verse by verse, can be saved as MP3" },
];

const groups = computed(() => {
  const f = filter.value.trim().toLowerCase();
  const list = (reciters.value ?? []).filter((r) => !f || `${r.name} ${r.style ?? ""}`.toLowerCase().includes(f));
  return GROUPS.map((g) => ({ ...g, items: list.filter((r) => r.source === g.source) })).filter((g) => g.items.length);
});

async function toggle() {
  open.value = !open.value;
  if (open.value) {
    filter.value = "";
    await nextTick();
    filterEl.value?.focus();
  }
}

function choose(r: Reciter) {
  model.value = r.key;
  open.value = false;
}
</script>

<template>
  <div class="field">
    <span>Reciter</span>
    <button type="button" class="picker-current" :aria-expanded="open" :aria-controls="listId" @click="toggle">
      <span>{{ reciterLabel(current) }}</span>
      <AppIcon name="chevron" :style="{ width: '16px', height: '16px', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }" />
    </button>
    <div v-if="open" :id="listId">
      <input ref="filterEl" v-model="filter" class="input" type="search" placeholder="Find a reciter" aria-label="Find a reciter" style="width: 100%; margin-top: .4rem">
      <p v-if="!reciters" class="muted small">Loading reciters…</p>
      <ul v-else class="picker-list" role="listbox" aria-label="Reciters">
        <template v-for="g in groups" :key="g.source">
          <li class="picker-group" role="presentation">{{ g.title }}</li>
          <li v-for="r in g.items" :key="r.key" role="presentation">
            <button type="button" role="option" class="picker-item" :aria-selected="r.key === model" @click="choose(r)">
              <span>{{ reciterLabel(r) }}</span>
              <AppIcon v-if="r.key === model" name="check" style="width: 16px; height: 16px; color: var(--accent)" />
            </button>
          </li>
        </template>
        <li v-if="groups.length === 0" class="muted small" style="padding: .5rem">No reciter matches “{{ filter }}”.</li>
      </ul>
    </div>
  </div>
</template>
