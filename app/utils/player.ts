// The recitation player.
//
// It plays a list of segments (see shared/lib/audio/timeline.ts). Two audio
// elements take turns: while one plays, the other loads the next file, so
// moving to the next verse doesn't wait for the network. When a reciter has
// one file per surah, verses that follow each other play straight through
// with no gap at all, and repeats are a jump back inside the same file.
// For one file per verse, the silence recorded before and after each verse is
// skipped (see verseTrim.ts) so verses follow each other with a short breath
// instead of a stop.

import { reactive, readonly } from "vue";
import {
  buildPass, clampRepeat, jumpVerse, nextPosition, planTransition, progressOf,
  type Position, type Progress, type RangePart, type RepeatSettings, type Segment,
} from "#shared/lib/audio/timeline";
import { resolveWordAudioUrl } from "#shared/lib/quran/audio";
import { loadTrack } from "./audioSources";
import { audioStore } from "./audioStore";
import { measureSpeechBounds, speechBoundsOf } from "./verseTrim";
import type { SpeechBounds } from "#shared/lib/audio/silence";

export interface PlayRequest {
  parts: RangePart[];
  /** Shown in the player, e.g. "Surah An-Nazi'at". */
  label: string;
  reciterKey: string;
  reciterName: string;
  repeat: RepeatSettings;
  /** Start at this verse key (inside the range) instead of the first. */
  startAt?: string;
}

export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "ended" | "error";

export interface PlayerState {
  status: PlayerStatus;
  label: string;
  reciterName: string;
  error: string | null;
  /** e.g. "Saving to this device, 2.1 of 6.3 MB". */
  loadingText: string | null;
  progress: Progress | null;
  request: PlayRequest | null;
  rate: number;
}

/** Surah files up to this size are saved first and then played, so replays need no data. */
const SAVE_FIRST_MAX_BYTES = 8 * 1024 * 1024;
/** How far ahead verse files are fetched. */
const PREFETCH_AHEAD = 3;
/** Stop a little before a verse's end time so the next verse doesn't start to sound. */
const END_EARLY_MS = 25;

interface Deck {
  el: HTMLAudioElement;
  /** The original (not blob) URL loaded in this element. */
  url: string | null;
}

/** How long to wait for the next verse to have enough audio before playing it anyway. */
const READY_WAIT_MS = 1500;

export interface PlayerOptions {
  createAudio?: () => HTMLAudioElement;
  keepRecent?: () => boolean;
  /** Where the voice starts and ends in a saved verse file (undefined while unknown). */
  speechBounds?: (url: string) => SpeechBounds | null | undefined;
  /** Measures a saved verse file's bounds. */
  measureSpeech?: (url: string) => Promise<unknown>;
  /** True while the page is hidden (screen locked, another app in front). */
  isHidden?: () => boolean;
}

export class Player {
  readonly state: PlayerState = reactive({
    status: "idle",
    label: "",
    reciterName: "",
    error: null,
    loadingText: null,
    progress: null,
    request: null,
    rate: 1,
  });

  private decks: Deck[] = [];
  private cur = 0;
  private word: HTMLAudioElement | null = null;
  private pass: Segment[] = [];
  private pos: Position = { index: 0, round: 1 };
  private repeat: RepeatSettings = { verseRepeat: 1, rangeRepeat: 1 };
  private token = 0;
  /** Sizes of whole-surah files, from the source. */
  private sizes = new Map<string, number | null>();
  private raf = 0;
  private advancing = false;
  private readonly createAudio: () => HTMLAudioElement;
  private readonly keepRecent: () => boolean;
  private readonly speechBounds: (url: string) => SpeechBounds | null | undefined;
  private readonly measureSpeech: (url: string) => Promise<unknown>;
  private readonly isHidden: () => boolean;

  constructor(opts: PlayerOptions = {}) {
    this.isHidden = opts.isHidden ?? (() => typeof document !== "undefined" && document.visibilityState === "hidden");
    this.createAudio = opts.createAudio ?? (() => new Audio());
    this.keepRecent = opts.keepRecent ?? (() => true);
    this.speechBounds = opts.speechBounds ?? speechBoundsOf;
    this.measureSpeech = opts.measureSpeech ?? measureSpeechBounds;
  }

