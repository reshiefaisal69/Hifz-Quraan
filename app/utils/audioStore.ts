// Browser side of the recitation cache (see shared/lib/audio/store.ts for the
// rules). Audio is fetched straight from the reciter's host with CORS and
// stored in Cache Storage; nothing passes through this app's server.

import { shallowRef } from "vue";
import {
  EMPTY_INDEX, addDownload, addRecent, clearRecent, isStored, orphaned, removeDownload, sanitizeIndex,
  type AudioIndex, type DownloadEntry,
} from "#shared/lib/audio/store";

const CACHE_NAME = "hifz-audio-v1";
const INDEX_KEY = "hifz-quraan:audio:v1";

export interface FetchOptions {
  signal?: AbortSignal;
  onProgress?: (loaded: number, total: number | null) => void;
}

export class CorsBlockedError extends Error {
  constructor() {
    super("This recitation's host doesn't allow saving its audio in the browser.");
    this.name = "CorsBlockedError";
  }
}

export const hasCaches = () => typeof caches !== "undefined" && typeof window !== "undefined";

function readIndex(): AudioIndex {
  if (typeof window === "undefined") return EMPTY_INDEX;
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    return raw ? sanitizeIndex(JSON.parse(raw)) : EMPTY_INDEX;
  } catch {
    return EMPTY_INDEX;
  }
}

class AudioStore {
  /** What is stored, for the UI. */
  readonly index = shallowRef<AudioIndex>(EMPTY_INDEX);
  private objectUrls = new Map<string, string>();
  private blockedHosts = new Set<string>();
  private downloads = new Map<string, SharedDownload>();
  private started = false;

  start(): void {
    if (this.started || typeof window === "undefined") return;
    this.started = true;
    this.index.value = readIndex();
    window.addEventListener("storage", (e) => {
      if (e.key === INDEX_KEY) this.index.value = readIndex();
    });
  }

  get available(): boolean {
    return hasCaches();
  }

  private async commit(next: AudioIndex): Promise<void> {
    const removed = orphaned(this.index.value, next);
    this.index.value = next;
    try {
      window.localStorage.setItem(INDEX_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the in-memory index still works for this visit.
    }
    if (removed.length && hasCaches()) {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(removed.map((u) => cache.delete(u)));
      for (const u of removed) this.revoke(u);
    }
  }

  private revoke(url: string): void {
    const obj = this.objectUrls.get(url);
    if (obj) URL.revokeObjectURL(obj);
    this.objectUrls.delete(url);
  }

  isBlocked(url: string): boolean {
    try {
      return this.blockedHosts.has(new URL(url).host);
    } catch {
      return true;
    }
  }

  has(url: string): boolean {
    return isStored(this.index.value, url);
  }

  /** A URL the audio element can play: a local blob when stored, else the original. */
  async playable(url: string): Promise<string> {
    const known = this.objectUrls.get(url);
    if (known) return known;
    if (!hasCaches() || !this.has(url)) return url;
    try {
      const cache = await caches.open(CACHE_NAME);
      const res = await cache.match(url);
      if (!res) return url;
      const obj = URL.createObjectURL(await res.blob());
      this.objectUrls.set(url, obj);
      // Keep memory in check: drop the oldest blobs beyond 40.
      while (this.objectUrls.size > 40) {
        const oldest = this.objectUrls.keys().next().value as string;
        this.revoke(oldest);
      }
      return obj;
    } catch {
      return url;
    }
  }

  /**
   * The one download of a file into the cache, started if needed. Playing,
   * preloading and downloading all join the same download, so a file is never
   * fetched twice at once. Whoever needs it calls `hold()`; when nobody holds an
   * unfinished download any more, it is cancelled.
   */
  download(url: string): SharedDownload {
    const known = this.downloads.get(url);
    if (known) return known;
    const d = new SharedDownload(url, (u) => this.isBlocked(u), (u) => this.blockedHosts.add(new URL(u).host));
    this.downloads.set(url, d);
    const forget = () => {
      if (this.downloads.get(url) === d) this.downloads.delete(url);
    };
    d.saved.then(forget, forget);
    return d;
  }

  /** Downloads a file into the cache if it isn't there yet. Returns its size in bytes. */
  async fetchToCache(url: string, { signal, onProgress }: FetchOptions = {}): Promise<number> {
    if (!hasCaches()) throw new Error("This browser can't store audio for offline use.");
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (!this.downloads.has(url)) {
      const cache = await caches.open(CACHE_NAME);
      const existing = await cache.match(url);
      if (existing) {
        const size = Number(existing.headers.get("content-length")) || (await existing.clone().blob()).size;
        onProgress?.(size, size);
        return size;
      }
    }
    const d = this.download(url);
    const release = d.hold();
    let reported = -1;
    const unsubscribe = onProgress
      ? d.subscribe(() => {
          if (d.loaded === reported) return;
          reported = d.loaded;
          onProgress(d.loaded, d.total);
        })
      : () => undefined;
    const onAbort = () => release();
    signal?.addEventListener("abort", onAbort);
    try {
      return await (signal ? raceAbort(d.saved, signal) : d.saved);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      unsubscribe();
      release();
    }
  }

  /** Reads a stored file's bytes (for saving as MP3). */
  async bytes(url: string): Promise<Uint8Array> {
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(url);
    if (!res) throw new Error("A file is missing from this download.");
    return new Uint8Array(await res.arrayBuffer());
  }

  async rememberRecent(groupKey: string, url: string, bytes: number): Promise<void> {
    await this.commit(addRecent(this.index.value, groupKey, url, bytes, Date.now()));
  }

  async saveDownload(entry: DownloadEntry): Promise<void> {
    await this.commit(addDownload(this.index.value, entry));
    // Ask the browser not to clear downloads when space runs low.
    try {
      await navigator.storage?.persist?.();
    } catch {
      // Not supported: downloads are still kept unless the browser needs the space.
    }
  }

  async deleteDownload(id: string): Promise<void> {
    await this.commit(removeDownload(this.index.value, id));
  }

  async clearRecent(): Promise<void> {
    await this.commit(clearRecent(this.index.value));
  }

  async estimate(): Promise<{ usage: number; quota: number } | null> {
    try {
      const e = await navigator.storage?.estimate?.();
      return e && typeof e.usage === "number" && typeof e.quota === "number" ? { usage: e.usage, quota: e.quota } : null;
    } catch {
      return null;
    }
  }
}

/**
 * One file being fetched and saved. Its bytes are kept as they arrive, so the
 * player can play them before the file is complete (see streamSource.ts), and
 * once complete they are saved to the cache.
 */
export class SharedDownload {
  readonly chunks: Uint8Array[] = [];
  loaded = 0;
  total: number | null = null;
  type = "audio/mpeg";
  /** All bytes have arrived (saving may still be going on). */
  complete = false;
  failure: unknown = null;
  /** Resolves when the bytes start to arrive; rejects if the file can't be fetched. */
  readonly ready: Promise<void>;
  /** Resolves with the size once the file is in the cache. */
  readonly saved: Promise<number>;
  private listeners = new Set<() => void>();
  private holders = 0;
  private readonly abort = new AbortController();

