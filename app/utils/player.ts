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

import { reactive, readonly, watch } from "vue";
import {
  buildPass, clampRepeat, jumpVerse, nextPosition, planTransition, progressOf,
  type Position, type Progress, type RangePart, type RepeatSettings, type Segment,
} from "#shared/lib/audio/timeline";
import { resolveWordAudioUrl } from "#shared/lib/quran/audio";
import { loadTrack } from "./audioSources";
import { audioStore, type SharedDownload } from "./audioStore";
import { canStreamType, mediaSourceFor, type StreamSource } from "./streamSource";
import { measureSpeechBounds, speechBoundsOf } from "./verseTrim";
import type { SpeechBounds } from "#shared/lib/audio/silence";
import { announcement, bismillahSource, needsFatiha, type IntroOptions } from "#shared/lib/audio/intro";
import type { SurahTrack } from "#shared/lib/audio/tracks";
import { speakAnnouncement, type Speak } from "./announce";

export interface PlayRequest {
  parts: RangePart[];
  /** Shown in the player, e.g. "Surah An-Nazi'at". */
  label: string;
  reciterKey: string;
  reciterName: string;
  repeat: RepeatSettings;
  /** Start at this verse key (inside the range) instead of the first. */
  startAt?: string;
  /**
   * What to play before each surah that a part starts from verse 1: its name
   * and Makki or Madani, and Bismillah. Absent or null plays the verses only.
   */
  intro?: IntroOptions | null;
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
  /** While a surah's name is being said, e.g. "Surah Al-Mulk · Makki". */
  announcing: string | null;
}

/** Surah files up to this size are saved while they play, so replays need no data. */
const SAVE_MAX_BYTES = 8 * 1024 * 1024;
/** How many verse files ahead are fetched and saved, so the next verses don't buffer. */
const PREFETCH_AHEAD = 4;
/** Stop a little before a verse's end time so the next verse doesn't start to sound. */
const END_EARLY_MS = 25;

interface Deck {
  el: HTMLAudioElement;
  /** The original (not blob) URL loaded in this element. */
  url: string | null;
  /** Stops whatever feeds this element (a download it plays as it arrives). */
  release: (() => void) | null;
  /** Stops only the MediaSource feed, when the element plays a download as it arrives. */
  stopStream: (() => void) | null;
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
  /** Whether a file of this type can play while it downloads. */
  canStream?: (type: string) => boolean;
  /** Makes a source for an audio element that plays a download as it arrives. */
  streamSource?: (d: SharedDownload, onFail: () => void) => StreamSource;
  /** Calls back when the page is hidden or shown again. */
  watchVisibility?: (onChange: () => void) => void;
  /** Address of a silent loop to keep playing alongside (see `carrier`); null for none. */
  carrierSrc?: () => string | null;
  /** Says a surah's name; resolves when done, or at once if it can't. */
  speak?: Speak;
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
    announcing: null,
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
  private readonly canStream: (type: string) => boolean;
  private readonly streamSource: (d: SharedDownload, onFail: () => void) => StreamSource;
  private readonly watchVisibility: (onChange: () => void) => void;
  /** Files being fetched ahead, and how to let each go. */
  private ahead = new Map<string, () => void>();
  /** Cancels the wait for the file being readied in the idle element. */
  private preparing: AbortController | null = null;
  /**
   * A silent loop that plays for as long as a recitation does. Chrome on
   * Android treats audio of 5 seconds or less as a short sound with no lock
   * screen controls, and verse files are often that short, with a reload
   * between each. With the screen locked, that leaves nothing that counts as
   * playing media, and the recitation goes quiet. The loop is one long piece
   * of media that never stops between verses, so the phone keeps treating the
   * page as playing.
   */
  private carrier: HTMLAudioElement | null = null;
  /** True while the player itself pauses the loop, so its pause event isn't taken as the person's. */
  private carrierPausing = false;
  private readonly carrierSrc: () => string | null;
  private readonly speak: Speak;
  /** Stops the surah name being said. */
  private speaking: AbortController | null = null;
  /** Ends the name early and moves on (the screen was locked). */
  private voice: AbortController | null = null;
  /** True while a Bismillah file loads (a failure then skips it, see startSegment). */
  private loadingIntro = false;

