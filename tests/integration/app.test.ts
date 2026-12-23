// Starts the built app (`node .output/server/index.mjs`) against a local fake of the Quran API
// and checks real HTTP responses: server-rendered pages, the API proxy and
// its allowlist, redirects, 404s and upstream failures.
// Run with `npm run test:integration` (it builds first).

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import http from "node:http";
import type { AddressInfo } from "node:net";

const chapters = [
  { id: 1, revelation_place: "makkah", revelation_order: 5, bismillah_pre: false, name_simple: "Al-Fatihah", name_complex: "Al-Fātiĥah", name_arabic: "الفاتحة", verses_count: 7, pages: [1, 1], translated_name: { name: "The Opener", language_name: "english" } },
  { id: 2, revelation_place: "madinah", revelation_order: 87, bismillah_pre: true, name_simple: "Al-Baqarah", name_complex: "Al-Baqarah", name_arabic: "البقرة", verses_count: 286, pages: [2, 49], translated_name: { name: "The Cow", language_name: "english" } },
];

const upstreamHits: string[] = [];
let upstream: http.Server;
let app: ChildProcess;
let base = "";

function startUpstream(): Promise<number> {
  upstream = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    upstreamHits.push(`${url.pathname}${url.search}`);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    // A stand-in for the speech server (speech-server/).
    if (url.pathname === "/healthz") return send(200, { ok: true, model: "fake" });
    if (url.pathname === "/v1/transcribe") {
      if (req.headers.authorization !== "Bearer integration-speech-token") return send(401, { detail: "unauthorized" });
      let bytes = 0;
      req.on("data", (c: Buffer) => (bytes += c.length));
      req.on("end", () => send(200, { text: "قل هو الله احد", ms: 5, bytes }));
      return;
    }
    const p = url.pathname.replace(/^\/api\/v4\//, "");
    if (p === "chapters") return send(200, { chapters });
    if (p === "juzs") return send(200, { juzs: [{ id: 1, juz_number: 1, verse_mapping: { "1": "1-7" }, first_verse_id: 1, last_verse_id: 7, verses_count: 7 }] });
    if (p === "chapters/1/info") return send(200, { chapter_info: { id: 1, chapter_id: 1, language_name: "english", short_text: "", source: "Test source", text: "<p>The Opener of the Book.</p><script>alert(1)</script>" } });
    if (p === "verses/by_chapter/1") return send(200, { verses: [{ id: 1, verse_number: 1, verse_key: "1:1", juz_number: 1, hizb_number: 1, rub_el_hizb_number: 1, page_number: 1, text_uthmani: "بِسْمِ", words: [], translations: [{ resource_id: 131, text: "In the Name of Allah" }] }], pagination: { per_page: 50, current_page: 1, next_page: null, total_pages: 1, total_records: 1 } });
    if (p === "verses/by_chapter/3") return send(500, { message: "boom" });
    if (p === "quran/recitations/7") return send(200, { audio_files: [{ verse_key: "1:1", url: "Alafasy/mp3/001001.mp3" }, { verse_key: "1:2", url: "javascript:alert(1)" }] });
    if (p === "resources/recitations") return send(200, { recitations: [{ id: 7, reciter_name: "Mishari Rashid al-Afasy", style: "Murattal" }] });
    if (p === "resources/chapter_reciters") return send(200, { reciters: [{ id: 3, name: "Abdur-Rahman as-Sudais", style: { name: "Murattal" }, qirat: { name: "Hafs" } }] });
    if (p === "chapter_recitations/3/1") return send(200, { audio_file: { audio_url: "https://download.quranicaudio.com/q/001.mp3", file_size: 100, timestamps: [{ verse_key: "1:1", timestamp_from: 0, timestamp_to: 4000 }] } });
    return send(404, { message: "not found" });
  });
  return new Promise((resolve) => upstream.listen(0, "127.0.0.1", () => resolve((upstream.address() as AddressInfo).port)));
}

