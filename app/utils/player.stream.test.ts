// The player with "keep recent" on: files play while they save, and the next
// verse files are fetched ahead.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SurahTrack } from "#shared/lib/audio/tracks";
import { islamicNetworkTrack } from "#shared/lib/audio/tracks";

const tracks = new Map<string, SurahTrack>();
vi.mock("./audioSources", () => ({
  loadTrack: vi.fn(async (key: string, chapter: number) => {
    const t = tracks.get(`${key}|${chapter}`);
    if (!t) throw new Error("This reciter has no audio for this surah.");
    return t;
  }),
}));

/** A download the test finishes by hand. */
class FakeDownload {
  chunks: Uint8Array[] = [];
  loaded = 0;
  total: number | null = null;
  type = "audio/mpeg";
  complete = false;
  failure: unknown = null;
  holds = 0;
  ready: Promise<void>;
  saved: Promise<number>;
  finish!: (size: number) => void;
  fail!: (e: unknown) => void;
  constructor(readonly url: string, ready = true) {
    this.ready = ready ? Promise.resolve() : Promise.reject(new Error("blocked"));
    this.ready.catch(() => undefined);
    this.saved = new Promise<number>((resolve, reject) => {
      this.finish = (size) => {
        this.complete = true;
        stored.add(url);
        resolve(size);
      };
      this.fail = reject;
    });
    this.saved.catch(() => undefined);
  }
  hold() {
    this.holds++;
    let held = true;
    return () => {
      if (held) this.holds--;
      held = false;
    };
  }
  subscribe() {
    return () => undefined;
  }
}

const stored = new Set<string>();
const downloads = new Map<string, FakeDownload>();
const download = vi.fn((url: string) => {
  let d = downloads.get(url);
  if (!d) downloads.set(url, (d = new FakeDownload(url)));
  return d;
});

vi.mock("./audioStore", () => ({
  audioStore: {
    available: true,
    playable: vi.fn(async (url: string) => (stored.has(url) ? `blob:saved/${url}` : url)),
    isBlocked: () => false,
    has: (url: string) => stored.has(url),
    download: (url: string) => download(url),
    fetchToCache: vi.fn(async (url: string, opts: { signal?: AbortSignal } = {}) => {
      if (stored.has(url)) return 100;
      const d = download(url);
      const release = d.hold();
      opts.signal?.addEventListener("abort", release);
      try {
        return await Promise.race([
          d.saved,
          new Promise<never>((_, reject) => opts.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
        ]);
      } finally {
        release();
      }
    }),
    rememberRecent: vi.fn(async () => undefined),
  },
}));

const { Player } = await import("./player");
const { audioStore } = await import("./audioStore");

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  private _src = "";
  currentTime = 0;
  paused = true;
  ended = false;
  readyState = 0;
  playbackRate = 1;
  preload = "";
  loads = 0;
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  get src() {
    return this._src;
  }
  set src(v: string) {
    this._src = v;
    // A MediaSource reports its format once the first bytes are in, without load().
    if (v.startsWith("blob:stream/")) {
      this.readyState = 0;
      queueMicrotask(() => this.ready());
    }
  }
  private ready() {
    this.readyState = 4;
    this.dispatchEvent(new Event("loadedmetadata"));
    this.dispatchEvent(new Event("canplay"));
  }
  getAttribute(name: string) {
    return name === "src" && this._src ? this._src : null;
  }
  removeAttribute() {
    this._src = "";
    this.readyState = 0;
  }
  load() {
    this.loads++;
    this.readyState = 0;
    queueMicrotask(() => this.ready());
  }
  async play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  finish() {
    this.ended = true;
    this.paused = true;
    this.dispatchEvent(new Event("ended"));
  }
}

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const streams: { url: string; stop: ReturnType<typeof vi.fn> }[] = [];
let hidden = false;
let visibilityChanged = () => {};
function makePlayer(canStream = true) {
  return new Player({
    isHidden: () => hidden,
    watchVisibility: (fn) => void (visibilityChanged = fn),
    createAudio: () => new FakeAudio() as unknown as HTMLAudioElement,
    keepRecent: () => true,
    speechBounds: () => undefined,
    measureSpeech: async () => null,
    canStream: () => canStream,
    streamSource: (d) => {
      const s = { url: d.url, stop: vi.fn() };
      streams.push(s);
      return { src: `blob:stream/${d.url}`, stop: s.stop };
    },
  });
}

const SURAH = "https://a.test/079.mp3";
const chapterTrack: SurahTrack = {
  reciterKey: "qc:3",
  chapter: 79,
  singleFile: true,
  hasTimings: true,
  fileSize: 1000,
  verses: Array.from({ length: 46 }, (_, i) => ({ verseKey: `79:${i + 1}`, url: SURAH, startMs: i * 5000, endMs: (i + 1) * 5000 })),
};
const verseUrl = (n: number) => islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!.verses[n - 1]!.url;

const req = (reciterKey: string, from: number, to: number, verseRepeat = 1) => ({
  parts: [{ chapter: 79, from, to }],
  label: "An-Nazi'at",
  reciterKey,
  reciterName: "Reciter",
  repeat: { verseRepeat, rangeRepeat: 1 },
});

beforeEach(() => {
  hidden = false;
  visibilityChanged = () => {};
  FakeAudio.all = [];
  streams.length = 0;
  stored.clear();
  downloads.clear();
  download.mockClear();
  tracks.clear();
  tracks.set("qc:3|79", chapterTrack);
  tracks.set("in:ar.alafasy|79", islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!);
  vi.stubGlobal("requestAnimationFrame", undefined);
});

