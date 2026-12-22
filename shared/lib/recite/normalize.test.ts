import { describe, expect, it } from "vitest";
import { editDistance, normalizeArabic, similarity, splitWords, spokenLetters, wordForms } from "./normalize";

describe("normalizeArabic", () => {
  it("drops tashkeel and Uthmani marks", () => {
    expect(normalizeArabic("بِسْمِ ٱللَّهِ")).toBe("بسمالله");
    expect(normalizeArabic("لَهُۥ")).toBe("له");
  });

  it("evens out alif, ya, ta marbuta and hamza seats", () => {
    expect(normalizeArabic("أَحَدٌ")).toBe("احد");
    expect(normalizeArabic("إِلَىٰ")).toBe("الي");
    expect(normalizeArabic("ٱلصَّلَاةِ")).toBe("الصلاه");
    expect(normalizeArabic("يُؤْمِنُونَ")).toBe("يومنون");
    expect(normalizeArabic("شَىْءٍ")).toBe("شي");
  });
});

describe("wordForms", () => {
  it("gives both spellings where Uthmani writes a long vowel small", () => {
    expect(wordForms("ٱلرَّحْمَٰنِ")).toEqual(["الرحمن", "الرحمان"]);
    expect(wordForms("ٱلصَّلَوٰةَ")).toContain("الصلاه");
    expect(wordForms("إِبْرَٰهِـۧمَ")).toContain("ابراهيم");
    expect(wordForms("قُلْ")).toEqual(["قل"]);
  });
});

describe("splitWords", () => {
  it("splits and cleans recognised text", () => {
    expect(splitWords(" قُلْ هُوَ، اللَّهُ  أحد. ")).toEqual(["قل", "هو", "الله", "احد"]);
    expect(splitWords("")).toEqual([]);
  });
});

describe("similarity", () => {
  it("measures closeness", () => {
    expect(editDistance("كتاب", "كتب")).toBe(1);
    expect(similarity("احد", "احد")).toBe(1);
    expect(similarity("في", "من")).toBe(0);
  });
});

describe("spokenLetters", () => {
  it("reads disjoined letters by name", () => {
    expect(spokenLetters("الٓمٓ")).toBe("الفلامميم");
    expect(spokenLetters("حمٓ")).toBe("حاميم");
  });
});
