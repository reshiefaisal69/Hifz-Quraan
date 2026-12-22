// One recite-from-memory session on the page: microphone, pause detection,
// the speech model and the word-by-word result, tied together.

import { computed, onBeforeUnmount, reactive, shallowRef } from "vue";
import { ReciteSession, type SessionView } from "#shared/lib/recite/session";
import { countMistakes, type ExpectedWord, type ExtraWord, type WordResult } from "#shared/lib/recite/align";
import { VoiceDetector } from "#shared/lib/recite/vad";
import { isBusy, loadModel, modelState, transcribe } from "~/utils/recite/recognizer";
import { MicError, openMic, type Mic } from "~/utils/recite/mic";
import { playMistakeSound, primeSound, vibrate } from "~/utils/recite/feedback";
import { speechServerState, transcribeWithServer } from "~/utils/recite/serverCheck";
import { useSettings } from "./useStores";

export type RecitePhase = "setup" | "starting" | "listening" | "finishing" | "done";

/** How often the words of an utterance still going on are checked, ms. */
const LIVE_EVERY_MS = 1200;
/** Shorter audio isn't worth a live check. */
const LIVE_MIN_SAMPLES = 16000 * 0.7;
/** Long utterances are checked in pieces this long, so each check stays quick. */
const MAX_UTTERANCE_MS = 12000;
/** Skip live checks when a check takes longer than this share of the audio it covers. */
const LIVE_MAX_COST = 0.6;

