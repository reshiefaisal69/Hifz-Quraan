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
vi.mock("./audioStore", () => ({
  audioStore: {
    available: false,
    playable: vi.fn(async (url: string) => url),
    isBlocked: () => false,
    has: () => false,
    fetchToCache: vi.fn(async () => {
      throw new Error("offline");
    }),
    rememberRecent: vi.fn(async () => undefined),
  },
}));

const { Player } = await import("./player");

/** A stand-in for HTMLAudioElement that we can move through time. */
class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  src = "";
  currentTime = 0;
  paused = true;
  ended = false;
  readyState = 0;
  playbackRate = 1;
  preload = "";
  seeks: number[] = [];
  loads = 0;
  constructor() {
    super();
    FakeAudio.all.push(this);
    let t = 0;
    Object.defineProperty(this, "currentTime", {
      get: () => t,
      set: (v: number) => {
        t = v;
        this.seeks.push(v);
      },
    });
  }
  getAttribute(name: string) {
    return name === "src" && this.src ? this.src : null;
  }
  removeAttribute() {
    this.src = "";
    this.readyState = 0;
  }
  load() {
    this.loads++;
    this.readyState = 0;
    queueMicrotask(() => {
      this.readyState = 4;
      this.dispatchEvent(new Event("loadedmetadata"));
      this.dispatchEvent(new Event("canplay"));
    });
  }
  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event("play"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  /** Moves the clock without recording a seek. */
  advanceTo(seconds: number) {
    const d = Object.getOwnPropertyDescriptor(this, "currentTime")!;
    const seeks = this.seeks.length;
    d.set!.call(this, seconds);
    this.seeks.length = seeks;
    this.dispatchEvent(new Event("timeupdate"));
  }
  finish() {
    this.ended = true;
    this.paused = true;
    this.dispatchEvent(new Event("ended"));
  }
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function makePlayer() {
  return new Player({ createAudio: () => new FakeAudio() as unknown as HTMLAudioElement, keepRecent: () => false });
}

const chapterTrack: SurahTrack = {
  reciterKey: "qc:3",
  chapter: 79,
  singleFile: true,
  hasTimings: true,
  fileSize: 1000,
  verses: Array.from({ length: 46 }, (_, i) => ({ verseKey: `79:${i + 1}`, url: "https://a.test/079.mp3", startMs: i * 5000, endMs: (i + 1) * 5000 })),
};

beforeEach(() => {
  FakeAudio.all = [];
  tracks.clear();
  tracks.set("qc:3|79", chapterTrack);
  tracks.set("in:ar.alafasy|79", islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!);
  vi.stubGlobal("requestAnimationFrame", undefined);
});

const req = (reciterKey: string, from: number, to: number, verseRepeat = 1, rangeRepeat = 1) => ({
  parts: [{ chapter: 79, from, to }],
  label: "An-Nazi'at",
  reciterKey,
  reciterName: "Reciter",
  repeat: { verseRepeat, rangeRepeat },
});

describe("Player with one file per surah", () => {
  it("starts at the first verse's time and repeats by seeking back", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 21, 2));
    const el = FakeAudio.all[0]!;
    expect(el.src).toBe("https://a.test/079.mp3");
    expect(el.currentTime).toBe(95);
    expect(p.state.status).toBe("playing");
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 1, repeats: 2 });

    el.advanceTo(99.99);
    await flush();
    expect(el.currentTime).toBe(95); // seeked back for the second play
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 2 });
  });

  it("plays straight into the next verse with no seek and no reload", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 22));
    const el = FakeAudio.all[0]!;
    const loads = el.loads;
    el.seeks.length = 0;
    el.advanceTo(99.99);
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
    expect(el.seeks).toEqual([]);
    expect(el.loads).toBe(loads);
    expect(el.paused).toBe(false);
  });

  it("goes back to the start of the range for each round, and ends", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 20, 21, 1, 2));
    const el = FakeAudio.all[0]!;
    el.advanceTo(100);
    await flush();
    el.advanceTo(105);
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", round: 2, rounds: 2 });
    expect(el.currentTime).toBe(95);
    el.advanceTo(100);
    await flush();
    el.advanceTo(105);
    await flush();
    expect(p.state.status).toBe("ended");
    expect(el.paused).toBe(true);
  });

  it("loops until stopped when the range repeat is 0", async () => {
    const p = makePlayer();
    await p.play(req("qc:3", 1, 1, 1, 0));
    const el = FakeAudio.all[0]!;
    for (let i = 0; i < 5; i++) {
      el.advanceTo(5);
      await flush();
    }
    expect(p.state.status).toBe("playing");
    expect(p.state.progress?.round).toBe(6);
    p.stop();
    expect(p.state.status).toBe("idle");
    expect(el.src).toBe("");
  });
});