  /** Where a segment starts playing: its timing, or where the voice starts in a verse file. */
  private startMsOf(seg: Segment): number {
    return seg.startMs ?? this.speechBounds(seg.url)?.startMs ?? 0;
  }

  /** Where a segment ends: its timing, or shortly after the voice ends in a verse file. */
  private endMsOf(seg: Segment): number | null {
    return seg.endMs ?? (seg.startMs === null ? (this.speechBounds(seg.url)?.endMs ?? null) : null);
  }

  get view(): Readonly<PlayerState> {
    return readonly(this.state) as Readonly<PlayerState>;
  }

  get currentVerseKey(): string | null {
    return this.state.status === "idle" ? null : (this.state.progress?.verseKey ?? null);
  }

  private ensureDecks(): void {
    if (this.decks.length) return;
    for (let i = 0; i < 2; i++) {
      const el = this.createAudio();
      el.preload = "auto";
      el.addEventListener("ended", () => this.onEnded(el));
      el.addEventListener("timeupdate", () => this.onTick());
      el.addEventListener("error", () => this.onError(el));
      el.addEventListener("pause", () => this.onPauseEvent(el));
      el.addEventListener("play", () => this.onPlayEvent(el));
      this.decks.push({ el, url: null });
    }
  }

  private get deck(): Deck {
    return this.decks[this.cur]!;
  }

  private get other(): Deck {
    return this.decks[1 - this.cur]!;
  }

  private get segment(): Segment | null {
    return this.pass[this.pos.index] ?? null;
  }

  private groupKey(seg: Segment): string {
    return `${this.state.request?.reciterKey}|${seg.verseKey.split(":")[0]}`;
  }

  async play(req: PlayRequest): Promise<void> {
    const token = ++this.token;
    this.ensureDecks();
    this.stopAudio();
    Object.assign(this.state, { status: "loading", label: req.label, reciterName: req.reciterName, error: null, loadingText: null, progress: null, request: req });
    this.repeat = { verseRepeat: clampRepeat(req.repeat.verseRepeat), rangeRepeat: clampRepeat(req.repeat.rangeRepeat, true) };
    try {
      const chapters = [...new Set(req.parts.map((p) => p.chapter))];
      const tracks = await Promise.all(chapters.map((c) => loadTrack(req.reciterKey, c)));
      if (token !== this.token) return;
      this.sizes = new Map(tracks.filter((t) => t.singleFile).map((t) => [t.verses[0]!.url, t.fileSize]));
      this.pass = buildPass(tracks, req.parts, this.repeat.verseRepeat);
      if (this.pass.length === 0) throw new Error("No recitation audio was found for this selection.");
      const start = req.startAt ? this.pass.findIndex((s) => s.verseKey === req.startAt) : 0;
      this.pos = { index: Math.max(0, start), round: 1 };
      await this.startSegment(null, this.segment!, token);
    } catch (e) {
      if (token !== this.token) return;
      this.fail(e instanceof Error ? e.message : "Couldn't load the recitation.");
    }
  }

  private fail(message: string): void {
    this.stopWatch();
    Object.assign(this.state, { status: "error", error: message, loadingText: null });
  }

  /** Loads a file into a deck and waits until it can seek. */
  private async load(deck: Deck, seg: Segment, token: number): Promise<void> {
    let src = await audioStore.playable(seg.url);
    if (token !== this.token) return;
    if (src === seg.url && this.keepRecent() && audioStore.available && !audioStore.isBlocked(seg.url)) {
      const small = seg.startMs === null || (this.trackSize(seg) ?? Infinity) <= SAVE_FIRST_MAX_BYTES;
      if (small) {
        // Save first, then play from the device: replays need no data.
        try {
          const size = await audioStore.fetchToCache(seg.url, {
            onProgress: seg.startMs !== null ? (loaded, total) => this.showSaving(loaded, total, token) : undefined,
          });
          if (token !== this.token) return;
          await audioStore.rememberRecent(this.groupKey(seg), seg.url, size);
          if (seg.startMs === null) await this.measureSpeech(seg.url);
          src = await audioStore.playable(seg.url);
        } catch {
          // Can't save (no CORS, no space, offline): stream instead. A real
          // network problem shows up when the file plays.
        } finally {
          if (token === this.token) this.state.loadingText = null;
        }
      }
    }
    if (token !== this.token) return;
    deck.url = seg.url;
    deck.el.src = src;
    deck.el.playbackRate = this.state.rate;
    await waitForMetadata(deck.el);
  }

