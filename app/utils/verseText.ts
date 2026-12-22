import type { Verse, Word } from "#shared/lib/quran/types";
import type { Settings } from "#shared/lib/store/settings";

export function wordText(word: Word, script: Settings["script"]): string {
  if (script === "indopak") return word.text_indopak ?? word.text_uthmani ?? "";
  return word.text_uthmani ?? "";
}

export function verseArabicText(verse: Verse, script: Settings["script"]): string {
  if (script === "indopak" && verse.text_indopak) return verse.text_indopak;
  if (verse.text_uthmani) return verse.text_uthmani;
  return (verse.words ?? []).filter((w) => w.char_type_name === "word").map((w) => w.text_uthmani ?? "").join(" ");
}

export function tooltipFor(word: Word, mode: Settings["wordTooltip"]): string | null {
  const tr = word.translation?.text ?? "";
  const tl = word.transliteration?.text ?? "";
  if (mode === "translation") return tr || null;
  if (mode === "transliteration") return tl || null;
  if (mode === "both") return [tl, tr].filter(Boolean).join(" · ") || null;
  return null;
}

export function chapterOf(verseKey: string): number {
  return Number(verseKey.split(":")[0]);
}
