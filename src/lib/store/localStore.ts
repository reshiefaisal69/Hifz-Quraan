// A tiny localStorage-backed store for React's useSyncExternalStore.
// Nothing here is sent to a server: settings, bookmarks and reading progress
// stay on this device until accounts are added.

export interface LocalStore<T> {
  get(): T;
  set(update: T | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
  getServerSnapshot(): T;
}

export function createLocalStore<T>(key: string, defaults: T, sanitize: (raw: unknown) => T): LocalStore<T> {
  let cache: T | undefined;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (typeof window === "undefined") return defaults;
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? defaults : sanitize(JSON.parse(raw));
    } catch {
      return defaults;
    }
  };

  const notify = () => listeners.forEach((l) => l());

  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) {
      cache = read();
      notify();
    }
  };

  const get = (): T => {
    if (cache === undefined) cache = read();
    return cache;
  };

  const set = (update: T | ((prev: T) => T)): void => {
    const prev = get();
    const next = sanitize(typeof update === "function" ? (update as (p: T) => T)(prev) : update);
    cache = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked (private mode); keep the in-memory value.
    }
    notify();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    if (listeners.size === 1 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
    };
  };

  return { get, set, subscribe, getServerSnapshot: () => defaults };
}