describe("Playing while saving", () => {
  it("plays a surah file from its download before it is saved, and remembers it once saved", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 21, 2));
    const el = FakeAudio.all[0]!;
    expect(p.state.status).toBe("playing");
    expect(el.src).toBe(`blob:stream/${SURAH}`);
    expect(el.loads).toBe(0); // a MediaSource must not be loaded again
    expect(el.currentTime).toBe(95);
    expect(downloads.get(SURAH)!.holds).toBe(1);
    expect(audioStore.rememberRecent).not.toHaveBeenCalled();

    downloads.get(SURAH)!.finish(1000);
    await flush();
    expect(audioStore.rememberRecent).toHaveBeenCalledWith("qc:3|79", SURAH, 1000);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("repeats a verse file without downloading it again", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 20, 3));
    const [a, b] = FakeAudio.all;
    expect(a!.src).toBe(`blob:stream/${verseUrl(20)}`);
    expect(p.state.status).toBe("playing");

    downloads.get(verseUrl(20))!.finish(300);
    await flush();
    expect(downloads.size).toBe(1); // one shared download for verse 20, nothing else
    expect(b!.src).toBe(`blob:saved/${verseUrl(20)}`); // the repeat waits ready, from the device
    a!.finish();
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 2 });
    expect(b!.paused).toBe(false);
  });

  it("plays the address and keeps saving when the browser can't play a download as it arrives", async () => {
    const p = makePlayer(false);
    await p.play(req("in:ar.alafasy", 20, 21));
    const a = FakeAudio.all[0]!;
    expect(p.state.status).toBe("playing");
    expect(a.src).toBe(verseUrl(20));
    expect(downloads.get(verseUrl(20))!.holds).toBe(1);
  });

  it("streams from the address when the file can't be saved", async () => {
    downloads.set(verseUrl(20), new FakeDownload(verseUrl(20), false));
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 21));
    const a = FakeAudio.all[0]!;
    expect(p.state.status).toBe("playing");
    expect(a.src).toBe(verseUrl(20));
    expect(downloads.get(verseUrl(20))!.holds).toBe(0);
  });

  it("stops feeding and lets go of the download when stopped", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 21));
    p.stop();
    expect(streams[0]!.stop).toHaveBeenCalled();
    expect(downloads.get(SURAH)!.holds).toBe(0);
  });
});

describe("Fetching ahead", () => {
  it("fetches the next four verse files at once", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 30));
    await flush();
    for (const v of [21, 22, 23, 24]) expect(downloads.get(verseUrl(v))?.holds, `verse ${v}`).toBeGreaterThan(0);
    expect(downloads.has(verseUrl(25))).toBe(false);
  });

  it("follows the passage, and lets go of files no longer coming up after a jump", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 30));
    await flush();
    p.next();
    await flush();
    expect(downloads.get(verseUrl(25))!.holds).toBe(1);
    p.previous();
    await flush();
    expect(downloads.get(verseUrl(25))!.holds).toBe(0); // cancelled
    expect(downloads.get(verseUrl(24))!.holds).toBeGreaterThan(0);
  });

  it("skips files already on the device", async () => {
    stored.add(verseUrl(22));
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 30));
    await flush();
    expect(downloads.has(verseUrl(22))).toBe(false);
    expect(downloads.get(verseUrl(25))!.holds).toBe(1);
  });

  it("lets go of everything ahead when a new passage starts", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 30));
    await flush();
    await p.play(req("in:ar.alafasy", 40, 46));
    await flush();
    for (const v of [21, 22, 23, 24]) expect(downloads.get(verseUrl(v))!.holds, `verse ${v}`).toBe(0);
    expect(downloads.get(verseUrl(41))!.holds).toBeGreaterThan(0);
  });
});

describe("With the screen locked", () => {
  it("plays a file that isn't saved yet from its address, and keeps saving it", async () => {
    hidden = true;
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 21));
    const a = FakeAudio.all[0]!;
    expect(p.state.status).toBe("playing");
    expect(a.src).toBe(verseUrl(20));
    expect(streams).toHaveLength(0);
    expect(downloads.get(verseUrl(20))!.holds).toBe(1);
  });

  it("moves a surah playing from its download to the file's address at the same place when the screen locks", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 22));
    const el = FakeAudio.all[0]!;
    expect(el.src).toBe(`blob:stream/${SURAH}`);
    el.currentTime = 97.5;
    hidden = true;
    visibilityChanged();
    await flush();
    expect(streams[0]!.stop).toHaveBeenCalled();
    expect(el.src).toBe(SURAH);
    expect(el.currentTime).toBe(97.5);
    expect(el.paused).toBe(false);
    expect(p.state.status).toBe("playing");
    expect(downloads.get(SURAH)!.holds).toBe(1); // still saving
  });

  it("moves to the saved copy when the download has finished", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 22));
    const el = FakeAudio.all[0]!;
    downloads.get(SURAH)!.finish(1000);
    await flush();
    hidden = true;
    visibilityChanged();
    await flush();
    expect(el.src).toBe(`blob:saved/${SURAH}`);
    expect(p.state.status).toBe("playing");
  });

  it("leaves a paused surah paused", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 22));
    const el = FakeAudio.all[0]!;
    p.toggle();
    hidden = true;
    visibilityChanged();
    await flush();
    expect(el.src).toBe(SURAH);
    expect(el.paused).toBe(true);
    expect(p.state.status).toBe("paused");
  });
});
