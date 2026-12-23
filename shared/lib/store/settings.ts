import { createLocalStore } from "./localStore";
import { DEFAULT_TAFSIR_ID, DEFAULT_TRANSLATION_ID } from "../quran/constants";
import { DEFAULT_RECITER_KEY, parseReciterKey } from "../audio/reciters";
import type { ArabicScript } from "../quran/types";
import { DEFAULT_INTRO, type IntroOptions, type IntroSettings } from "../audio/intro";

export type Theme = "light" | "sepia" | "dark" | "system";
export type ReadingMode = "translation" | "reading";
export type WordTooltip = "none" | "translation" | "transliteration" | "both";
export type ReciteStrictness = "lenient" | "strict";

export interface Settings {
  theme: Theme;
  readingMode: ReadingMode;
  script: ArabicScript;
  arabicFontSize: number; // 1..10
  translationFontSize: number; // 1..10
  translationIds: number[];
  showTransliteration: boolean;
  wordByWordInline: { translation: boolean; transliteration: boolean };
  wordTooltip: WordTooltip;
  /** "qa:7", "qc:12" or "in:ar.alafasy" (see lib/audio/reciters.ts). */
  reciterKey: string;
  playbackRate: number;
  verseRepeat: number;
  /** Passes over the selection; 0 means repeat until stopped. */
  rangeRepeat: number;
  /** Keep the last few recitations played on this device. */
  keepRecent: boolean;
  /**
   * Before a surah played from its first verse: its name and Makki or Madani,
   * and Bismillah. One choice for normal listening, one for repeating.
   */
  surahIntro: IntroSettings;
  autoScroll: boolean;
  tafsirId: number;
  /** Recite from memory: short sound on a mistake. */
  reciteSound: boolean;
  /** Recite from memory: buzz on a mistake. */
  reciteVibrate: boolean;
  /** Recite from memory: forgive small slips within a word, or not. */
  reciteStrictness: ReciteStrictness;
  /** Recite from memory: show each word as it is recited (off: only mistakes show). */
  reciteShowWords: boolean;
  /** Recite from memory: check each finished phrase again on the app's speech server. */
  reciteServer: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  readingMode: "translation",
  script: "uthmani",
  arabicFontSize: 4,
  translationFontSize: 3,
  translationIds: [DEFAULT_TRANSLATION_ID],
  showTransliteration: false,
  wordByWordInline: { translation: false, transliteration: false },
  wordTooltip: "translation",
  reciterKey: DEFAULT_RECITER_KEY,
  playbackRate: 1,
  verseRepeat: 1,
  rangeRepeat: 1,
  keepRecent: true,
  surahIntro: DEFAULT_INTRO,
  autoScroll: true,
  tafsirId: DEFAULT_TAFSIR_ID,
  reciteSound: true,
  reciteVibrate: true,
  reciteStrictness: "lenient",
  reciteShowWords: true,
  reciteServer: true,
};

const THEMES: readonly Theme[] = ["light", "sepia", "dark", "system"];
const MODES: readonly ReadingMode[] = ["translation", "reading"];
const SCRIPTS: readonly ArabicScript[] = ["uthmani", "indopak", "tajweed"];
const TOOLTIPS: readonly WordTooltip[] = ["none", "translation", "transliteration", "both"];
const STRICTNESS: readonly ReciteStrictness[] = ["lenient", "strict"];
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function positiveId(value: unknown, fallback: number): number {
  return intIn(value, 1, 100000, fallback);
}

function introOptions(value: unknown, fallback: IntroOptions): IntroOptions {
  const r = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return {
    name: typeof r.name === "boolean" ? r.name : fallback.name,
    bismillah: typeof r.bismillah === "boolean" ? r.bismillah : fallback.bismillah,
  };
}

function introSettings(value: unknown): IntroSettings {
  const r = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return { listen: introOptions(r.listen, DEFAULT_INTRO.listen), repeat: introOptions(r.repeat, DEFAULT_INTRO.repeat) };
}

/** Settings saved by the first version stored a Quran.com recitation id. */
function reciterKeyFrom(r: Record<string, unknown>, fallback: string): string {
  if (parseReciterKey(r.reciterKey)) return r.reciterKey as string;
  const legacy = intIn(r.recitationId, 1, 100000, 0);
  return legacy ? `qa:${legacy}` : fallback;
}

/** Accepts anything read from storage and returns valid settings, keeping what's valid. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const ids = Array.isArray(r.translationIds)
    ? [...new Set(r.translationIds.filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x > 0))].slice(0, 5)
    : d.translationIds;
  const wbw = (typeof r.wordByWordInline === "object" && r.wordByWordInline !== null ? r.wordByWordInline : {}) as Record<string, unknown>;
  return {
    theme: oneOf(r.theme, THEMES, d.theme),
    readingMode: oneOf(r.readingMode, MODES, d.readingMode),
    script: oneOf(r.script, SCRIPTS, d.script),
    arabicFontSize: intIn(r.arabicFontSize, 1, 10, d.arabicFontSize),
    translationFontSize: intIn(r.translationFontSize, 1, 10, d.translationFontSize),
    translationIds: ids,
    showTransliteration: typeof r.showTransliteration === "boolean" ? r.showTransliteration : d.showTransliteration,
    wordByWordInline: {
      translation: typeof wbw.translation === "boolean" ? wbw.translation : d.wordByWordInline.translation,
      transliteration: typeof wbw.transliteration === "boolean" ? wbw.transliteration : d.wordByWordInline.transliteration,
    },
    wordTooltip: oneOf(r.wordTooltip, TOOLTIPS, d.wordTooltip),
    reciterKey: reciterKeyFrom(r, d.reciterKey),
    playbackRate: oneOf(r.playbackRate, PLAYBACK_RATES as readonly number[], d.playbackRate),
    verseRepeat: intIn(r.verseRepeat, 1, 50, d.verseRepeat),
    rangeRepeat: intIn(r.rangeRepeat, 0, 50, d.rangeRepeat),
    keepRecent: typeof r.keepRecent === "boolean" ? r.keepRecent : d.keepRecent,
    surahIntro: introSettings(r.surahIntro),
    autoScroll: typeof r.autoScroll === "boolean" ? r.autoScroll : d.autoScroll,
    tafsirId: positiveId(r.tafsirId, d.tafsirId),
    reciteSound: typeof r.reciteSound === "boolean" ? r.reciteSound : d.reciteSound,
    reciteVibrate: typeof r.reciteVibrate === "boolean" ? r.reciteVibrate : d.reciteVibrate,
    reciteStrictness: oneOf(r.reciteStrictness, STRICTNESS, d.reciteStrictness),
    reciteShowWords: typeof r.reciteShowWords === "boolean" ? r.reciteShowWords : d.reciteShowWords,
    reciteServer: typeof r.reciteServer === "boolean" ? r.reciteServer : d.reciteServer,
  };
}

export const SETTINGS_KEY = "hifz-quraan:settings:v1";
export const settingsStore = createLocalStore<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS, sanitizeSettings);

/** CSS font sizes for the 1..10 scale. */
export function arabicFontRem(step: number): number {
  return [1.4, 1.6, 1.8, 2.0, 2.3, 2.6, 3.0, 3.4, 3.9, 4.5][Math.min(10, Math.max(1, step)) - 1]!;
}

export function translationFontRem(step: number): number {
  return [0.85, 0.95, 1.05, 1.15, 1.3, 1.45, 1.6, 1.8, 2.0, 2.3][Math.min(10, Math.max(1, step)) - 1]!;
}
