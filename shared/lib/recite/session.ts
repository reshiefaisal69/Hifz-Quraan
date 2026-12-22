// Keeps track of one recite-from-memory session: the passage words, what has
// been heard so far, and the result for each word. Long passages are handled
// a few verses at a time: once you have moved well past a verse, its result
// is kept as it is and the words heard for it are set aside.

import { align, openingLength, type ExpectedWord, type ExtraWord, type Strictness, type WordResult } from "./align";
import { splitWords } from "./normalize";

/** Passage words compared at once. */
const WINDOW_WORDS = 120;
/** Words of the next verse that must be heard before a verse is settled. */
const SETTLE_AFTER = 2;

export interface UpdateOptions {
  /**
   * The words still being said were heard by a quicker, less exact model, and
   * a better check follows once the phrase ends: show them, but don't count
   * mistakes in them yet.
   */
  liveIsTentative?: boolean;
}

export interface SessionView {
  words: WordResult[];
  extras: ExtraWord[];
  /** Index of the first passage word not reached yet (words.length when done). */
  next: number;
  /** Mistakes that weren't there in the previous view (for the sound). */
  newMistakes: number;
  /** Every passage word has been reached. */
  complete: boolean;
}

export class ReciteSession {
  readonly expected: ExpectedWord[];
  private strictness: Strictness;
  private settledWords: WordResult[] = [];
  private settledExtras: ExtraWord[] = [];
  /** Heard words (from finished utterances) set aside with settled verses. */
  private usedHeard = 0;
  private openingChecked = false;
  private openingSkip = 0;
  private signalled = new Set<string>();

  constructor(expected: ExpectedWord[], strictness: Strictness = "lenient") {
    this.expected = expected;
    this.strictness = strictness;
  }

  setStrictness(s: Strictness): void {
    this.strictness = s;
  }

  /** Words marked correct by hand ("that was right"). */
  private overrides = new Set<number>();

  markCorrect(index: number): void {
    this.overrides.add(index);
  }

  /**
   * Updates the result. `finished` are the texts of utterances that ended
   * (stable), `current` the text of the one still going on, if any.
   */
  update(finished: string[], current: string | null, final = false, options: UpdateOptions = {}): SessionView {
    const stable = finished.flatMap(splitWords);
    const live = current ? splitWords(current) : [];
    let heard = [...stable, ...live];

    const start = this.settledWords.length;
    if (!this.openingChecked && start === 0) {
      this.openingSkip = openingLength(heard, this.expected.slice(0, 9));
      // Only settle the opening once it can't still be growing.
      if (stable.length > this.openingSkip + 2) this.openingChecked = true;
    }
    const skip = (start === 0 ? this.openingSkip : 0) + this.usedHeard;
    heard = heard.slice(skip);
    const stableCount = Math.max(0, stable.length - skip);

    const window = this.expected.slice(start, start + WINDOW_WORDS);
    const a = align(window, heard, { strictness: this.strictness, final });
    if (options.liveIsTentative && live.length) markLiveTentative(a, stableCount);

    // Settle verses that are fully reached when the next verse is under way.
    let settleTo = 0;
    let settleHeard = 0;
    for (let i = 0; i < window.length; i++) {
      const key = window[i]!.verseKey;
      const endOfVerse = i + 1 >= window.length || window[i + 1]!.verseKey !== key;
      if (!endOfVerse) continue;
      let ahead = 0;
      for (let k = i + 1; k < window.length && window[k]!.verseKey === window[i + 1]?.verseKey; k++) {
        if (a.words[k]!.status === "correct" || a.words[k]!.status === "wrong") ahead++;
      }
      const reached = a.words[i]!.status !== "pending" && !a.words[i]!.tentative;
      const used = maxUpTo(a.heardEnd, i);
      if (reached && ahead >= SETTLE_AFTER && used <= stableCount && used >= 0) {
        settleTo = i + 1;
        settleHeard = used;
      } else break;
    }
    if (settleTo > 0) {
      this.settledWords.push(...a.words.slice(0, settleTo));
      // Words added between two settled verses are settled with them; words
      // added after the last one are heard again in the next window.
      this.settledExtras.push(...a.extras.filter((e) => e.after < settleTo - 1).map((e) => ({ ...e, after: e.after + start })));
      this.usedHeard += settleHeard;
      if (start === 0) {
        this.usedHeard += this.openingSkip;
        this.openingChecked = true;
      }
    }

    const words: WordResult[] = [...this.settledWords, ...a.words.slice(settleTo)];
    for (let i = words.length; i < this.expected.length; i++) words.push({ status: "pending" });
    const extras = [
      ...this.settledExtras,
      ...a.extras.filter((e) => e.after >= settleTo - 1).map((e) => ({ ...e, after: e.after + start })),
    ];
    for (const i of this.overrides) if (words[i] && words[i]!.status !== "pending") words[i] = { status: "correct" };

    let next = words.findIndex((w) => w.status === "pending");
    if (next === -1) next = words.length;
    let newMistakes = 0;
    words.forEach((w, i) => {
      if ((w.status === "wrong" || w.status === "skipped") && !w.tentative && !this.signalled.has(`w${i}`)) {
        this.signalled.add(`w${i}`);
        newMistakes++;
      }
    });
    extras.forEach((e, k) => {
      const key = `e${e.after}|${e.heard}|${k}`;
      if (!e.tentative && !this.signalled.has(key)) {
        this.signalled.add(key);
        newMistakes++;
      }
    });
    return { words, extras, next, newMistakes, complete: next === words.length && words.every((w) => !w.tentative) };
  }
}

/** Holds back judgement on words that only the live (quick) check has heard. */
function markLiveTentative(a: ReturnType<typeof align>, stableCount: number): void {
  let lastStable = -1;
  a.heardEnd.forEach((end, i) => {
    if (end >= 0 && end <= stableCount) lastStable = i;
  });
  a.words.forEach((w, i) => {
    if (i > lastStable && (w.status === "wrong" || w.status === "skipped")) w.tentative = true;
  });
  for (const e of a.extras) if ((e.heardIndex ?? 0) >= stableCount) e.tentative = true;
}

function maxUpTo(values: number[], last: number): number {
  let m = -1;
  for (let i = 0; i <= last; i++) m = Math.max(m, values[i]!);
  return m;
}