  constructor(
    readonly url: string,
    isBlocked: (url: string) => boolean,
    markBlocked: (url: string) => void,
  ) {
    let markReady!: () => void;
    let failReady!: (e: unknown) => void;
    this.ready = new Promise<void>((resolve, reject) => {
      markReady = resolve;
      failReady = reject;
    });
    this.saved = this.run(isBlocked, markBlocked, markReady).catch((e: unknown) => {
      this.failure = e;
      failReady(e);
      this.notify();
      throw e;
    });
    // Nobody may be waiting on these; a failure is reported through `failure`.
    this.ready.catch(() => undefined);
    this.saved.catch(() => undefined);
  }

  /** Keeps the download going until the returned function is called. */
  hold(): () => void {
    this.holders++;
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.holders--;
      if (this.holders <= 0 && !this.complete && !this.failure) this.abort.abort();
    };
  }

  /** Calls `fn` whenever bytes arrive, the download completes or it fails. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of [...this.listeners]) fn();
  }

  private async run(isBlocked: (url: string) => boolean, markBlocked: (url: string) => void, markReady: () => void): Promise<number> {
    if (!hasCaches()) throw new Error("This browser can't store audio for offline use.");
    const signal = this.abort.signal;
    const cache = await caches.open(CACHE_NAME);
    let res = await cache.match(this.url);
    const fromCache = Boolean(res);
    if (!res) {
      if (isBlocked(this.url)) throw new CorsBlockedError();
      try {
        res = await fetch(this.url, { mode: "cors", credentials: "omit", signal });
      } catch (e) {
        if (signal.aborted) throw e;
        // A network error on a cross-origin request is usually missing CORS headers.
        if (typeof navigator !== "undefined" && navigator.onLine !== false) markBlocked(this.url);
        throw new CorsBlockedError();
      }
      if (!res.ok) throw new Error(`The audio file couldn't be downloaded (${res.status}).`);
    }
    this.total = Number(res.headers.get("content-length")) || null;
    this.type = (res.headers.get("content-type") || "audio/mpeg").split(";")[0]!.trim() || "audio/mpeg";
    markReady();
    if (res.body) {
      const reader = res.body.getReader();
      const onAbort = () => void reader.cancel().catch(() => undefined);
      signal.addEventListener("abort", onAbort);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (signal.aborted) throw new DOMException("Aborted", "AbortError");
          if (done) break;
          this.chunks.push(value);
          this.loaded += value.length;
          this.notify();
        }
      } finally {
        signal.removeEventListener("abort", onAbort);
      }
    } else {
      const bytes = new Uint8Array(await res.arrayBuffer());
      this.chunks.push(bytes);
      this.loaded = bytes.length;
    }
    const blob = new Blob(this.chunks as BlobPart[], { type: this.type });
    this.complete = true;
    this.notify();
    if (!fromCache) {
      await cache.put(this.url, new Response(blob, { headers: { "content-type": blob.type || "audio/mpeg", "content-length": String(blob.size) } }));
    }
    return blob.size;
  }
}

/** Rejects as soon as the signal aborts, without waiting for the promise. */
function raceAbort<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export const audioStore = new AudioStore();
