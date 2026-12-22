import { describe, expect, it } from "vitest";
import { id3v1Length, id3v2Length, joinMp3, safeFileName, stripTags } from "./mp3";

function id3v2(bodyLen: number): Uint8Array {
  const b = new Uint8Array(10 + bodyLen);
  b.set([0x49, 0x44, 0x33, 4, 0, 0]);
  b[6] = (bodyLen >> 21) & 0x7f;
  b[7] = (bodyLen >> 14) & 0x7f;
  b[8] = (bodyLen >> 7) & 0x7f;
  b[9] = bodyLen & 0x7f;
  return b;
}
const frames = (n: number, fill: number) => new Uint8Array(n).fill(fill);
const id3v1 = () => {
  const t = new Uint8Array(128);
  t.set([0x54, 0x41, 0x47]);
  return t;
};
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

describe("mp3 joining", () => {
  it("finds ID3 tags", () => {
    expect(id3v2Length(id3v2(300))).toBe(310);
    expect(id3v2Length(frames(20, 0xff))).toBe(0);
    expect(id3v1Length(cat(frames(200, 1), id3v1()))).toBe(128);
    expect(id3v1Length(frames(50, 1))).toBe(0);
  });

  it("strips tags from both ends", () => {
    expect(stripTags(cat(id3v2(5), frames(4, 7), id3v1()))).toEqual(frames(4, 7));
    expect(stripTags(id3v2(5))).toEqual(new Uint8Array(0));
  });

  it("joins files keeping only the first ID3v2 tag", () => {
    const a = cat(id3v2(5), frames(3, 1), id3v1());
    const b = cat(id3v2(8), frames(2, 2));
    const out = joinMp3([a, b, b]);
    expect(out).toEqual(cat(id3v2(5), frames(3, 1), frames(2, 2), frames(2, 2)));
    expect(joinMp3([])).toEqual(new Uint8Array(0));
  });

  it("makes safe file names", () => {
    expect(safeFileName('An-Nazi\'at 79:20-36 / "Alafasy"')).toBe("An-Nazi'at 79 20-36 Alafasy");
    expect(safeFileName("<>")).toBe("recitation");
  });
});
