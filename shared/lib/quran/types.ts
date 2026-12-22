// Shapes returned by the Quran Foundation Content API v4 (and the legacy
// api.quran.com v4 API, which uses the same shapes). Only the fields this app
// reads are listed.

export interface TranslatedName {
  name: string;
  language_name: string;
}

export interface Chapter {
  id: number;
  revelation_place: "makkah" | "madinah" | string;
  revelation_order: number;
  bismillah_pre: boolean;
  name_simple: string;
  name_complex: string;
  name_arabic: string;
  verses_count: number;
  pages: [number, number] | number[];
  translated_name: TranslatedName;
}

export interface ChapterInfo {
  id: number;
  chapter_id: number;
  language_name: string;
  short_text: string;
  source: string;
  text: string;
}

export interface WordText {
  text: string | null;
  language_name?: string;
}

export interface Word {
  id: number;
  position: number;
  audio_url: string | null;
  char_type_name: "word" | "end" | "pause" | "sajdah" | "rub-el-hizb" | string;
  text_uthmani?: string;
  text_indopak?: string;
  text_indopak_nastaleeq?: string | null;
  page_number?: number;
  line_number?: number;
  translation?: WordText;
  transliteration?: WordText;
}

export interface VerseTranslation {
  id?: number;
  resource_id: number;
  resource_name?: string;
  text: string;
}

export interface Verse {
  id: number;
  verse_number: number;
  verse_key: string;
  chapter_id?: number;
  juz_number: number;
  hizb_number: number;
  rub_el_hizb_number: number;
  page_number: number;
  sajdah_number?: number | null;
  text_uthmani?: string;
  text_indopak?: string;
  text_indopak_nastaleeq?: string | null;
  text_uthmani_tajweed?: string;
  words?: Word[];
  translations?: VerseTranslation[];
}

export interface Pagination {
  per_page: number;
  current_page: number;
  next_page: number | null;
  total_pages: number;
  total_records: number;
}

export interface VersesResponse {
  verses: Verse[];
  pagination: Pagination;
}

export interface TranslationResource {
  id: number;
  name: string;
  author_name: string;
  slug?: string;
  language_name: string;
  translated_name?: TranslatedName;
}

export interface TafsirResource {
  id: number;
  name: string;
  author_name: string;
  slug?: string;
  language_name: string;
  translated_name?: TranslatedName;
}

export interface Recitation {
  id: number;
  reciter_name: string;
  style: string | null;
  translated_name?: TranslatedName;
}

export interface AudioFile {
  verse_key: string;
  url: string;
}

export interface Juz {
  id: number;
  juz_number: number;
  verse_mapping: Record<string, string>;
  first_verse_id: number;
  last_verse_id: number;
  verses_count: number;
}

export interface SearchResult {
  verse_key: string;
  verse_id?: number;
  text: string;
  highlighted?: string | null;
  translations?: { text: string; resource_id?: number; name?: string; language_name?: string }[];
}

export interface SearchResponse {
  query: string;
  total_results: number;
  current_page: number;
  total_pages: number;
  results: SearchResult[];
}

export interface Tafsir {
  resource_id: number;
  resource_name: string;
  text: string;
}

export type ArabicScript = "uthmani" | "indopak" | "tajweed";
