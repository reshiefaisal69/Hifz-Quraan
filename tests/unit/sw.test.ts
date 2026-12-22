// The service worker answers from the network without waiting to save a copy.

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

type Handler = (event: unknown) => void;

function loadWorker(fetchImpl: (r: Request) => Promise<Response>, put: () => Promise<void>) {
  const handlers: Record<string, Handler> = {};
  const store = new Map<string, Response>();
  const cache = {
    put: async (req: Request, res: Response) => {
      await put();
      store.set(req.url, res);
    },
    match: async (req: Request | string) => store.get(typeof req === "string" ? req : req.url),
    keys: async () => [],
    delete: async () => true,
    addAll: async () => undefined,
  };
  const self = {
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    location: { origin: "https://app.test" },
    clients: { claim: async () => undefined },
    skipWaiting: async () => undefined,
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self, caches: { open: async () => cache, keys: async () => [], match: async () => undefined },
    fetch: fetchImpl, Response, Headers, URL, Date, Number, String, Promise,
  });
  return { handlers, store };
}

describe("service worker", () => {
  it("gives Quran data to the page before its copy is saved", async () => {
    let releasePut!: () => void;
    const putDone = new Promise<void>((r) => (releasePut = r));
    const { handlers, store } = loadWorker(async () => new Response("{\"verses\":[]}", { status: 200 }), () => putDone);
    let response: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    handlers.fetch!({
      request: new Request("https://app.test/api/quran/verses/by_chapter/1"),
      respondWith: (p: Promise<Response>) => (response = p),
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    const res = await response!;
    expect(await res.text()).toBe("{\"verses\":[]}");
    expect(store.size).toBe(0); // not saved yet, and the page didn't wait
    releasePut();
    await Promise.all(waits);
    expect(store.size).toBe(1);
  });

  it("falls back to the saved copy when offline", async () => {
    let online = true;
    const { handlers } = loadWorker(async () => {
      if (!online) throw new TypeError("offline");
      return new Response("saved", { status: 200 });
    }, async () => undefined);
    const run = async () => {
      let response: Promise<Response> | undefined;
      const waits: Promise<unknown>[] = [];
      handlers.fetch!({
        request: new Request("https://app.test/api/quran/chapters"),
        respondWith: (p: Promise<Response>) => (response = p),
        waitUntil: (p: Promise<unknown>) => waits.push(p),
      });
      const res = await response!;
      await Promise.all(waits);
      return res.text();
    };
    expect(await run()).toBe("saved");
    online = false;
    expect(await run()).toBe("saved");
  });
});
