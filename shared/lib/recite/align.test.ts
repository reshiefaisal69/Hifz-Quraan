import { describe, expect, it } from "vitest";
import { align, countMistakes, makeExpected, openingLength, type ExpectedWord } from "./align";
import { splitWords } from "./normalize";

function verse(key: string, text: string): ExpectedWord[] {
  return text.split(" ").map((w, i) => makeExpected(key, i + 1, w));
}

const IKHLAS = [
  ...verse("112:1", "قُلْ هُوَ ٱللَّهُ أَحَدٌ"),
  ...verse("112:2", "ٱللَّهُ ٱلصَّمَدُ"),
  ...verse("112:3", "لَمْ يَلِدْ وَلَمْ يُولَدْ"),
  ...verse("112:4", "وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ"),
];

const statuses = (expected: ExpectedWord[], heard: string, final = true, strictness: "lenient" | "strict" = "lenient") =>
  align(expected, splitWords(heard), { final, strictness }).words.map((w) => w.status);

describe("align", () => {
  it("marks a correct recitation as correct, with tashkeel or without", () => {
    expect(statuses(IKHLAS.slice(0, 6), "قل هو الله احد الله الصمد")).toEqual(Array(6).fill("correct"));
    expect(statuses(IKHLAS.slice(0, 4), "قُلْ هُوَ اللَّهُ أَحَدٌ")).toEqual(Array(4).fill("correct"));
  });

  it("leaves words not reached yet as pending, not skipped", () => {
    expect(statuses(IKHLAS, "قل هو", false)).toEqual(["correct", "correct", ...Array(IKHLAS.length - 2).fill("pending")]);
  });

  it("finds a wrong word and says what was heard", () => {
    const a = align(IKHLAS.slice(0, 4), splitWords("قل هو الرحمن احد"), { final: true });
    expect(a.words[2]).toEqual({ status: "wrong", heard: "الرحمن" });
    expect(countMistakes(a)).toBe(1);
  });

  it("finds a skipped word", () => {
    expect(statuses(IKHLAS.slice(0, 4), "قل الله احد")).toEqual(["correct", "skipped", "correct", "correct"]);
  });

  it("finds an added word", () => {
    const a = align(IKHLAS.slice(0, 4), splitWords("قل هو الله العظيم احد"), { final: true });
    expect(a.words.every((w) => w.status === "correct")).toBe(true);
    expect(a.extras).toEqual([{ after: 2, heard: "العظيم", tentative: false, heardIndex: 3 }]);
  });

  it("doesn't count going back to repeat a few words", () => {
    const a = align(IKHLAS.slice(0, 6), splitWords("قل هو الله قل هو الله احد الله الصمد"), { final: true });
    expect(a.words.every((w) => w.status === "correct")).toBe(true);
    expect(a.extras).toEqual([]);
  });

  it("holds back on the word still being said, then judges it", () => {
    const live = align(IKHLAS.slice(0, 4), splitWords("قل هو ال"), { final: false });
    expect(live.words[2]).toMatchObject({ status: "wrong", tentative: true });
    expect(countMistakes(live)).toBe(0);
    const done = align(IKHLAS.slice(0, 4), splitWords("قل هو ال"), { final: true });
    expect(done.words[2]).toEqual({ status: "wrong", heard: "ال" });
  });

  it("is forgiving in lenient mode and exact in strict mode", () => {
    expect(statuses(IKHLAS.slice(0, 4), "قل هو الله واحد", true, "lenient")[3]).toBe("correct");
    expect(statuses(IKHLAS.slice(0, 4), "قل هو الله واحد", true, "strict")[3]).toBe("wrong");
  });

  it("follows on across verses", () => {
    expect(statuses(IKHLAS, "قل هو الله احد الله الصمد لم يلد ولم يولد ولم يكن له كفوا احد")).toEqual(Array(IKHLAS.length).fill("correct"));
  });

  it("accepts plain spellings of Uthmani words, even in strict mode", () => {
    const v = verse("2:3", "ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَمِمَّا رَزَقْنَٰهُمْ يُنفِقُونَ");
    expect(statuses(v, "الذين يؤمنون بالغيب ويقيمون الصلاة ومما رزقناهم ينفقون", true, "strict")).toEqual(Array(8).fill("correct"));
  });

  it("matches a word heard as two (يا أيها) and two heard as one", () => {
    const v = verse("2:21", "يَٰٓأَيُّهَا ٱلنَّاسُ ٱعْبُدُوا۟ رَبَّكُمُ");
    expect(statuses(v, "يا أيها الناس اعبدوا ربكم", true, "strict")).toEqual(Array(4).fill("correct"));
    expect(statuses(IKHLAS.slice(0, 4), "قل هوالله احد", true, "strict")).toEqual(Array(4).fill("correct"));
  });

  it("accepts words heard with the space in the wrong place, but not wrong letters", () => {
    const v = IKHLAS.slice(0, 4);
    // What the speech server's model wrote for a correct recitation of 112:1.
    expect(statuses(v, "قُلْهُ وَاللَّهُ أَحَدٌ")).toEqual(Array(4).fill("correct"));
    expect(statuses(v, "قُلْهُ وَاللَّهُ أَحَدٌ", true, "strict")).toEqual(Array(4).fill("correct"));
    expect(countMistakes(align(v, splitWords("قُلْهُ وَاللَّهُ أَحَدٌ"), { final: true }))).toBe(0);
    // Three words run together.
    expect(statuses(v, "قلهوالله احد", true, "strict")).toEqual(Array(4).fill("correct"));
    expect(statuses(v, "قلهوالرحمن احد")).not.toEqual(Array(4).fill("correct"));
    expect(statuses(v, "قله الله احد")).toContain("skipped");
    expect(statuses(v, "قله والرحمن احد")).not.toEqual(Array(4).fill("correct"));
    // Not across verses (ٱلصَّمَدُ ends 112:2, لَمْ starts 112:3): verses are settled one at a time.
    expect(statuses(IKHLAS.slice(5, 8), "الصمدل م يلد")).toEqual(["correct", "wrong", "correct"]);
  });

  it("matches disjoined letters said as letters or by name", () => {
    const v = verse("2:1", "الٓمٓ");
    expect(statuses(v, "الم")).toEqual(["correct"]);
    expect(statuses(v, "ألف لام ميم")).toEqual(["correct"]);
  });
});

describe("openingLength", () => {
  const heard = splitWords("أعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم قل هو الله احد");
  it("skips A'udhu billah and the Basmala said before the passage", () => {
    expect(openingLength(heard, IKHLAS)).toBe(9);
  });

  it("keeps the Basmala when the passage starts with it (Al-Fatiha)", () => {
    const fatiha = verse("1:1", "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ");
    expect(openingLength(heard, fatiha)).toBe(5);
  });

  it("drops nothing when the person starts straight away", () => {
    expect(openingLength(splitWords("قل هو الله احد"), IKHLAS)).toBe(0);
  });
});