  private trackSize(seg: Segment): number | null {
    return this.sizes.get(seg.url) ?? null;
  }

  private showSaving(loaded: number, total: number | null, token: number): void {
    if (token !== this.token) return;
    const mb = (n: number) => (n / (1024 * 1024)).toFixed(1);
    this.state.loadingText = total ? `Saving to this device, ${mb(loaded)} of ${mb(total)} MB` : `Saving to this device, ${mb(loaded)} MB`;
  }

  private async startSegment(prev: Segment | null, seg: Segment, token: number): Promise<void> {
    const t = planTransition(prev, seg);
    const deck = this.deck;
    const other = this.other;
    // The next file waits ready in the other element: start it, then stop
    // this one, so there is no gap. Not while the screen is locked, though:
    // phones may refuse to start a second element then, so the playing
    // element moves on to the next file itself.
    const repeatOfVerseFile = t.kind === "seek" && seg.startMs === null;
    const needsOther = t.kind === "switch" || deck.url !== seg.url || repeatOfVerseFile;
    if (needsOther && other.url === seg.url && other.el.readyState >= 1 && !this.isHidden()) {
      if (await this.switchTo(seg, token)) {
        this.afterStart(token);
        return;
      }
      if (token !== this.token) return;
    }
    if (t.kind === "switch" || deck.url !== seg.url) {
      if (this.state.status !== "playing") this.state.status = "loading";
      await this.load(deck, seg, token);
      if (token !== this.token) return;
      this.deck.el.currentTime = this.startMsOf(seg) / 1000;
    } else if (t.kind === "seek") {
      deck.el.currentTime = (seg.startMs === null ? this.startMsOf(seg) : t.toMs) / 1000;
    }
    this.updateProgress();
    const el = this.deck.el;
    el.playbackRate = this.state.rate;
    if (el.paused) {
      try {
        await el.play();
      } catch {
        if (token !== this.token) return;
        // Autoplay blocked or interrupted: wait for the person to press play.
        this.state.status = "paused";
        return;
      }
    }
    if (token !== this.token) return;
    this.afterStart(token);
  }

  private afterStart(token: number): void {
    this.state.status = "playing";
    this.updateProgress();
    this.startWatch();
    void this.prepareAhead(token);
  }

  /** Starts the preloaded element at the segment and stops the current one. */
  private async switchTo(seg: Segment, token: number): Promise<boolean> {
    const from = this.deck;
    const to = this.other;
    if (to.el.readyState < 3) await waitForData(to.el, READY_WAIT_MS);
    if (token !== this.token) return false;
    const startMs = this.startMsOf(seg);
    // The element was set to the verse's start when it was preloaded; seeking
    // again would make it stop to buffer.
    if (Math.abs(to.el.currentTime * 1000 - startMs) > 40) to.el.currentTime = startMs / 1000;
    to.el.playbackRate = this.state.rate;
    try {
      await to.el.play();
    } catch {
      return false;
    }
    if (token !== this.token) {
      to.el.pause();
      return false;
    }
    this.cur = 1 - this.cur;
    from.el.pause();
    return true;
  }

  /** The next segment worth loading into the idle element. */
  private nextToPrepare(): Segment | null {
    const cur = this.segment;
    if (!cur) return null;
    let pos: Position | null = this.pos;
    for (let steps = 0; steps <= this.pass.length; steps++) {
      pos = nextPosition(pos, this.pass.length, this.repeat.rangeRepeat);
      if (!pos) return null;
      const s = this.pass[pos.index]!;
      // Another file, or the same verse file again (a repeat plays from the
      // other element instead of seeking back). Whole-surah files repeat by
      // seeking, so they aren't loaded twice.
      if (s.url !== cur.url || s.startMs === null) return s;
    }
    return null;
  }

