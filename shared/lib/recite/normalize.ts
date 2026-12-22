// Arabic text cleanup for comparing a recitation with the Quran text.
//
// The Quran text is in Uthmani script; the speech model writes plain Arabic
// that may or may not carry tashkeel. Both sides are reduced to bare letters
// so tashkeel, hamza seats and Uthmani spelling don't count as mistakes.

/** Tashkeel, Quranic annotation marks, waqf signs and small letters (dropped in the plain form). */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/gu;
const LETTERS_ONLY = /[^\u0621-\u064A]/gu;

const LETTER_MAP: Record<string, string> = {
  "\u0671": "\u0627", // alef wasla
  "\u0622": "\u0627", // alef madda
  "\u0623": "\u0627", // alef hamza above
  "\u0625": "\u0627", // alef hamza below
  "\u0672": "\u0627",
  "\u0673": "\u0627",
  "\u0649": "\u064A", // alef maqsura -> ya
  "\u06CC": "\u064A", // farsi yeh
  "\u06D2": "\u064A",
  "\u0629": "\u0647", // ta marbuta -> ha
  "\u0624": "\u0648", // waw hamza
  "\u0626": "\u064A", // ya hamza
  "\u06A9": "\u0643", // keheh
  "\u0621": "", // lone hamza
  "\u0640": "", // tatweel
};

function mapLetters(s: string): string {
  let out = "";
  for (const ch of s) out += ch in LETTER_MAP ? LETTER_MAP[ch] : ch;
  return out;
}

/** Bare letters: no tashkeel, one form of alif, ya and ha. */
export function normalizeArabic(text: string): string {
  return mapLetters(text.normalize("NFC").replace(MARKS, "")).replace(LETTERS_ONLY, "");
}

/**
 * The ways one Uthmani word may be written in plain Arabic. Uthmani writes some
 * long vowels with small letters (ٱلرَّحْمَٰنِ, إِبْرَٰهِـۧمَ, ٱلصَّلَوٰةَ): plain spelling
 * sometimes drops them and sometimes writes them out in full.
 */
export function wordForms(uthmani: string): string[] {
  const plain = normalizeArabic(uthmani);
  const full = normalizeArabic(
    uthmani
      .normalize("NFC")
      .replace(/[\u0648\u0649\u064A]\u0670/gu, "\u0627") // waw/ya carrying a small alif read as alif
      .replace(/\u0670/gu, "\u0627")
      .replace(/\u06E5/gu, "\u0648")
      .replace(/\u06E6|\u06E7/gu, "\u064A"),
  );
  return plain === full ? [plain] : [plain, full];
}

/** Splits recognised text into words. */
export function splitWords(text: string): string[] {
  return text
    .split(/[\s\u060C\u061B\u061F.,!?:;()[\]"'«»-]+/u)
    .map(normalizeArabic)
    .filter((w) => w.length > 0);
}

/** Levenshtein distance over code points. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const x = [...a];
  const y = [...b];
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length]!;
}

/** 1 for the same word, 0 for nothing in common. */
export function similarity(a: string, b: string): number {
  const len = Math.max([...a].length, [...b].length);
  return len === 0 ? 1 : 1 - editDistance(a, b) / len;
}

/** Names of the disjoined letters (الٓمٓ is read alif lam mim). */
const LETTER_NAMES: Record<string, string> = {
  "\u0627": "الف",
  "\u0644": "لام",
  "\u0645": "ميم",
  "\u0631": "را",
  "\u0635": "صاد",
  "\u0643": "كاف",
  "\u0647": "ها",
  "\u064A": "يا",
  "\u0639": "عين",
  "\u0637": "طا",
  "\u0633": "سين",
  "\u062D": "حا",
  "\u0642": "قاف",
  "\u0646": "نون",
};

/** Verses that open with disjoined letters, and which word. */
const MUQATTAAT = new Set([
  "2:1", "3:1", "7:1", "10:1", "11:1", "12:1", "13:1", "14:1", "15:1", "19:1", "20:1", "26:1", "27:1", "28:1",
  "29:1", "30:1", "31:1", "32:1", "36:1", "38:1", "40:1", "41:1", "42:1", "42:2", "43:1", "44:1", "45:1", "46:1",
  "50:1", "68:1",
]);

export function isDisjoinedLetters(verseKey: string, position: number): boolean {
  return position === 1 && MUQATTAAT.has(verseKey);
}

/** "الم" read aloud: "الفلامميم" (letter names joined, to compare with joined heard words). */
export function spokenLetters(letters: string): string {
  return [...normalizeArabic(letters)].map((c) => LETTER_NAMES[c] ?? c).join("");
}

/** A'udhu billah and the Basmala, which people say before reciting. */
export const OPENINGS: string[][] = [
  splitWords("أعوذ بالله من الشيطان الرجيم"),
  splitWords("بسم الله الرحمن الرحيم"),
];
