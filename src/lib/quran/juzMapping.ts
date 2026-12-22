import type { Juz } from "./types";

/** Lists the surahs a juz covers, e.g. "2:142-252". */
export function describeJuz(juz: Juz): { chapter: number; from: number; to: number }[] {
  return Object.entries(juz.verse_mapping ?? {})
    .map(([chapter, range]) => {
      const [from = "1", to = from] = String(range).split("-");
      return { chapter: Number(chapter), from: Number(from), to: Number(to) };
    })
    .filter((r) => Number.isInteger(r.chapter) && r.chapter > 0)
    .sort((a, b) => a.chapter - b.chapter);
}
