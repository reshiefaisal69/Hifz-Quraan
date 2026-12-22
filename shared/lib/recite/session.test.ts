import { describe, expect, it } from "vitest";
import { makeExpected, type ExpectedWord } from "./align";
import { ReciteSession } from "./session";

function verse(key: string, text: string): ExpectedWord[] {
  return text.split(" ").map((w, i) => makeExpected(key, i + 1, w));
}

const IKHLAS = [
  ...verse("112:1", "قُلْ هُوَ ٱللَّهُ أَحَدٌ"),
  ...verse("112:2", "ٱللَّهُ ٱلصَّمَدُ"),
  ...verse("112:3", "لَمْ يَلِدْ وَلَمْ يُولَدْ"),
  ...verse("112:4", "وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ"),
];

describe("ReciteSession", () => {
  it("follows the recitation utterance by utterance", () => {
    const s = new ReciteSession(IKHLAS);
    let v = s.update([], "قل هو");
    expect(v.next).toBe(2);
    v = s.update(["قل هو الله احد"], null);
    expect(v.next).toBe(4);
    v = s.update(["قل هو الله احد", "الله الصمد"], "لم يلد");
    expect(v.next).toBe(8);
    v = s.update(["قل هو الله احد", "الله الصمد", "لم يلد ولم يولد", "ولم يكن له كفوا احد"], null, true);
    expect(v.complete).toBe(true);
    expect(v.words.every((w) => w.status === "correct")).toBe(true);
  });

  it("ignores A'udhu billah and the Basmala at the start", () => {
    const s = new ReciteSession(IKHLAS);
    const v = s.update(["أعوذ بالله من الشيطان الرجيم", "بسم الله الرحمن الرحيم", "قل هو الله احد"], null);
    expect(v.words.slice(0, 4).every((w) => w.status === "correct")).toBe(true);
    expect(v.extras).toEqual([]);
  });

  it("reports each new mistake once, for the sound", () => {
    const s = new ReciteSession(IKHLAS);
    let v = s.update(["قل هو الرحمن احد"], null);
    expect(v.newMistakes).toBe(1);
    v = s.update(["قل هو الرحمن احد", "الله الصمد"], null);
    expect(v.newMistakes).toBe(0);
    expect(v.words[2]).toMatchObject({ status: "wrong" });
  });

  it("keeps settled verses as they were while later verses go on", () => {
    const s = new ReciteSession(IKHLAS);
    const said = ["قل هو الرحمن احد", "الله الصمد", "لم يلد ولم"];
    const v = s.update(said, null);
    expect(v.words[2]).toMatchObject({ status: "wrong", heard: "الرحمن" });
    const later = s.update([...said, "يولد ولم يكن له كفوا احد"], null, true);
    expect(later.words[2]).toMatchObject({ status: "wrong", heard: "الرحمن" });
    expect(later.complete).toBe(true);
    expect(later.words.filter((w) => w.status !== "correct")).toHaveLength(1);
  });

  it("lets a word be marked correct by hand", () => {
    const s = new ReciteSession(IKHLAS);
    s.update(["قل هو الرحمن احد"], null);
    s.markCorrect(2);
    expect(s.update(["قل هو الرحمن احد"], null).words[2]).toEqual({ status: "correct" });
  });

  it("doesn't count mistakes heard only by the live check when a better check follows", () => {
    const s = new ReciteSession(IKHLAS);
    const live = s.update(["قل هو الله احد"], "الرحمن الصمد", false, { liveIsTentative: true });
    expect(live.words[4]).toMatchObject({ status: "wrong", tentative: true });
    expect(live.newMistakes).toBe(0);
    const checked = s.update(["قل هو الله احد", "الله الصمد"], null, false, { liveIsTentative: true });
    expect(checked.words[4]).toEqual({ status: "correct" });
    expect(checked.newMistakes).toBe(0);
  });

  it("still counts live mistakes when no better check follows", () => {
    const s = new ReciteSession(IKHLAS);
    const v = s.update(["قل هو الله احد"], "الرحمن الصمد لم", false);
    expect(v.words[4]).toMatchObject({ status: "wrong" });
    expect(v.words[4]!.tentative).toBeFalsy();
  });

  it("handles a long passage quickly", () => {
    const long: ExpectedWord[] = [];
    for (let r = 0; r < 30; r++) long.push(...IKHLAS.map((w) => ({ ...w, verseKey: `${r}:${w.verseKey}` })));
    const said: string[] = [];
    const s = new ReciteSession(long);
    const t0 = performance.now();
    for (let r = 0; r < 30; r++) {
      said.push("قل هو الله احد الله الصمد لم يلد ولم يولد ولم يكن له كفوا احد");
      s.update(said, null);
    }
    const v = s.update(said, null, true);
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(v.complete).toBe(true);
    expect(v.words.every((w) => w.status === "correct")).toBe(true);
  });
});