  /** Loads the next file into the idle element, set to where it starts, and fetches a few more verse files. */
  private async prepareAhead(token: number): Promise<void> {
    const seg = this.nextToPrepare();
    const other = this.other;
    if (seg) {
      try {
        if (this.keepRecent() && seg.startMs === null && !audioStore.isBlocked(seg.url)) {
          const size = await audioStore.fetchToCache(seg.url).catch(() => 0);
          if (size) {
            await audioStore.rememberRecent(this.groupKey(seg), seg.url, size);
            await this.measureSpeech(seg.url);
          }
        }
        if (token !== this.token || this.other !== other) return;
        if (other.url !== seg.url) {
          other.url = seg.url;
          other.el.src = await audioStore.playable(seg.url);
          other.el.playbackRate = this.state.rate;
          await waitForMetadata(other.el);
          if (token !== this.token || this.other !== other) return;
        }
        const startMs = this.startMsOf(seg);
        if (Math.abs(other.el.currentTime * 1000 - startMs) > 40) other.el.currentTime = startMs / 1000;
      } catch {
        // Preloading is best effort.
      }
    }
    if (!this.keepRecent()) return;
    // Fetch a few more verse files ahead (one file per verse reciters only).
    const ahead = new Set<string>();
    for (let i = this.pos.index + 1; i < this.pass.length && ahead.size < PREFETCH_AHEAD; i++) {
      const s = this.pass[i]!;
      if (s.startMs === null && s.url !== this.segment?.url) ahead.add(s.url);
    }
    for (const url of ahead) {
      if (token !== this.token || audioStore.isBlocked(url) || audioStore.has(url)) continue;
      const seg = this.pass.find((s) => s.url === url)!;
      const size = await audioStore.fetchToCache(url).catch(() => 0);
      if (size && token === this.token) {
        await audioStore.rememberRecent(this.groupKey(seg), url, size);
        void this.measureSpeech(url);
      }
    }
  }

  private updateProgress(): void {
    this.state.progress = progressOf(this.pass, this.pos, this.repeat);
    this.updateMediaSession();
  }

