import { createLocalStore } from "./localStore";
import { parseVerseKey } from "../quran/verseKey";

export interface Bookmark {
  verseKey: string;
  createdAt: number;
}

export interface LastRead {
  verseKey: string;
  at: number;
}

export interface ReadingState {
  bookmarks: Bookmark[];
  lastRead: LastRead | null;
}

export const EMPTY_READING_STATE: ReadingState = { bookmarks: [], lastRead: null };
const MAX_BOOKMARKS = 1000;

export function sanitizeReadingState(raw: unknown): ReadingState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const bookmarks: Bookmark[] = [];
  if (Array.isArray(r.bookmarks)) {
    for (const b of r.bookmarks) {
      if (typeof b !== "object" || b === null) continue;
      const { verseKey, createdAt } = b as Record<string, unknown>;
      if (typeof verseKey !== "string" || !parseVerseKey(verseKey) || seen.has(verseKey)) continue;
      seen.add(verseKey);
      bookmarks.push({ verseKey, createdAt: typeof createdAt === "number" ? createdAt : 0 });
      if (bookmarks.length >= MAX_BOOKMARKS) break;
    }
  }
  let lastRead: LastRead | null = null;
  if (typeof r.lastRead === "object" && r.lastRead !== null) {
    const { verseKey, at } = r.lastRead as Record<string, unknown>;
    if (typeof verseKey === "string" && parseVerseKey(verseKey)) lastRead = { verseKey, at: typeof at === "number" ? at : 0 };
  }
  return { bookmarks, lastRead };
}

export function toggleBookmark(state: ReadingState, verseKey: string, now = Date.now()): ReadingState {
  if (!parseVerseKey(verseKey)) return state;
  const exists = state.bookmarks.some((b) => b.verseKey === verseKey);
  return {
    ...state,
    bookmarks: exists
      ? state.bookmarks.filter((b) => b.verseKey !== verseKey)
      : [{ verseKey, createdAt: now }, ...state.bookmarks],
  };
}

export function setLastRead(state: ReadingState, verseKey: string, now = Date.now()): ReadingState {
  if (!parseVerseKey(verseKey) || state.lastRead?.verseKey === verseKey) return state;
  return { ...state, lastRead: { verseKey, at: now } };
}

export const READING_KEY = "hifz-quraan:reading:v1";
export const readingStore = createLocalStore<ReadingState>(READING_KEY, EMPTY_READING_STATE, sanitizeReadingState);
