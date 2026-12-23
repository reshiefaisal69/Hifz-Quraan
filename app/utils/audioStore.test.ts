// Shared downloads: one fetch per file, bytes available as they arrive,
// cancelled when nobody needs them.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CorsBlockedError, audioStore } from "./audioStore";

const cache = new Map<string, Response>();
let seq = 0;

/** A response whose body the test feeds by hand. */
function controlledResponse(size: number) {
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (ctrl = c) });
  const res = new Response(body, { headers: { "content-type": "audio/mpeg", "content-length": String(size) } });
  return { res, push: (n: number) => ctrl.enqueue(new Uint8Array(n)), end: () => ctrl.close() };
}

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  cache.clear();
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (u: string) => cache.get(u)?.clone(),
      put: async (u: string, r: Response) => void cache.set(u, r),
      delete: async (u: string) => cache.delete(u),
    }),
  });
});

const url = () => `https://audio${++seq}.test/1.mp3`;

describe("Shared downloads", () => {
  it("fetches a file once for everyone who wants it, and saves it", async () => {
    const u = url();
    const body = controlledResponse(6);
    const fetchMock = vi.fn(async () => body.res);
    vi.stubGlobal("fetch", fetchMock);
    const first = audioStore.fetchToCache(u);
    const d = audioStore.download(u);
    const release = d.hold();
    const second = audioStore.fetchToCache(u);
    await flush();
    body.push(4);
    await flush();
    expect(d.loaded).toBe(4); // playable before it is complete
    expect(d.complete).toBe(false);
    body.push(2);
    body.end();
    await expect(first).resolves.toBe(6);
    await expect(second).resolves.toBe(6);
    release();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cache.has(u)).toBe(true);
    expect(d.type).toBe("audio/mpeg");
  });

  it("reports progress while it downloads", async () => {
    const u = url();
    const body = controlledResponse(10);
    vi.stubGlobal("fetch", vi.fn(async () => body.res));
    const seen: number[] = [];
    const job = audioStore.fetchToCache(u, { onProgress: (loaded) => seen.push(loaded) });
    await flush();
    body.push(3);
    await flush();
    body.push(7);
    body.end();
    await job;
    expect(seen).toEqual([3, 10]);
  });

  it("is cancelled when nobody holds it any more, and starts afresh next time", async () => {
    const u = url();
    const body = controlledResponse(10);
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return body.res;
    }));
    const d = audioStore.download(u);
    const release = d.hold();
    await flush();
    body.push(3);
    await flush();
    release();
    await expect(d.saved).rejects.toThrow();
    expect(signal?.aborted).toBe(true);
    expect(cache.has(u)).toBe(false);
    expect(audioStore.download(u)).not.toBe(d);
  });

  it("stops waiting when the caller's signal aborts, without cancelling a download someone else holds", async () => {
    const u = url();
    const body = controlledResponse(4);
    vi.stubGlobal("fetch", vi.fn(async () => body.res));
    const d = audioStore.download(u);
    const release = d.hold();
    const ctrl = new AbortController();
    const waiting = audioStore.fetchToCache(u, { signal: ctrl.signal });
    ctrl.abort();
    await expect(waiting).rejects.toThrow(/Abort/);
    body.push(4);
    body.end();
    await expect(d.saved).resolves.toBe(4);
    release();
  });

  it("uses a file already in the cache without fetching", async () => {
    const u = url();
    cache.set(u, new Response(new Uint8Array(5), { headers: { "content-length": "5" } }));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(audioStore.fetchToCache(u)).resolves.toBe(5);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("remembers a host that blocks saving", async () => {
    const u = url();
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    await expect(audioStore.fetchToCache(u)).rejects.toBeInstanceOf(CorsBlockedError);
    expect(audioStore.isBlocked(u)).toBe(true);
    await expect(audioStore.download(u).ready).rejects.toBeInstanceOf(CorsBlockedError);
  });
});