describe("Player with one file per verse", () => {
  it("preloads the next verse in the other element and switches to it", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 22));
    await flush();
    const [a, b] = FakeAudio.all;
    expect(a!.src).toMatch(/\/5732\.mp3$/);
    expect(b!.src).toMatch(/\/5733\.mp3$/);
    const bLoads = b!.loads;
    a!.finish();
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
    expect(b!.paused).toBe(false);
    expect(b!.loads).toBe(bLoads); // no second load: it was ready
    await flush();
    expect(a!.src).toMatch(/\/5734\.mp3$/); // the free element now holds verse 22
  });

  it("repeats a verse file from the other element, already at the start", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 20, 3));
    await flush();
    const [a, b] = FakeAudio.all;
    expect(b!.src).toBe(a!.src);
    a!.finish();
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 2 });
    expect(b!.currentTime).toBe(0);
    expect(b!.paused).toBe(false);
    expect(a!.paused).toBe(true);
  });

  it("while the screen is locked, keeps one element playing and moves it to the next verse", async () => {
    let hidden = false;
    const p = new Player({ createAudio: () => new FakeAudio() as unknown as HTMLAudioElement, keepRecent: () => false, isHidden: () => hidden });
    await p.play(req("in:ar.alafasy", 20, 22));
    await flush();
    const [a, b] = FakeAudio.all;
    hidden = true;
    a!.finish();
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
    expect(p.state.status).toBe("playing");
    expect(a!.src).toMatch(/\/5733\.mp3$/);
    expect(a!.paused).toBe(false);
    expect(b!.paused).toBe(true);
  });

  it("falls back to the playing element when the other one isn't allowed to start", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 22));
    await flush();
    const [a, b] = FakeAudio.all;
    b!.play = async () => {
      throw new DOMException("not allowed", "NotAllowedError");
    };
    a!.finish();
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
    expect(p.state.status).toBe("playing");
    expect(a!.src).toMatch(/\/5733\.mp3$/);
    expect(a!.paused).toBe(false);
  });

  it("next and previous move by verse, skipping repeats", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 22, 3));
    p.next();
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:21", repeat: 1 });
    p.previous();
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 1 });
  });

  it("changes repeats mid-play without restarting the verse", async () => {
    const p = makePlayer();
    await p.play(req("in:ar.alafasy", 20, 22, 1));
    p.next();
    await flush();
    p.setRepeat({ verseRepeat: 3, rangeRepeat: 0 });
    expect(p.state.progress).toMatchObject({ verseKey: "79:21", repeat: 1, repeats: 3, rounds: 0 });
  });

  it("starts from a chosen verse", async () => {
    const p = makePlayer();
    await p.play({ ...req("in:ar.alafasy", 1, 46), startAt: "79:30" });
    expect(p.state.progress?.verseKey).toBe("79:30");
  });
});