export function useRecite(expected: () => ExpectedWord[]) {
  const { settings } = useSettings();
  const state = reactive({
    phase: "setup" as RecitePhase,
    error: null as string | null,
    speaking: false,
    /** Utterances waiting for the speech model. */
    checking: 0,
  });
  const words = shallowRef<WordResult[]>([]);
  const extras = shallowRef<ExtraWord[]>([]);
  const next = shallowRef(0);
  const hinted = shallowRef<Set<number>>(new Set());

  let mic: Mic | null = null;
  const newDetector = () => new VoiceDetector({ maxUtteranceMs: MAX_UTTERANCE_MS });
  let vad = newDetector();
  let session: ReciteSession | null = null;
  /** Results before the last "start this verse again". */
  let frozenWords: WordResult[] = [];
  let frozenExtras: ExtraWord[] = [];
  let base = 0;
  let utterances: (string | null)[] = [];
  let live: string | null = null;
  let generation = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  function reset() {
    const all = expected();
    words.value = all.map(() => ({ status: "pending" }));
    extras.value = [];
    next.value = 0;
    hinted.value = new Set();
    frozenWords = [];
    frozenExtras = [];
    base = 0;
    session = new ReciteSession(all, settings.value.reciteStrictness);
    utterances = [];
    live = null;
    generation++;
  }

  function recompute(final = false) {
    if (!session) return;
    const done: string[] = [];
    for (const u of utterances) {
      if (u === null) break;
      done.push(u);
    }
    const allDone = done.length === utterances.length;
    const view: SessionView = session.update(done, allDone ? live : null, final && allDone, { liveIsTentative: useServer() });
    words.value = [...frozenWords, ...view.words];
    extras.value = [...frozenExtras, ...view.extras.map((e) => ({ ...e, after: e.after + base }))];
    next.value = base + view.next;
    if (view.newMistakes > 0 && state.phase === "listening") {
      if (settings.value.reciteSound) playMistakeSound();
      if (settings.value.reciteVibrate) vibrate();
    }
    if (view.complete && allDone && !vad.isSpeaking && state.phase === "listening") void finish();
  }

  /** Finished phrases go to the speech server (more accurate) when it's on and reachable. */
  const useServer = () => settings.value.reciteServer && speechServerState.status === "available";

  /** The server's text, or the phone model's when the server can't help. */
  async function checkPhrase(audio: Float32Array): Promise<string | null> {
    if (useServer()) {
      const text = await transcribeWithServer(audio);
      if (text !== null) return text;
    }
    return transcribe(audio);
  }

  function check(audio: Float32Array) {
    const gen = generation;
    const index = utterances.push(null) - 1;
    live = null;
    state.checking++;
    checkPhrase(audio)
      .then((text) => {
        if (gen !== generation) return;
        utterances[index] = text ?? "";
        recompute();
      })
      .catch((e: Error) => {
        if (gen !== generation) return;
        utterances[index] = "";
        state.error = e.message;
        recompute();
      })
      .finally(() => {
        state.checking--;
      });
  }

  function onSamples(samples: Float32Array) {
    for (const ev of vad.push(samples)) {
      if (ev.type === "end") check(ev.audio);
    }
    state.speaking = vad.isSpeaking;
  }

  function liveCheck() {
    if (!vad.isSpeaking || isBusy()) return;
    // On a slow device, live checks would hold up the checks of finished
    // phrases: words then appear at each pause instead.
    const { lastCheckMs, lastAudioMs } = modelState;
    if (lastCheckMs !== null && lastAudioMs && lastCheckMs / lastAudioMs > LIVE_MAX_COST) return;
    const audio = vad.current();
    if (!audio || audio.length < LIVE_MIN_SAMPLES) return;
    const gen = generation;
    transcribe(audio, true).then(
      (text) => {
        if (text === null || gen !== generation || !vad.isSpeaking) return;
        live = text;
        recompute();
      },
      () => undefined,
    );
  }

  async function start() {
    state.error = null;
    primeSound();
    if (state.phase === "done" || !session) reset();
    state.phase = "starting";
    try {
      await loadModel();
      vad = newDetector();
      mic = await openMic(onSamples);
      state.phase = "listening";
      timer = setInterval(liveCheck, LIVE_EVERY_MS);
    } catch (e) {
      state.phase = "setup";
      state.error = e instanceof MicError || e instanceof Error ? e.message : "Couldn't start.";
    }
  }

  function closeMic() {
    clearInterval(timer);
    mic?.close();
    mic = null;
    state.speaking = false;
  }

  /** Stops listening and gives the final result. */
  async function finish() {
    if (state.phase !== "listening") return;
    state.phase = "finishing";
    const rest = vad.flush();
    closeMic();
    if (rest && rest.length > LIVE_MIN_SAMPLES / 2) check(rest);
    while (state.checking > 0) await new Promise((r) => setTimeout(r, 100));
    live = null;
    recompute(true);
    state.phase = "done";
  }

  /** Forgets what was heard for the current verse, to say it again. */
  function restartVerse() {
    if (!session) return;
    const all = expected();
    const current = Math.min(next.value, all.length - 1);
    const key = all[current]?.verseKey;
    let start = current;
    while (start > 0 && all[start - 1]!.verseKey === key) start--;
    frozenWords = words.value.slice(0, start);
    frozenExtras = extras.value.filter((e) => e.after < start - 1);
    base = start;
    session = new ReciteSession(all.slice(start), settings.value.reciteStrictness);
    utterances = [];
    live = null;
    generation++;
    vad = newDetector();
    words.value = [...frozenWords, ...all.slice(start).map(() => ({ status: "pending" as const }))];
    extras.value = frozenExtras;
    next.value = start;
  }

  /** Shows the next word you haven't said. */
  function hint() {
    const set = new Set(hinted.value);
    set.add(next.value);
    hinted.value = set;
  }

  /** "That was right": a word marked wrong was actually fine. */
  function markCorrect(index: number) {
    if (!session || index < base) {
      const w = [...words.value];
      w[index] = { status: "correct" };
      words.value = w;
      if (index < base) frozenWords[index] = { status: "correct" };
      return;
    }
    session.markCorrect(index - base);
    recompute(state.phase === "done");
  }

  function startOver() {
    closeMic();
    state.phase = "setup";
    reset();
  }

  const mistakes = computed(() => countMistakes({ words: words.value, extras: extras.value, heardEnd: [] }));

  onBeforeUnmount(closeMic);

  return { state, words, extras, next, hinted, mistakes, start, finish, restartVerse, hint, markCorrect, startOver, reset };
}
