// The name of each surah and where it was revealed, kept in the app so the
// surah intro works offline and doesn't wait for the chapter list.
// Revelation places follow the Tanzil list that Quran.com uses
// (28 Madani surahs).

export type RevelationPlace = "makkah" | "madinah";

export interface SurahInfo {
  chapter: number;
  /** Latin name as Quran.com spells it, e.g. "Al-Mulk". */
  name: string;
  /** Arabic name without vowel marks, e.g. "الملك". */
  nameArabic: string;
  place: RevelationPlace;
}

const M = "makkah";
const D = "madinah";

const SURAHS: readonly (readonly [string, string, RevelationPlace])[] = [
  ["Al-Fatihah", "الفاتحة", M],
  ["Al-Baqarah", "البقرة", D],
  ["Ali 'Imran", "آل عمران", D],
  ["An-Nisa", "النساء", D],
  ["Al-Ma'idah", "المائدة", D],
  ["Al-An'am", "الأنعام", M],
  ["Al-A'raf", "الأعراف", M],
  ["Al-Anfal", "الأنفال", D],
  ["At-Tawbah", "التوبة", D],
  ["Yunus", "يونس", M],
  ["Hud", "هود", M],
  ["Yusuf", "يوسف", M],
  ["Ar-Ra'd", "الرعد", D],
  ["Ibrahim", "إبراهيم", M],
  ["Al-Hijr", "الحجر", M],
  ["An-Nahl", "النحل", M],
  ["Al-Isra", "الإسراء", M],
  ["Al-Kahf", "الكهف", M],
  ["Maryam", "مريم", M],
  ["Taha", "طه", M],
  ["Al-Anbya", "الأنبياء", M],
  ["Al-Hajj", "الحج", D],
  ["Al-Mu'minun", "المؤمنون", M],
  ["An-Nur", "النور", D],
  ["Al-Furqan", "الفرقان", M],
  ["Ash-Shu'ara", "الشعراء", M],
  ["An-Naml", "النمل", M],
  ["Al-Qasas", "القصص", M],
  ["Al-'Ankabut", "العنكبوت", M],
  ["Ar-Rum", "الروم", M],
  ["Luqman", "لقمان", M],
  ["As-Sajdah", "السجدة", M],
  ["Al-Ahzab", "الأحزاب", D],
  ["Saba", "سبأ", M],
  ["Fatir", "فاطر", M],
  ["Ya-Sin", "يس", M],
  ["As-Saffat", "الصافات", M],
  ["Sad", "ص", M],
  ["Az-Zumar", "الزمر", M],
  ["Ghafir", "غافر", M],
  ["Fussilat", "فصلت", M],
  ["Ash-Shuraa", "الشورى", M],
  ["Az-Zukhruf", "الزخرف", M],
  ["Ad-Dukhan", "الدخان", M],
  ["Al-Jathiyah", "الجاثية", M],
  ["Al-Ahqaf", "الأحقاف", M],
  ["Muhammad", "محمد", D],
  ["Al-Fath", "الفتح", D],
  ["Al-Hujurat", "الحجرات", D],
  ["Qaf", "ق", M],
  ["Adh-Dhariyat", "الذاريات", M],
  ["At-Tur", "الطور", M],
  ["An-Najm", "النجم", M],
  ["Al-Qamar", "القمر", M],
  ["Ar-Rahman", "الرحمن", D],
  ["Al-Waqi'ah", "الواقعة", M],
  ["Al-Hadid", "الحديد", D],
  ["Al-Mujadila", "المجادلة", D],
  ["Al-Hashr", "الحشر", D],
  ["Al-Mumtahanah", "الممتحنة", D],
  ["As-Saf", "الصف", D],
  ["Al-Jumu'ah", "الجمعة", D],
  ["Al-Munafiqun", "المنافقون", D],
  ["At-Taghabun", "التغابن", D],
  ["At-Talaq", "الطلاق", D],
  ["At-Tahrim", "التحريم", D],
  ["Al-Mulk", "الملك", M],
  ["Al-Qalam", "القلم", M],
  ["Al-Haqqah", "الحاقة", M],
  ["Al-Ma'arij", "المعارج", M],
  ["Nuh", "نوح", M],
  ["Al-Jinn", "الجن", M],
  ["Al-Muzzammil", "المزمل", M],
  ["Al-Muddaththir", "المدثر", M],
  ["Al-Qiyamah", "القيامة", M],
  ["Al-Insan", "الإنسان", D],
  ["Al-Mursalat", "المرسلات", M],
  ["An-Naba", "النبأ", M],
  ["An-Nazi'at", "النازعات", M],
  ["'Abasa", "عبس", M],
  ["At-Takwir", "التكوير", M],
  ["Al-Infitar", "الانفطار", M],
  ["Al-Mutaffifin", "المطففين", M],
  ["Al-Inshiqaq", "الانشقاق", M],
  ["Al-Buruj", "البروج", M],
  ["At-Tariq", "الطارق", M],
  ["Al-A'la", "الأعلى", M],
  ["Al-Ghashiyah", "الغاشية", M],
  ["Al-Fajr", "الفجر", M],
  ["Al-Balad", "البلد", M],
  ["Ash-Shams", "الشمس", M],
  ["Al-Layl", "الليل", M],
  ["Ad-Duhaa", "الضحى", M],
  ["Ash-Sharh", "الشرح", M],
  ["At-Tin", "التين", M],
  ["Al-'Alaq", "العلق", M],
  ["Al-Qadr", "القدر", M],
  ["Al-Bayyinah", "البينة", D],
  ["Az-Zalzalah", "الزلزلة", D],
  ["Al-'Adiyat", "العاديات", M],
  ["Al-Qari'ah", "القارعة", M],
  ["At-Takathur", "التكاثر", M],
  ["Al-'Asr", "العصر", M],
  ["Al-Humazah", "الهمزة", M],
  ["Al-Fil", "الفيل", M],
  ["Quraysh", "قريش", M],
  ["Al-Ma'un", "الماعون", M],
  ["Al-Kawthar", "الكوثر", M],
  ["Al-Kafirun", "الكافرون", M],
  ["An-Nasr", "النصر", D],
  ["Al-Masad", "المسد", M],
  ["Al-Ikhlas", "الإخلاص", M],
  ["Al-Falaq", "الفلق", M],
  ["An-Nas", "الناس", M],
];

export function surahInfo(chapter: number): SurahInfo | null {
  const row = Number.isInteger(chapter) ? SURAHS[chapter - 1] : undefined;
  if (!row) return null;
  return { chapter, name: row[0], nameArabic: row[1], place: row[2] };
}

/** "Makki" or "Madani", as the app shows it elsewhere. */
export function revelationLabel(place: RevelationPlace): "Makki" | "Madani" {
  return place === "madinah" ? "Madani" : "Makki";
}

export const SURAH_COUNT = SURAHS.length;
