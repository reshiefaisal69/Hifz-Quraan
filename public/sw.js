// Hifz Quraan service worker: makes the app open and read offline.
//
// - App files (/_nuxt/, fonts, icons): cache first; their names change with each build.
// - Pages: network first, falling back to the last copy, then to offline.html.
// - Quran data (/api/...): network first, falling back to a copy at most 7 days old,
//   because the Quran Foundation terms don't allow keeping API content longer.
// - Recitation audio is not handled here: the app stores it itself (app/utils/audioStore.ts).

const VERSION = "v1";
const STATIC = `hifz-static-${VERSION}`;
const PAGES = `hifz-pages-${VERSION}`;
const DATA = `hifz-data-${VERSION}`;
const KEEP = [STATIC, PAGES, DATA];
const MAX_DATA_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STAMP = "x-hifz-cached-at";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(["/offline.html", "/manifest.webmanifest", "/icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("hifz-") && !n.startsWith("hifz-audio") && !KEEP.includes(n)).map((n) => caches.delete(n)));
      await purgeOldData();
      await self.clients.claim();
    })(),
  );
});

async function purgeOldData() {
  for (const name of [DATA, PAGES]) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      const at = Number(res && res.headers.get(STAMP));
      if (!at || Date.now() - at > MAX_DATA_AGE_MS) await cache.delete(req);
    }
  }
}

async function stamped(res) {
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  return new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers });
}

async function networkFirst(request, cacheName, fallback) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(request, await stamped(res));
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    const at = Number(hit && hit.headers.get(STAMP));
    if (hit && at && Date.now() - at <= MAX_DATA_AGE_MS) return hit;
    if (hit) await cache.delete(request);
    if (fallback) {
      const page = await caches.match(fallback);
      if (page) return page;
    }
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGES, "/offline.html"));
  } else if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, DATA));
  } else if (url.pathname.startsWith("/_nuxt/") || /\.(?:woff2?|png|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
