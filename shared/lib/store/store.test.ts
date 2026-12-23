import { describe, expect, it, vi } from "vitest";
import { createLocalStore } from "./localStore";
import { DEFAULT_SETTINGS, sanitizeSettings } from "./settings";
import { sanitizeReadingState, setLastRead, toggleBookmark, EMPTY_READING_STATE } from "./bookmarks";

describe("sanitizeSettings", () => {
  it("returns defaults for junk", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings("x")).toEqual(DEFAULT_SETTINGS);
  });
  it("keeps valid values and replaces invalid ones", () => {
    const s = sanitizeSettings({
      theme: "dark", script: "comic-sans", arabicFontSize: 11, translationIds: [20, 20, -1, "x", 131], playbackRate: 3,
      verseRepeat: 5, wordByWordInline: { translation: true, transliteration: "yes" },
    });
    expect(s.theme).toBe("dark");
    expect(s.script).toBe("uthmani");
    expect(s.arabicFontSize).toBe(DEFAULT_SETTINGS.arabicFontSize);
    expect(s.translationIds).toEqual([20, 131]);
    expect(s.playbackRate).toBe(1);
    expect(s.verseRepeat).toBe(5);
    expect(s.wordByWordInline).toEqual({ translation: true, transliteration: false });
  });
  it("moves a saved Quran.com recitation id to a reciter key", () => {
    expect(sanitizeSettings({ recitationId: 9 }).reciterKey).toBe("qa:9");
    expect(sanitizeSettings({ reciterKey: "in:ar.husary", recitationId: 9 }).reciterKey).toBe("in:ar.husary");
    expect(sanitizeSettings({ reciterKey: "../x" }).reciterKey).toBe(DEFAULT_SETTINGS.reciterKey);
  });
  it("keeps recite-from-memory choices and fixes bad ones", () => {
    const s = sanitizeSettings({ reciteSound: false, reciteVibrate: "no", reciteStrictness: "strict", reciteShowWords: false, reciteServer: false });
    expect(s).toMatchObject({ reciteSound: false, reciteVibrate: true, reciteStrictness: "strict", reciteShowWords: false, reciteServer: false });
    expect(sanitizeSettings({}).reciteServer).toBe(true);
    expect(sanitizeSettings({ reciteStrictness: "harsh" }).reciteStrictness).toBe("lenient");
  });
  it("keeps the surah intro choices, on for listening and off for repeating by default", () => {
    expect(sanitizeSettings({}).surahIntro).toEqual({ listen: { name: true, bismillah: true }, repeat: { name: false, bismillah: false } });
    const s = sanitizeSettings({ surahIntro: { listen: { name: false, bismillah: "yes" }, repeat: { bismillah: true } } });
    expect(s.surahIntro).toEqual({ listen: { name: false, bismillah: true }, repeat: { name: false, bismillah: true } });
    expect(sanitizeSettings({ surahIntro: "on" }).surahIntro).toEqual(DEFAULT_SETTINGS.surahIntro);
  });
  it("allows repeating the selection until stopped", () => {
    expect(sanitizeSettings({ rangeRepeat: 0 }).rangeRepeat).toBe(0);
    expect(sanitizeSettings({ verseRepeat: 0 }).verseRepeat).toBe(1);
  });
  it("caps translations at five", () => {
    expect(sanitizeSettings({ translationIds: [1, 2, 3, 4, 5, 6, 7] }).translationIds).toHaveLength(5);
  });
});

describe("reading state", () => {
  it("toggles bookmarks and rejects bad keys", () => {
    let s = toggleBookmark(EMPTY_READING_STATE, "2:255", 10);
    expect(s.bookmarks).toEqual([{ verseKey: "2:255", createdAt: 10 }]);
    s = toggleBookmark(s, "1:8");
    expect(s.bookmarks).toHaveLength(1);
    s = toggleBookmark(s, "2:255");
    expect(s.bookmarks).toEqual([]);
  });
  it("records the last verse read", () => {
    const s = setLastRead(EMPTY_READING_STATE, "36:1", 5);
    expect(s.lastRead).toEqual({ verseKey: "36:1", at: 5 });
    expect(setLastRead(s, "36:1", 9)).toBe(s);
    expect(setLastRead(s, "nope")).toBe(s);
  });
  it("cleans stored data", () => {
    const s = sanitizeReadingState({
      bookmarks: [{ verseKey: "1:1", createdAt: 1 }, { verseKey: "1:1", createdAt: 2 }, { verseKey: "<script>" }, null],
      lastRead: { verseKey: "999:1" },
    });
    expect(s).toEqual({ bookmarks: [{ verseKey: "1:1", createdAt: 1 }], lastRead: null });
  });
});

describe("createLocalStore", () => {
  it("persists, sanitizes and notifies", () => {
    const store = createLocalStore("test:key", { n: 0 }, (raw) => ({ n: typeof (raw as { n?: unknown })?.n === "number" ? (raw as { n: number }).n : 0 }));
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set((p) => ({ n: p.n + 1 }));
    expect(store.get()).toEqual({ n: 1 });
    expect(JSON.parse(window.localStorage.getItem("test:key")!)).toEqual({ n: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.set({ n: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it("survives corrupt storage", () => {
    window.localStorage.setItem("test:bad", "{not json");
    const store = createLocalStore("test:bad", { ok: true }, (r) => r as { ok: boolean });
    expect(store.get()).toEqual({ ok: true });
  });
  it("picks up changes from other tabs", () => {
    const store = createLocalStore("test:tabs", { n: 0 }, (r) => r as { n: number });
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.get()).toEqual({ n: 0 });
    window.localStorage.setItem("test:tabs", JSON.stringify({ n: 7 }));
    window.dispatchEvent(new StorageEvent("storage", { key: "test:tabs" }));
    expect(listener).toHaveBeenCalled();
    expect(store.get()).toEqual({ n: 7 });
  });
});
