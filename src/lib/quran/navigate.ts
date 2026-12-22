import type { Chapter } from "./types";
import { parseIntInRange, parseVerseKey } from "./verseKey";
import { TOTAL_JUZ, TOTAL_PAGES } from "./constants";

export interface NavResult {
  kind: "surah" | "verse" | "juz" | "page";
  label: string;
  href: string;
}

/** Lowercase, drop diacritics and punctuation, and drop a leading "al-" style article. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['`\u2018\u2019\u02bf\u02be]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(al|an|ar|as|ash|at|ad|adh|az|az|ath)\s+/, "")
    .replace(/\s+/g, "");
}

/** Arabic text without harakat, tatweel or spaces, for loose name matching. */
function stripArabicMarks(s: string): string {
  return s.replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640\s]/g, "").replace(/[إأآٱ]/g, "ا");
}

export function verseHref(chapter: number, verse: number): string {
  return `/surah/${chapter}?verse=${verse}`;
}

/**
 * Turns what someone typed into places to go: "2:255", "36", "juz 30",
 * "page 1", or a surah name in English or Arabic. Free-text search of the
 * Quran itself is handled by the search page.
 */
export function quickNavigate(query: string, chapters: readonly Chapter[], limit = 6): NavResult[] {
  const q = query.trim();
  if (!q) return [];
  const results: NavResult[] = [];

  const ref = parseVerseKey(q);
  if (ref) {
    const ch = chapters.find((c) => c.id === ref.chapter);
    results.push({
      kind: "verse",
      label: `${ch ? ch.name_simple : `Surah ${ref.chapter}`} ${ref.chapter}:${ref.verse}`,
      href: verseHref(ref.chapter, ref.verse),
    });
  }

  const juz = /^(?:juz|para|parah|part)\s*(\d{1,2})$/i.exec(q);
  if (juz) {
    const n = parseIntInRange(juz[1], 1, TOTAL_JUZ);
    if (n) results.push({ kind: "juz", label: `Juz ${n}`, href: `/juz/${n}` });
  }

  const page = /^(?:page|p|pg)\.?\s*(\d{1,3})$/i.exec(q);
  if (page) {
    const n = parseIntInRange(page[1], 1, TOTAL_PAGES);
    if (n) results.push({ kind: "page", label: `Page ${n}`, href: `/page/${n}` });
  }

  if (/^\d{1,3}$/.test(q)) {
    const ch = chapters.find((c) => c.id === Number(q));
    if (ch) results.push({ kind: "surah", label: `${ch.id}. ${ch.name_simple}`, href: `/surah/${ch.id}` });
  }

  const nq = normalizeName(q);
  const latin = nq.length >= 2 && !/^\d+$/.test(nq);
  const arabic = /[\u0600-\u06ff]/.test(q) ? stripArabicMarks(q) : "";
  if (latin || arabic) {
    const scored: { ch: Chapter; score: number }[] = [];
    for (const ch of chapters) {
      let score = 0;
      if (latin) {
        const names = [ch.name_simple, ch.name_complex, ch.translated_name?.name ?? ""].map(normalizeName);
        if (names.some((n) => n === nq)) score = 3;
        else if (names.some((n) => n.startsWith(nq))) score = 2;
        else if (names.some((n) => n.includes(nq))) score = 1;
      }
      if (arabic && ch.name_arabic) {
        const name = stripArabicMarks(ch.name_arabic);
        if (name === arabic) score = Math.max(score, 3);
        else if (arabic.length >= 2 && name.includes(arabic)) score = Math.max(score, 1);
      }
      if (score) scored.push({ ch, score });
    }
    scored.sort((a, b) => b.score - a.score || a.ch.id - b.ch.id);
    for (const { ch } of scored) {
      if (!results.some((r) => r.href === `/surah/${ch.id}`)) {
        results.push({ kind: "surah", label: `${ch.id}. ${ch.name_simple} (${ch.translated_name?.name ?? ""})`, href: `/surah/${ch.id}` });
      }
    }
  }
  return results.slice(0, limit);
}
