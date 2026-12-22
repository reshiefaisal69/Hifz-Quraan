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

const hasCaches = () => typeof caches !== "undefined" && typeof window !== "undefined";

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
  private inFlight = new Map<string, Promise<number>>();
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

  /** Downloads a file into the cache if it isn't there yet. Returns its size in bytes. */
  fetchToCache(url: string, opts: FetchOptions = {}): Promise<number> {
    const pending = this.inFlight.get(url);
    if (pending && !opts.onProgress) return pending;
    const job = this.doFetch(url, opts).finally(() => this.inFlight.delete(url));
    this.inFlight.set(url, job);
    return job;
  }

  private async doFetch(url: string, { signal, onProgress }: FetchOptions): Promise<number> {
    if (!hasCaches()) throw new Error("This browser can't store audio for offline use.");
    const cache = await caches.open(CACHE_NAME);
    const existing = await cache.match(url);
    if (existing) {
      const size = Number(existing.headers.get("content-length")) || (await existing.clone().blob()).size;
      onProgress?.(size, size);
      return size;
    }
    if (this.isBlocked(url)) throw new CorsBlockedError();
    let res: Response;
    try {
      res = await fetch(url, { mode: "cors", credentials: "omit", signal });
    } catch (e) {
      if (signal?.aborted) throw e;
      // A network error on a cross-origin request is usually missing CORS headers.
      if (typeof navigator !== "undefined" && navigator.onLine !== false) this.blockedHosts.add(new URL(url).host);
      throw new CorsBlockedError();
    }
    if (!res.ok) throw new Error(`The audio file couldn't be downloaded (${res.status}).`);
    const total = Number(res.headers.get("content-length")) || null;
    let blob: Blob;
    if (res.body && onProgress) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        onProgress(loaded, total);
      }
      blob = new Blob(chunks as BlobPart[], { type: res.headers.get("content-type") || "audio/mpeg" });
    } else {
      blob = await res.blob();
    }
    await cache.put(url, new Response(blob, { headers: { "content-type": blob.type || "audio/mpeg", "content-length": String(blob.size) } }));
    return blob.size;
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

export const audioStore = new AudioStore();