describe("Player skipping the silence in verse files", () => {
  const bounds = { startMs: 600, endMs: 4200 };
  function trimmedPlayer() {
    return new Player({
      createAudio: () => new FakeAudio() as unknown as HTMLAudioElement,
      keepRecent: () => false,
      speechBounds: () => bounds,
      measureSpeech: async () => bounds,
    });
  }

  it("starts each verse where the voice starts", async () => {
    const p = trimmedPlayer();
    await p.play(req("in:ar.alafasy", 20, 22));
    expect(FakeAudio.all[0]!.currentTime).toBe(0.6);
  });

  it("moves on shortly after the voice ends, without waiting for the file to end", async () => {
    const p = trimmedPlayer();
    await p.play(req("in:ar.alafasy", 20, 22));
    await flush();
    const [a, b] = FakeAudio.all;
    a!.advanceTo(4.0);
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:20");
    a!.advanceTo(4.19);
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
    expect(a!.paused).toBe(true);
    expect(b!.paused).toBe(false);
    expect(b!.currentTime).toBe(0.6);
  });

  it("repeats a verse from where the voice starts", async () => {
    const p = trimmedPlayer();
    await p.play(req("in:ar.alafasy", 20, 20, 2));
    const a = FakeAudio.all[0]!;
    await flush();
    a.advanceTo(4.19);
    await flush();
    expect(p.state.progress).toMatchObject({ verseKey: "79:20", repeat: 2 });
    const b = FakeAudio.all[1]!;
    expect(b.currentTime).toBe(0.6);
    expect(b.paused).toBe(false);
  });

  it("plays whole files when a verse hasn't been measured", async () => {
    const p = new Player({
      createAudio: () => new FakeAudio() as unknown as HTMLAudioElement,
      keepRecent: () => false,
      speechBounds: () => undefined,
      measureSpeech: async () => null,
    });
    await p.play(req("in:ar.alafasy", 20, 21));
    const a = FakeAudio.all[0]!;
    expect(a.currentTime).toBe(0);
    a.advanceTo(30);
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:20");
    a.finish();
    await flush();
    expect(p.state.progress?.verseKey).toBe("79:21");
  });
});

describe("Player errors", () => {
  it("shows a message when the reciter has no audio", async () => {
    const p = makePlayer();
    await p.play(req("qa:999", 1, 2));
    expect(p.state.status).toBe("error");
    expect(p.state.error).toBe("This reciter has no audio for this surah.");
  });

  it("ignores an older request that finishes late", async () => {
    const p = makePlayer();
    const first = p.play(req("qc:3", 1, 1));
    const second = p.play(req("in:ar.alafasy", 20, 20));
    await Promise.all([first, second]);
    expect(p.state.request?.reciterKey).toBe("in:ar.alafasy");
    expect(p.state.progress?.verseKey).toBe("79:20");
  });
});

describe("Player's silent loop for the locked screen", () => {
  function loopPlayer() {
    return new Player({ createAudio: () => new FakeAudio() as unknown as HTMLAudioElement, keepRecent: () => false, carrierSrc: () => "blob:silence" });
  }

  it("plays a silent loop for as long as the recitation plays", async () => {
    const p = loopPlayer();
    await p.play(req("qc:3", 20, 21));
    const loop = FakeAudio.all[2]! as FakeAudio & { loop: boolean };
    expect(loop.src).toBe("blob:silence");
    expect(loop.loop).toBe(true);
    expect(loop.paused).toBe(false);
    p.toggle();
    expect(loop.paused).toBe(true);
    p.toggle();
    await flush();
    expect(loop.paused).toBe(false);
    p.stop();
    expect(loop.paused).toBe(true);
  });

  it("starts the loop inside the tap, before anything loads", () => {
    const p = loopPlayer();
    void p.play(req("qc:3", 20, 21));
    expect(FakeAudio.all[2]!.paused).toBe(false);
  });

  it("stops the loop when the passage ends", async () => {
    const p = loopPlayer();
    await p.play(req("qc:3", 20, 20));
    FakeAudio.all[0]!.advanceTo(100);
    await flush();
    expect(p.state.status).toBe("ended");
    expect(FakeAudio.all[2]!.paused).toBe(true);
  });

  it("pauses the recitation when the phone pauses the loop", async () => {
    const p = loopPlayer();
    await p.play(req("qc:3", 20, 21));
    FakeAudio.all[2]!.pause();
    expect(p.state.status).toBe("paused");
    expect(FakeAudio.all[0]!.paused).toBe(true);
  });
});
