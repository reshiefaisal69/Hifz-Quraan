// Lines up what the speech model heard with the words of the passage, and
// says for each word whether it was said, said wrong, skipped, or not reached
// yet. Repeating a few words to get a run-up, as people do when reciting from
// memory, is not a mistake.

import { OPENINGS, isDisjoinedLetters, similarity, spokenLetters, wordForms } from "./normalize";

export interface ExpectedWord {
  verseKey: string;
  /** Word number in the verse, from 1. */
  position: number;
  /** The word as shown (Uthmani). */
  text: string;
  /** Plain spellings it may be heard as (see normalize.ts). */
  forms: string[];
}

export type WordStatus = "pending" | "correct" | "wrong" | "skipped";

export interface WordResult {
  status: WordStatus;
  /** What was heard in its place, for a wrong word. */
  heard?: string;
  /** Still being said: don't mark it as a mistake yet. */
  tentative?: boolean;
}

export interface ExtraWord {
  /** Index of the passage word it came after (-1: before the first). */
  after: number;
  heard: string;
  tentative?: boolean;
  /** Position of the added word among the heard words. */
  heardIndex?: number;
}

export interface Alignment {
  words: WordResult[];
  extras: ExtraWord[];
  /** For each passage word reached, how many heard words were used up to and including it (-1 if none). */
  heardEnd: number[];
}

export type Strictness = "lenient" | "strict";

export interface AlignOptions {
  strictness?: Strictness;
  /** The person has stopped: nothing is tentative any more. */
  final?: boolean;
}

/** Most heard words that one passage word can be split into (حمٓ heard as "حا ميم"). */
const MAX_MERGE = 5;
/** How far back a heard word can match to count as a repeat. */
const REPEAT_WINDOW = 8;

const THRESHOLD: Record<Strictness, number> = { lenient: 0.6, strict: 0.8 };
/** Joining or splitting words needs a near-exact match, or a short word could vanish into its neighbour. */
const JOIN_THRESHOLD = 0.85;
/** Most neighbouring words, on either side, compared when only the spaces between them moved or went missing. */
const MAX_REGROUP = 3;

const COST = {
  substitute: 1,
  skip: 0.9,
  extra: 1.05,
  repeat: 0.15,
  /** Per extra heard word merged into one passage word. */
  merge: 0.05,
  split: 0.05,
  /** Per word on either side of a group heard with its spaces moved. */
  regroup: 0.05,
};

export function makeExpected(verseKey: string, position: number, uthmani: string): ExpectedWord {
  const forms = wordForms(uthmani);
  if (isDisjoinedLetters(verseKey, position)) forms.push(spokenLetters(uthmani));
  return { verseKey, position, text: uthmani, forms };
}

function bestSim(forms: string[], heard: string): number {
  let best = 0;
  for (const f of forms) best = Math.max(best, similarity(f, heard));
  return best;
}

type Step =
  | { op: "match"; k: number }
  | { op: "sub" }
  | { op: "split" }
  | { op: "regroup"; words: number; k: number }
  | { op: "skip" }
  | { op: "extra"; repeat: boolean };

/**
 * Aligns heard words (already split and cleaned, see splitWords) with the
 * passage. Passage words after the last one reached are "pending".
 */