  constructor(opts: PlayerOptions = {}) {
    this.isHidden = opts.isHidden ?? (() => typeof document !== "undefined" && document.visibilityState === "hidden");
    this.createAudio = opts.createAudio ?? (() => new Audio());
    this.keepRecent = opts.keepRecent ?? (() => true);
    this.speechBounds = opts.speechBounds ?? speechBoundsOf;
    this.measureSpeech = opts.measureSpeech ?? measureSpeechBounds;
    this.canStream = opts.canStream ?? canStreamType;
    this.streamSource = opts.streamSource ?? mediaSourceFor;
    this.carrierSrc = opts.carrierSrc ?? silentLoopUrl;
    this.speak = opts.speak ?? speakAnnouncement;
    this.watchVisibility = opts.watchVisibility ?? ((onChange) => {
      if (typeof document !== "undefined") document.addEventListener("visibilitychange", onChange);
    });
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
    return this.state.status === "idle" || this.state.progress?.intro ? null : (this.state.progress?.verseKey ?? null);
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
      this.decks.push({ el, url: null, release: null, stopStream: null });
    }
    this.watchVisibility(() => {
      if (!this.isHidden()) return;
      // Locked while the name is said: go on to the audio now, while the
      // phone still lets it start.
      this.voice?.abort();
      void this.leaveStreams();
    });
    this.startCarrier();
  }

  private startCarrier(): void {
    const src = this.carrierSrc();
    if (!src) return;
    const el = this.createAudio();
    el.loop = true;
    el.preload = "auto";
    el.src = src;
    el.addEventListener("pause", () => {
      // Paused by the phone (a call, another app, a headset button): pause the recitation too.
      if (!this.carrierPausing && this.state.status === "playing") this.toggle();
    });
    this.carrier = el;
    // In step with the recitation. "sync" so the first play happens inside
    // the tap that started the recitation, which browsers require.
    watch(() => this.state.status, (status) => this.syncCarrier(status), { flush: "sync", immediate: true });
  }

  private syncCarrier(status: PlayerStatus): void {
    const el = this.carrier;
    if (!el) return;
    if (status === "playing" || status === "loading") {
      if (el.paused) el.play().catch(() => undefined);
    } else if (!el.paused) {
      this.carrierPausing = true;
      el.pause();
      this.carrierPausing = false;
    }
  }

  /**
   * With the screen locked, Chrome on Android can keep a MediaSource "playing"
   * without sound. So when the page is hidden, an element that plays a
   * download as it arrives moves to the saved file, or the file's own
   * address, at the same place. The download goes on saving.
   */
  private async leaveStreams(): Promise<void> {
    for (const deck of this.decks) {
      if (!deck.stopStream || !deck.url) continue;
      const url = deck.url;
      deck.stopStream();
      deck.stopStream = null;
      const src = await audioStore.playable(url);
      if (deck.url !== url) continue;
      await this.moveToFile(deck, src);
    }
  }

  /** Points an element at another copy of the same file, keeping its place and whether it plays. */
  private async moveToFile(deck: Deck, src: string): Promise<void> {
    const el = deck.el;
    const at = el.currentTime;
    const playing = deck === this.deck && this.state.status === "playing";
    const token = this.token;
    const url = deck.url;
    // The reload pauses the element; that isn't the person pausing.
    const hold = playing && !this.advancing;
    if (hold) this.advancing = true;
    try {
      el.src = src;
      await waitForMetadata(el);
      if (token !== this.token || deck.url !== url) return;
      el.currentTime = at;
      el.playbackRate = this.state.rate;
      if (playing) await el.play();
    } catch {
      // A real problem shows up through the element's error event.
    } finally {
      if (hold) this.advancing = false;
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
      const fatiha = await this.fatihaFor(tracks, req);
      if (token !== this.token) return;
      const all = fatiha ? [...tracks, fatiha] : tracks;
      this.sizes = new Map(all.filter((t) => t.singleFile).map((t) => [t.verses[0]!.url, t.fileSize]));
      const intro = req.intro;
      this.pass = buildPass(tracks, req.parts, this.repeat.verseRepeat, intro && {
        name: intro.name,
        bismillah: (c) => {
          const t = tracks.find((x) => x.chapter === c);
          const b = intro.bismillah && t ? bismillahSource(t, fatiha) : null;
          // Offline, a Bismillah that isn't on the device would only fail.
          return b && (isOnline() || audioStore.has(b.url) || b.url === t?.verses[0]?.url) ? b : null;
        },
      });
      if (this.pass.length === 0) throw new Error("No recitation audio was found for this selection.");
      const start = req.startAt ? this.pass.findIndex((s) => s.verseKey === req.startAt) : 0;
      this.pos = { index: Math.max(0, start), round: 1 };
      await this.startSegment(null, this.segment!, token);
    } catch (e) {
      if (token !== this.token) return;
      this.fail(e instanceof Error ? e.message : "Couldn't load the recitation.");
    }
  }

  /**
   * The reciter's Al-Fatihah, whose first verse is the Bismillah played before
   * other surahs. Only loaded when needed; without it there is no Bismillah,
   * and the surah still plays.
   */
  private async fatihaFor(tracks: SurahTrack[], req: PlayRequest): Promise<SurahTrack | null> {
    if (!needsFatiha(tracks, req.parts, req.intro)) return null;
    return tracks.find((t) => t.chapter === 1) ?? (await loadTrack(req.reciterKey, 1).catch(() => null));
  }

  private fail(message: string): void {
    this.stopWatch();
    Object.assign(this.state, { status: "error", error: message, loadingText: null });
  }

  /** Puts a file in a deck, letting go of whatever fed the deck before. */
  private setSource(deck: Deck, url: string, src: string, release: (() => void) | null = null, stopStream: (() => void) | null = null): void {
    deck.release?.();
    deck.release = release;
    deck.stopStream = stopStream;
    deck.url = url;
    deck.el.src = src;
    deck.el.playbackRate = this.state.rate;
  }

  /** Whether this file should be kept on the device as it plays. */
  private shouldSave(seg: Segment): boolean {
    if (!this.keepRecent() || !audioStore.available || audioStore.isBlocked(seg.url)) return false;
    return seg.startMs === null || (this.trackSize(seg) ?? Infinity) <= SAVE_MAX_BYTES;
  }

  /** Records a saved file as recent, and measures where the voice is in a verse file. */
  private whenSaved(d: SharedDownload, seg: Segment): void {
    const key = this.groupKey(seg);
    d.saved.then(
      async (size) => {
        await audioStore.rememberRecent(key, seg.url, size);
        if (seg.startMs === null) await this.measureSpeech(seg.url);
      },
      () => undefined,
    );
  }

  /**
   * Loads a file into a deck and waits until it can seek. A file that isn't on
   * the device yet starts playing as soon as its first bytes arrive, while the
   * same download saves it, so a repeat needs no new download.
   */
  private async load(deck: Deck, seg: Segment, token: number): Promise<void> {
    const src = await audioStore.playable(seg.url);
    if (token !== this.token) return;
    if (src === seg.url && this.shouldSave(seg) && (await this.loadWhileSaving(deck, seg, token))) return;
    if (token !== this.token) return;
    this.setSource(deck, seg.url, src);
    await waitForMetadata(deck.el);
  }

  /** Plays a file from its download while it saves. False if it should just stream from its address. */
  private async loadWhileSaving(deck: Deck, seg: Segment, token: number, stale = () => token !== this.token): Promise<boolean> {
    const d = audioStore.download(seg.url);
    const release = d.hold();
    this.whenSaved(d, seg);
    const unsubscribe = seg.startMs !== null ? d.subscribe(() => this.showSaving(d.loaded, d.total, token)) : () => undefined;
    try {
      await d.ready;
    } catch {
      // Can't save (no CORS, no space, offline): stream instead. A real
      // network problem shows up when the file plays.
      unsubscribe();
      release();
      return false;
    }
    if (stale()) {
      unsubscribe();
      release();
      return true;
    }
    let stopFeed = () => {};
    const letGo = () => {
      unsubscribe();
      stopFeed();
      release();
      if (token === this.token) this.state.loadingText = null;
    };
    if (!this.canStream(d.type) || this.isHidden()) {
      // This browser can't play a download as it arrives, or the screen is
      // locked (see leaveStreams): play the address and let the download
      // save the file alongside.
      this.setSource(deck, seg.url, seg.url, letGo);
      await waitForMetadata(deck.el);
      return true;
    }
    const source = this.streamSource(d, () => {
      // The browser refused the bytes: play the file's own address from the same place.
      if (deck.url !== seg.url || deck.release !== letGo) return;
      deck.stopStream = null;
      void this.moveToFile(deck, seg.url);
    });
    stopFeed = source.stop;
    this.setSource(deck, seg.url, source.src, letGo, () => {
      stopFeed();
      stopFeed = () => {};
    });
    await waitForMetadata(deck.el, { reload: false });
    return true;
  }

  private trackSize(seg: Segment): number | null {
    return this.sizes.get(seg.url) ?? null;
  }

  private showSaving(loaded: number, total: number | null, token: number): void {
    // Only while waiting to start: once playing, saving goes on quietly.
    if (token !== this.token || this.state.status !== "loading") {
      if (token === this.token && this.state.loadingText) this.state.loadingText = null;
      return;
    }
    const mb = (n: number) => (n / (1024 * 1024)).toFixed(1);
    this.state.loadingText = total ? `Saving to this device, ${mb(loaded)} of ${mb(total)} MB` : `Saving to this device, ${mb(loaded)} MB`;
  }

  private async startSegment(prev: Segment | null, seg: Segment, token: number): Promise<void> {
    this.stopSpeaking();
    if (seg.intro === "name") return this.announce(seg, token);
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
      this.loadingIntro = seg.intro === "bismillah";
      try {
        await this.load(deck, seg, token);
      } catch (e) {
        // A Bismillah that won't load is left out; the surah still plays.
        if (seg.intro !== "bismillah" || token !== this.token) throw e;
        this.loadingIntro = false;
        await this.skipIntro(token);
        return;
      } finally {
        this.loadingIntro = false;
      }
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

  /**
   * Says the surah's name and Makki or Madani, then moves on to Bismillah or
   * the first verse. With the screen locked it is skipped: the element that
   * is playing has to move straight on, because phones may refuse to start
   * audio again once it has stopped.
   */
  private async announce(seg: Segment, token: number): Promise<void> {
    const a = announcement(Number(seg.verseKey.split(":")[0]));
    if (!a || this.isHidden()) {
      await this.skipIntro(token);
      return;
    }
    const speaking = (this.speaking = new AbortController());
    Object.assign(this.state, { status: "playing", loadingText: null, announcing: a.text });
    this.deck.el.pause();
    this.updateProgress();
    this.stopWatch();
    void this.prepareAhead(token);
    const voice = (this.voice = new AbortController());
    const stop = () => voice.abort();
    speaking.signal.addEventListener("abort", stop, { once: true });
    await this.speak(a, voice.signal).catch(() => undefined);
    if (this.voice === voice) this.voice = null;
    if (token !== this.token || speaking.signal.aborted || this.speaking !== speaking) return;
    this.speaking = null;
    this.state.announcing = null;
    await this.skipIntro(token);
  }

  /** Moves on from part of the intro to what follows it. */
  private async skipIntro(token: number): Promise<void> {
    const prev = this.segment;
    const next = nextPosition(this.pos, this.pass.length, this.repeat.rangeRepeat);
    if (token !== this.token) return;
    if (!next) {
      this.deck.el.pause();
      this.state.status = "ended";
      return;
    }
    this.pos = next;
    await this.startSegment(prev, this.segment!, token);
  }

  private stopSpeaking(): void {
    this.speaking?.abort();
    this.speaking = null;
    if (this.state.announcing) this.state.announcing = null;
  }

  private afterStart(token: number): void {
    this.state.status = "playing";
    this.state.loadingText = null;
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
      if (!s.url) continue;
      // Another file, or the same verse file again (a repeat plays from the
      // other element instead of seeking back). Whole-surah files repeat by
      // seeking, so they aren't loaded twice.
      if (s.url !== cur.url || s.startMs === null) return s;
    }
    return null;
  }

  /** Loads the next file into the idle element, set to where it starts, and fetches a few more verse files. */
  private async prepareAhead(token: number): Promise<void> {
    this.fetchAhead();
    this.preparing?.abort();
    const preparing = (this.preparing = new AbortController());
    const seg = this.nextToPrepare();
    const other = this.other;
    if (!seg) return;
    // A newer play, switch or preparation makes this one stale.
    const stale = () => token !== this.token || this.other !== other || preparing.signal.aborted;
    try {
      if (seg.startMs === null && this.shouldSave(seg)) {
        // A verse file: wait until it is saved and measured, so the idle
        // element can wait already set to where the voice starts.
        const key = this.groupKey(seg);
        const size = await audioStore.fetchToCache(seg.url, { signal: preparing.signal }).catch(() => 0);
        if (size) {
          await audioStore.rememberRecent(key, seg.url, size);
          await this.measureSpeech(seg.url);
        }
      }
      if (stale()) return;
      if (other.url !== seg.url) {
        const src = await audioStore.playable(seg.url);
        if (stale()) return;
        if (src !== seg.url || !this.shouldSave(seg) || !(await this.loadWhileSaving(other, seg, token, stale))) {
          if (stale()) return;
          this.setSource(other, seg.url, src);
          await waitForMetadata(other.el);
        }
        if (stale()) return;
      }
      const startMs = this.startMsOf(seg);
      if (Math.abs(other.el.currentTime * 1000 - startMs) > 40) other.el.currentTime = startMs / 1000;
    } catch {
      // Preloading is best effort.
    }
  }

  /** The next few verse files in play order (after the current one), not yet on the device. */
  private filesAhead(): Segment[] {
    const cur = this.segment;
    if (!cur || !this.keepRecent()) return [];
    const found = new Map<string, Segment>();
    let pos: Position | null = this.pos;
    for (let steps = 0; steps < this.pass.length && found.size < PREFETCH_AHEAD; steps++) {
      pos = nextPosition(pos, this.pass.length, this.repeat.rangeRepeat);
      if (!pos) break;
      const s = this.pass[pos.index]!;
      if (!s.url || s.startMs !== null || s.url === cur.url || found.has(s.url)) continue;
      if (audioStore.has(s.url) || !this.shouldSave(s)) continue;
      found.set(s.url, s);
    }
    return [...found.values()];
  }

  /**
   * Keeps the next few verse files downloading and saving, all at once, so
   * the coming verses don't wait for the network. Files that are no longer
   * coming up (after a jump or a new passage) are let go, which cancels their
   * download if nothing else needs it.
   */
  private fetchAhead(): void {
    const wanted = this.filesAhead();
    const urls = new Set(wanted.map((s) => s.url));
    for (const [url, release] of this.ahead) {
      if (!urls.has(url)) {
        release();
        this.ahead.delete(url);
      }
    }
    for (const seg of wanted) {
      if (this.ahead.has(seg.url)) continue;
      const d = audioStore.download(seg.url);
      const release = d.hold();
      this.ahead.set(seg.url, release);
      this.whenSaved(d, seg);
      const done = () => {
        if (this.ahead.get(seg.url) === release) this.ahead.delete(seg.url);
        release();
      };
      d.saved.then(done, done);
    }
  }

  /** Lets go of every file being fetched ahead. */
  private stopFetchingAhead(): void {
    this.preparing?.abort();
    this.preparing = null;
    for (const release of this.ahead.values()) release();
    this.ahead.clear();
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
    if (!seg || !seg.url || this.state.status !== "playing" || this.advancing) return;
    const endMs = this.endMsOf(seg);
    if (endMs === null) return;
    const el = this.deck.el;
    if (el.currentTime * 1000 >= endMs - END_EARLY_MS) void this.advance();
  }

  private onEnded(el: HTMLAudioElement): void {
    if (el !== this.deck.el || this.state.status === "idle" || this.state.announcing) return;
    void this.advance();
  }

  private onError(el: HTMLAudioElement): void {
    if (el !== this.deck.el || !el.getAttribute("src") || this.state.status === "idle") return;
    if (this.segment?.intro === "bismillah") {
      // While loading, the load itself skips it.
      if (!this.loadingIntro && !this.advancing) void this.advance();
      return;
    }
    this.fail("Couldn't play this recitation. Check your connection and try again.");
  }

  private onPauseEvent(el: HTMLAudioElement): void {
    // A pause from the lock screen or headphones.
    if (el === this.deck.el && this.state.status === "playing" && !this.advancing && !el.ended && !this.state.announcing) {
      this.state.status = "paused";
      this.stopWatch();
      this.updatePlaybackState();
    }
  }

  private onPlayEvent(el: HTMLAudioElement): void {
    if (el === this.deck.el && this.state.status === "paused" && this.segment?.url) {
      this.state.status = "playing";
      this.startWatch();
      this.updatePlaybackState();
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
      this.stopSpeaking();
      el.pause();
      this.state.status = "paused";
      this.stopWatch();
      this.updatePlaybackState();
    } else if (this.state.status === "paused" && this.segment?.intro === "name") {
      // Paused while the name was being said: say it again.
      void this.startSegment(null, this.segment, this.token);
    } else if (this.state.status === "paused") {
      el.playbackRate = this.state.rate;
      el.play().then(
        () => {
          this.state.status = "playing";
          this.startWatch();
          this.updatePlaybackState();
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
      if (s.intro) {
        single.push(s);
        continue;
      }
      if (s.verseIndex === last) continue;
      last = s.verseIndex;
      for (let r = 1; r <= verseRepeat; r++) single.push({ ...s, repeat: r });
    }
    this.pass = single;
    const idx = seg.intro
      ? single.findIndex((s) => s.verseIndex === seg.verseIndex && s.intro === seg.intro)
      : single.findIndex((s) => !s.intro && s.verseIndex === seg.verseIndex && s.repeat === Math.min(seg.repeat, verseRepeat));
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
    this.stopSpeaking();
    this.stopWatch();
    this.stopFetchingAhead();
    for (const d of this.decks) {
      d.el.pause();
      d.release?.();
      d.release = null;
      d.stopStream = null;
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

  /** Tells the lock screen whether it is playing or paused. */
  private updatePlaybackState(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = this.state.status === "paused" ? "paused" : "playing";
  }

  private updateMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const p = this.state.progress;
    navigator.mediaSession.playbackState = this.state.status === "paused" ? "paused" : "playing";
    navigator.mediaSession.metadata = new MediaMetadata({
      title: !p ? this.state.label : p.intro === "name" ? `${this.state.label}, introduction` : p.intro === "bismillah" ? `${this.state.label}, Bismillah` : `${this.state.label}, verse ${p.verseKey}`,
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

let silentLoop: string | null | undefined;

/** A 10-second silent WAV (8 kHz, 8-bit, mono), made once in the page. */
function silentLoopUrl(): string | null {
  if (silentLoop !== undefined) return silentLoop;
  silentLoop = null;
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function" || typeof Blob === "undefined") return null;
  const rate = 8000;
  const samples = rate * 10;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true); // bytes per second
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit silence is the middle value
  silentLoop = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
  return silentLoop;
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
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

/** Waits for the file's length and format. `reload: false` for a MediaSource, which must not be loaded again. */
function waitForMetadata(el: HTMLAudioElement, { timeoutMs = 30_000, reload = true }: { timeoutMs?: number; reload?: boolean } = {}): Promise<void> {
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
    if (reload) el.load();
  });
}
