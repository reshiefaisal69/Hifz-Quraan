"use client";

import { useSyncExternalStore } from "react";
import type { LocalStore } from "./localStore";
import { settingsStore, type Settings } from "./settings";
import { readingStore, type ReadingState } from "./bookmarks";

export function useLocalStore<T>(store: LocalStore<T>): [T, LocalStore<T>["set"]] {
  const value = useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
  return [value, store.set];
}

export function useSettings(): [Settings, LocalStore<Settings>["set"]] {
  return useLocalStore(settingsStore);
}

export function useReadingState(): [ReadingState, LocalStore<ReadingState>["set"]] {
  return useLocalStore(readingStore);
}