  private startWatch(): void {
    this.stopWatch();
    if (typeof requestAnimationFrame === "undefined") return;
    const loop = () => {
      this.onTick();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stopWatch(): void {
    if (this.raf && typeof cancelAnimationFrame !== "undefined") cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Called often while playing; moves on when a timed verse reaches its end. */
  private onTick(): void {
    const seg = this.segment;
    if (!seg || this.state.status !== "playing" || this.advancing) return;
    const endMs = this.endMsOf(seg);
    if (endMs === null) return;
    const el = this.deck.el;
    if (el.currentTime * 1000 >= endMs - END_EARLY_MS) void this.advance();
  }

  private onEnded(el: HTMLAudioElement): void {
    if (el !== this.deck.el || this.state.status === "idle") return;
    void this.advance();
  }

  private onError(el: HTMLAudioElement): void {
    if (el !== this.deck.el || !el.getAttribute("src") || this.state.status === "idle") return;
    this.fail("Couldn't play this recitation. Check your connection and try again.");
  }

  private onPauseEvent(el: HTMLAudioElement): void {
    // A pause from the lock screen or headphones.
    if (el === this.deck.el && this.state.status === "playing" && !this.advancing && !el.ended) {
      this.state.status = "paused";
      this.stopWatch();
    }
  }

  private onPlayEvent(el: HTMLAudioElement): void {
    if (el === this.deck.el && this.state.status === "paused") {
      this.state.status = "playing";
      this.startWatch();
    }
  }

  private async advance(): Promise<void> {
    if (this.advancing) return;
    this.advancing = true;
    try {
      const prev = this.segment;
      const next = nextPosition(this.pos, this.pass.length, this.repeat.rangeRepeat);
      if (!next) {
        this.deck.el.pause();
        this.stopWatch();
        this.state.status = "ended";
        return;
      }
      this.pos = next;
      await this.startSegment(prev, this.segment!, this.token);
    } finally {
      this.advancing = false;
    }
  }

  toggle(): void {
    const el = this.deck?.el;
    if (!el) return;
    if (this.state.status === "ended") {
      if (this.state.request) void this.play({ ...this.state.request, startAt: undefined });
      return;
    }
    if (this.state.status === "playing") {
      el.pause();
      this.state.status = "paused";
      this.stopWatch();
    } else if (this.state.status === "paused") {
      el.playbackRate = this.state.rate;
      el.play().then(
        () => {
          this.state.status = "playing";
          this.startWatch();
        },
        () => this.fail("Couldn't resume playback."),
      );
    }
  }

  next(): void {
    this.jump(1);
  }

  previous(): void {
    this.jump(-1);
  }

  private jump(delta: 1 | -1): void {
    const i = jumpVerse(this.pass, this.pos.index, delta);
    if (i === null) return;
    const prev = this.segment;
    this.pos = { index: i, round: this.pos.round };
    // Force a seek even when the verses are back to back.
    void this.startSegment(prev && { ...prev, endMs: null }, this.segment!, this.token);
  }

  setRate(rate: number): void {
    this.state.rate = rate;
    for (const d of this.decks) d.el.playbackRate = rate;
  }

  /** Changes the repeats while playing, staying on the current verse. */
  setRepeat(repeat: RepeatSettings): void {
    const verseRepeat = clampRepeat(repeat.verseRepeat);
    const rangeRepeat = clampRepeat(repeat.rangeRepeat, true);
    this.repeat = { verseRepeat, rangeRepeat };
    if (this.state.request) this.state.request = { ...this.state.request, repeat: { verseRepeat, rangeRepeat } };
    const seg = this.segment;
    if (!seg || this.state.status === "idle") return;
    const single: Segment[] = [];
    let last = -1;
    for (const s of this.pass) {
      if (s.verseIndex === last) continue;
      last = s.verseIndex;
      for (let r = 1; r <= verseRepeat; r++) single.push({ ...s, repeat: r });
    }
    this.pass = single;
    const idx = single.findIndex((s) => s.verseIndex === seg.verseIndex && s.repeat === Math.min(seg.repeat, verseRepeat));
    this.pos = { index: Math.max(0, idx), round: rangeRepeat === 0 ? this.pos.round : Math.min(this.pos.round, rangeRepeat) };
    this.updateProgress();
  }

  stop(): void {
    this.token++;
    this.stopAudio();
    this.pass = [];
    Object.assign(this.state, { status: "idle", error: null, loadingText: null, progress: null, request: null, label: "" });
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) navigator.mediaSession.metadata = null;
  }

  private stopAudio(): void {
    this.stopWatch();
    for (const d of this.decks) {
      d.el.pause();
      d.el.removeAttribute("src");
      d.url = null;
    }
    this.cur = 0;
  }

  playWord(audioUrl: string | null | undefined): void {
    const url = resolveWordAudioUrl(audioUrl);
    if (!url) return;
    if (this.state.status === "playing") this.toggle();
    this.word ??= this.createAudio();
    this.word.src = url;
    this.word.play().catch(() => undefined);
  }

  private updateMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const p = this.state.progress;
    navigator.mediaSession.playbackState = this.state.status === "paused" ? "paused" : "playing";
    navigator.mediaSession.metadata = new MediaMetadata({
      title: p ? `${this.state.label}, verse ${p.verseKey}` : this.state.label,
      artist: this.state.reciterName,
      album: "Hifz Quraan",
    });
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", () => this.toggle());
    ms.setActionHandler("pause", () => this.toggle());
    ms.setActionHandler("previoustrack", () => this.previous());
    ms.setActionHandler("nexttrack", () => this.next());
    ms.setActionHandler("stop", () => this.stop());
  }
}

/** Waits until the element has enough audio to play on, or the time runs out. */
function waitForData(el: HTMLAudioElement, timeoutMs: number): Promise<void> {
  if (el.readyState >= 3) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      el.removeEventListener("canplay", done);
      el.removeEventListener("error", done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    el.addEventListener("canplay", done);
    el.addEventListener("error", done);
  });
}

function waitForMetadata(el: HTMLAudioElement, timeoutMs = 30_000): Promise<void> {
  if (el.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("error", onErr);
      if (ok) resolve();
      else reject(new Error("Couldn't load the recitation. Check your connection and try again."));
    };
    const onMeta = () => done(true);
    const onErr = () => done(false);
    const timer = setTimeout(() => done(false), timeoutMs);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("error", onErr);
    el.load();
  });
}
