// Settings and reading state (bookmarks, last verse read), kept in this
// browser's localStorage. On the server every visitor gets the defaults; the
// saved values are applied once the page starts in the browser.

import { computed, shallowRef, type ComputedRef } from "vue";
import { DEFAULT_SETTINGS, settingsStore, type Settings } from "#shared/lib/store/settings";
import { EMPTY_READING_STATE, readingStore, type ReadingState } from "#shared/lib/store/bookmarks";
import type { LocalStore } from "#shared/lib/store/localStore";

function bind<T>(store: LocalStore<T>, initial: T) {
  const value = shallowRef<T>(initial);
  let started = false;
  const start = () => {
    if (started || typeof window === "undefined") return;
    started = true;
    value.value = store.get();
    store.subscribe(() => {
      value.value = store.get();
    });
  };
  const update = (patch: Partial<T> | ((prev: T) => T)) => {
    if (typeof window === "undefined") return;
    store.set((prev) => (typeof patch === "function" ? (patch as (p: T) => T)(prev) : { ...prev, ...patch }));
  };
  return { value, start, update };
}

const settings = bind<Settings>(settingsStore, DEFAULT_SETTINGS);
const reading = bind<ReadingState>(readingStore, EMPTY_READING_STATE);

export function startStores(): void {
  settings.start();
  reading.start();
}

const settingsView = computed(() => settings.value.value);
const readingView = computed(() => reading.value.value);

export function useSettings(): { settings: ComputedRef<Settings>; update: (patch: Partial<Settings> | ((prev: Settings) => Settings)) => void; reset: () => void } {
  return {
    settings: settingsView,
    update: settings.update,
    reset: () => settings.update(() => DEFAULT_SETTINGS),
  };
}

export function useReading(): { reading: ComputedRef<ReadingState>; update: (fn: (prev: ReadingState) => ReadingState) => void } {
  return { reading: readingView, update: reading.update };
}