async function waitForApp(url: string, child: ChildProcess) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`the app exited with ${child.exitCode}`);
    try {
      const r = await fetch(`${url}/about`);
      if (r.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("the app did not come up in 60s");
}

beforeAll(async () => {
  const upstreamPort = await startUpstream();
  const appPort = 4000 + Math.floor(Math.random() * 2000);
  base = `http://127.0.0.1:${appPort}`;
  app = spawn(process.execPath, [".output/server/index.mjs"], {
    env: { ...process.env, PORT: String(appPort), HOST: "127.0.0.1", QURAN_API_BASE: `http://127.0.0.1:${upstreamPort}/api/v4`, QF_CLIENT_ID: "", QF_CLIENT_SECRET: "",
      SPEECH_SERVER_URL: `http://127.0.0.1:${upstreamPort}`, SPEECH_SERVER_TOKEN: "integration-speech-token" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForApp(base, app);
});

afterAll(async () => {
  app?.kill("SIGTERM");
  await new Promise<void>((r) => upstream?.close(() => r()));
});

describe("pages", () => {
  it("renders the surah list on the server", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Al-Fatihah");
    expect(html).toContain("البقرة");
    expect(html).toContain("Hifz Quraan");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(html).toContain('rel="manifest"');
  });

  it("serves the offline files", async () => {
    const sw = await fetch(`${base}/sw.js`);
    expect(sw.status).toBe(200);
    expect(sw.headers.get("cache-control")).toBe("no-cache");
    expect(await sw.text()).toContain("MAX_DATA_AGE_MS");
    expect((await fetch(`${base}/manifest.webmanifest`)).status).toBe(200);
    expect((await fetch(`${base}/offline.html`)).status).toBe(200);
  });

  it("renders a surah page header and bismillah rule", async () => {
    const one = await (await fetch(`${base}/surah/1`)).text();
    expect(one).toContain("<title>Surah Al-Fatihah (The Opener) · Hifz Quraan</title>");
    expect(one).not.toContain('aria-label="Bismillah"');
    const two = await (await fetch(`${base}/surah/2`)).text();
    expect(two).toContain('aria-label="Bismillah"');
  });

  it("renders a search link in the loading state the browser starts with", async () => {
    expect(await (await fetch(`${base}/search?q=mercy`)).text()).toContain("Searching…");
    expect(await (await fetch(`${base}/search`)).text()).not.toContain("Searching…");
  });

  it("renders surah info without scripts from the API", async () => {
    const html = await (await fetch(`${base}/surah/1/info`)).text();
    expect(html).toContain("The Opener of the Book.");
    // The page shows no script from the API. (The raw text is in Nuxt's data
    // payload as an escaped JSON string, which browsers never run.)
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("\\u003Cscript>alert(1)");
  });

  it("renders the recite-from-memory page and allows the microphone on this site only", async () => {
    const res = await fetch(`${base}/recite/1?from=1&to=7`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Recite from memory");
    expect(html).toContain("Al-Fatihah");
    expect(res.headers.get("permissions-policy")).toContain("microphone=(self)");
    // Cross-origin isolation, so the speech model can use several cores.
    expect(res.headers.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(res.headers.get("cross-origin-embedder-policy")).toBe("credentialless");
    expect((await fetch(`${base}/recite/115`)).status).toBe(404);
  });

  it("passes a finished phrase to the speech server with its token", async () => {
    const status = await (await fetch(`${base}/api/recite/status`)).json();
    expect(status).toEqual({ configured: true, available: true });
    const res = await fetch(`${base}/api/recite/transcribe`, { method: "POST", body: new Uint8Array(32000), headers: { "Content-Type": "application/octet-stream" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "قل هو الله احد", ms: 5 });
    expect(res.headers.get("cache-control")).toBe("no-store");
    const tooLong = await fetch(`${base}/api/recite/transcribe`, { method: "POST", body: new Uint8Array(16000 * 2 * 31), headers: { "Content-Type": "application/octet-stream" } });
    expect(tooLong.status).toBe(413);
  });

  it("returns 404 for things that don't exist", async () => {
    expect((await fetch(`${base}/surah/115`)).status).toBe(404);
    expect((await fetch(`${base}/surah/abc`)).status).toBe(404);
    expect((await fetch(`${base}/juz/31`)).status).toBe(404);
    expect((await fetch(`${base}/page/605`)).status).toBe(404);
    expect((await fetch(`${base}/tafsir/1:8`)).status).toBe(404);
  });

  it("redirects short links", async () => {
    const verse = await fetch(`${base}/2:255`, { redirect: "manual" });
    expect([307, 308]).toContain(verse.status);
    expect(verse.headers.get("location")).toContain("/surah/2?verse=255");
    const surah = await fetch(`${base}/36`, { redirect: "manual" });
    expect(surah.headers.get("location")).toContain("/surah/36");
  });
});

describe("API proxy", () => {
  it("forwards allowed requests with only allowed parameters", async () => {
    const res = await fetch(`${base}/api/quran/verses/by_chapter/1?translations=131&words=true&secret=x`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { verses: { verse_key: string }[] };
    expect(body.verses[0]!.verse_key).toBe("1:1");
    const hit = upstreamHits.find((h) => h.startsWith("/api/v4/verses/by_chapter/1"))!;
    expect(hit).toContain("translations=131");
    expect(hit).not.toContain("secret");
    expect(res.headers.get("cache-control")).toContain("s-maxage=86400");
  });

  it("refuses paths outside the allowlist", async () => {
    const before = upstreamHits.length;
    expect((await fetch(`${base}/api/quran/users/me`)).status).toBe(404);
    expect((await fetch(`${base}/api/quran/chapters/1/../../users`)).status).toBe(404);
    expect((await fetch(`${base}/api/quran/search`)).status).toBe(404);
    expect(upstreamHits.length).toBe(before);
  });

  it("makes audio URLs absolute and drops bad ones", async () => {
    const body = (await (await fetch(`${base}/api/quran/quran/recitations/7?chapter_number=1`)).json()) as { audio_files: { url: string }[] };
    expect(body.audio_files).toEqual([{ verse_key: "1:1", url: "https://verses.quran.com/Alafasy/mp3/001001.mp3" }]);
  });

  it("allows chapter recitations with verse timings", async () => {
    const res = await fetch(`${base}/api/quran/chapter_recitations/3/1?segments=true&evil=1`);
    expect(res.status).toBe(200);
    expect(upstreamHits).toContain("/api/v4/chapter_recitations/3/1?segments=true");
  });

  it("lists reciters from every source", async () => {
    const body = (await (await fetch(`${base}/api/reciters`)).json()) as { reciters: { key: string }[]; unavailable: string[] };
    const keys = body.reciters.map((r) => r.key);
    expect(keys[0]).toBe("qc:3");
    expect(keys).toContain("qa:7");
    expect(keys).toContain("in:ar.alafasy");
    expect(body.unavailable).toEqual([]);
  });

  it("hides upstream errors behind a 502", async () => {
    const res = await fetch(`${base}/api/quran/verses/by_chapter/3`);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "The Quran service is not responding. Please try again." });
    expect((await fetch(`${base}/api/quran/chapters/99/info`)).status).toBe(404);
  });
});
