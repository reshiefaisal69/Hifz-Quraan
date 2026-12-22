import type { Chapter, Verse } from "../../shared/lib/quran/types";

export const chapters: Chapter[] = [
  {
    id: 1, revelation_place: "makkah", revelation_order: 5, bismillah_pre: false, name_simple: "Al-Fatihah",
    name_complex: "Al-Fātiĥah", name_arabic: "الفاتحة", verses_count: 7, pages: [1, 1],
    translated_name: { name: "The Opener", language_name: "english" },
  },
  {
    id: 2, revelation_place: "madinah", revelation_order: 87, bismillah_pre: true, name_simple: "Al-Baqarah",
    name_complex: "Al-Baqarah", name_arabic: "البقرة", verses_count: 286, pages: [2, 49],
    translated_name: { name: "The Cow", language_name: "english" },
  },
  {
    id: 36, revelation_place: "makkah", revelation_order: 41, bismillah_pre: true, name_simple: "Ya-Sin",
    name_complex: "Yā-Sīn", name_arabic: "يس", verses_count: 83, pages: [440, 445],
    translated_name: { name: "Ya Sin", language_name: "english" },
  },
  {
    id: 112, revelation_place: "makkah", revelation_order: 22, bismillah_pre: true, name_simple: "Al-Ikhlas",
    name_complex: "Al-'Ikhlāş", name_arabic: "الإخلاص", verses_count: 4, pages: [604, 604],
    translated_name: { name: "The Sincerity", language_name: "english" },
  },
];

export function makeVerse(chapter: number, n: number, extra: Partial<Verse> = {}): Verse {
  return {
    id: chapter * 1000 + n,
    verse_number: n,
    verse_key: `${chapter}:${n}`,
    juz_number: 1,
    hizb_number: 1,
    rub_el_hizb_number: 1,
    page_number: 1,
    text_uthmani: `آية ${n}`,
    text_indopak: `آیت ${n}`,
    text_uthmani_tajweed: `<tajweed class=ham_wasl>ٱ</tajweed>آية ${n}<span class=end>${n}</span>`,
    words: [
      {
        id: n * 10 + 1, position: 1, audio_url: `wbw/${chapter}_${n}_1.mp3`, char_type_name: "word",
        text_uthmani: "بِسْمِ", text_indopak: "بِسۡمِ",
        translation: { text: "In (the) name", language_name: "english" },
        transliteration: { text: "bis'mi", language_name: "english" },
      },
      {
        id: n * 10 + 2, position: 2, audio_url: null, char_type_name: "end", text_uthmani: `${n}`, text_indopak: `${n}`,
        translation: { text: `(${n})` }, transliteration: { text: null },
      },
    ],
    translations: [
      { resource_id: 131, resource_name: "Dr. Mustafa Khattab", text: `Translation of ${chapter}:${n}<sup foot_note=99${n}>1</sup>` },
    ],
    ...extra,
  };
}