export function align(expected: ExpectedWord[], heard: string[], options: AlignOptions = {}): Alignment {
  const threshold = THRESHOLD[options.strictness ?? "lenient"];
  const n = expected.length;
  const m = heard.length;
  const W = m + 1;
  const cost = new Float64Array((n + 1) * W).fill(Infinity);
  const steps: (Step | null)[] = new Array((n + 1) * W).fill(null);
  const at = (i: number, j: number) => i * W + j;
  cost[at(0, 0)] = 0;

  const simCache = new Map<string, number>();
  const sim = (i: number, from: number, to: number) => {
    const key = `${i}|${from}|${to}`;
    let v = simCache.get(key);
    if (v === undefined) {
      v = bestSim(expected[i]!.forms, heard.slice(from, to).join(""));
      simCache.set(key, v);
    }
    return v;
  };
  const isRepeat = (i: number, j: number) => {
    for (let b = Math.max(0, i - REPEAT_WINDOW); b < i; b++) if (bestSim(expected[b]!.forms, heard[j]!) >= threshold) return true;
    return false;
  };

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const here = at(i, j);
      if (i === 0 && j === 0) continue;
      let best = Infinity;
      let step: Step | null = null;
      const consider = (c: number, s: Step) => {
        if (c < best) {
          best = c;
          step = s;
        }
      };
      if (i > 0) {
        consider(cost[at(i - 1, j)]! + COST.skip, { op: "skip" });
        for (let k = 1; k <= MAX_MERGE && k <= j; k++) {
          const s = sim(i - 1, j - k, j);
          if (s >= (k === 1 ? threshold : Math.max(threshold, JOIN_THRESHOLD))) consider(cost[at(i - 1, j - k)]! + (1 - s) * 0.5 + (k - 1) * COST.merge, { op: "match", k });
        }
        if (j > 0) consider(cost[at(i - 1, j - 1)]! + COST.substitute, { op: "sub" });
        if (i > 1 && j > 0) {
          const joined = bestJoined(expected[i - 2]!, expected[i - 1]!, heard[j - 1]!);
          if (joined >= Math.max(threshold, JOIN_THRESHOLD)) consider(cost[at(i - 2, j - 1)]! + (1 - joined) * 0.5 + COST.split, { op: "split" });
        }
        for (let w = 2; w <= MAX_REGROUP && w <= i; w++) {
          for (let k = 1; k <= MAX_REGROUP && k <= j; k++) {
            if (sameLetters(expected.slice(i - w, i), heard.slice(j - k, j))) consider(cost[at(i - w, j - k)]! + (w + k) * COST.regroup, { op: "regroup", words: w, k });
          }
        }
      }
      if (j > 0) {
        const repeat = isRepeat(i, j - 1);
        consider(cost[at(i, j - 1)]! + (repeat ? COST.repeat : COST.extra), { op: "extra", repeat });
      }
      cost[here] = best;
      steps[here] = step;
    }
  }

  // Words after the last one reached are not skipped, just not said yet.
  let endI = 0;
  for (let i = 0; i <= n; i++) if (cost[at(i, m)]! <= cost[at(endI, m)]! + 1e-9) endI = i;

  const words: WordResult[] = expected.map(() => ({ status: "pending" }));
  const extras: ExtraWord[] = [];
  const heardEnd: number[] = expected.map(() => -1);
  /** Passage index each heard word ended up on (for marking the last word as tentative). */
  const lastHeardTouches: number[] = [];
  let i = endI;
  let j = m;
  while (i > 0 || j > 0) {
    const s = steps[at(i, j)];
    if (!s) break;
    if (s.op === "match") {
      words[i - 1] = { status: "correct" };
      heardEnd[i - 1] = j;
      if (j === m) lastHeardTouches.push(i - 1);
      i -= 1;
      j -= s.k;
    } else if (s.op === "sub") {
      words[i - 1] = { status: "wrong", heard: heard[j - 1] };
      heardEnd[i - 1] = j;
      if (j === m) lastHeardTouches.push(i - 1);
      i -= 1;
      j -= 1;
    } else if (s.op === "split") {
      words[i - 1] = { status: "correct" };
      words[i - 2] = { status: "correct" };
      heardEnd[i - 1] = j;
      heardEnd[i - 2] = j;
      if (j === m) lastHeardTouches.push(i - 1, i - 2);
      i -= 2;
      j -= 1;
    } else if (s.op === "regroup") {
      for (let b = i - s.words; b < i; b++) {
        words[b] = { status: "correct" };
        heardEnd[b] = j;
        if (j === m) lastHeardTouches.push(b);
      }
      i -= s.words;
      j -= s.k;
    } else if (s.op === "skip") {
      words[i - 1] = { status: "skipped" };
      i -= 1;
    } else {
      if (!s.repeat) extras.unshift({ after: i - 1, heard: heard[j - 1]!, tentative: !options.final && j === m, heardIndex: j - 1 });
      j -= 1;
    }
  }

  if (!options.final) {
    // The last word may still be being said, and words just before it may be
    // waiting for it: hold back judgement on them.
    let last = -1;
    for (const t of lastHeardTouches) last = Math.max(last, t);
    if (last >= 0) {
      if (words[last]!.status === "wrong") words[last]!.tentative = true;
      for (let b = last - 1; b >= 0 && words[b]!.status === "skipped"; b--) words[b]!.tentative = true;
    }
  }
  return { words, extras, heardEnd };
}

/**
 * Whether words of one verse were heard with the same letters but the spaces
 * elsewhere (قل هو الله heard as "قله والله"). Exact, so no wrong letter can hide.
 */
function sameLetters(words: ExpectedWord[], heard: string[]): boolean {
  if (words.some((w) => w.verseKey !== words[0]!.verseKey)) return false;
  let rests = [heard.join("")];
  for (const w of words) rests = rests.flatMap((r) => w.forms.filter((f) => r.startsWith(f)).map((f) => r.slice(f.length)));
  return rests.includes("");
}

function bestJoined(a: ExpectedWord, b: ExpectedWord, heard: string): number {
  let best = 0;
  for (const fa of a.forms) for (const fb of b.forms) best = Math.max(best, similarity(fa + fb, heard));
  return best;
}

/**
 * How many heard words at the start are A'udhu billah or the Basmala, said
 * before the passage. Not dropped when the passage itself starts with them.
 */
export function openingLength(heard: string[], passageStart: ExpectedWord[]): number {
  let dropped = 0;
  for (;;) {
    const rest = heard.slice(dropped);
    const opening = OPENINGS.find((o) => rest.length >= o.length && o.every((w, k) => similarity(w, rest[k]!) >= 0.7));
    if (!opening) return dropped;
    const passageHasIt = opening.every((w, k) => passageStart[k] && bestSim(passageStart[k]!.forms, w) >= 0.7);
    if (passageHasIt) return dropped;
    dropped += opening.length;
  }
}

/** Counts for the summary. */
export function countMistakes(a: Alignment): number {
  return a.words.filter((w) => (w.status === "wrong" || w.status === "skipped") && !w.tentative).length + a.extras.filter((e) => !e.tentative).length;
}
