// The page's side of the speech model: loads it once, then checks audio one
// piece at a time. Finished utterances are always checked; a live check of
// the utterance still going on is skipped if a newer one is waiting.

import { reactive, readonly } from "vue";
import { MODEL_CACHE, RECITE_MODEL } from "#shared/lib/recite/model";
import type { WorkerRequest, WorkerResponse } from "./protocol";

export interface ModelState {
  status: "idle" | "loading" | "ready" | "error";
  /** Download progress, 0..1 (null when unknown). */
  progress: number | null;
  loadedMb: number;
  totalMb: number;
  device: "webgpu" | "wasm" | null;
  error: string | null;
  /** How long the last check took, ms, and how much audio it was, ms. */
  lastCheckMs: number | null;
  lastAudioMs: number | null;
}

const state = reactive<ModelState>({
  status: "idle",
  progress: null,
  loadedMb: 0,
  totalMb: RECITE_MODEL.sizeMb,
  device: null,
  error: null,
  lastCheckMs: null,
  lastAudioMs: null,
});

export const modelState = readonly(state);

interface Job {
  id: number;
  audio: Float32Array;
  live: boolean;
  resolve: (text: string | null) => void;
  reject: (e: Error) => void;
}

let worker: Worker | null = null;
let loading: Promise<void> | null = null;
let nextId = 1;
let running: Job | null = null;
const queue: Job[] = [];
const MB = 1024 * 1024;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("../../workers/recognizer.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<WorkerResponse>) => onMessage(e.data);
  worker.onerror = () => fail("The speech model stopped working. Reload the page and try again.");
  return worker;
}

let loadDone: (() => void) | null = null;
let loadFail: ((e: Error) => void) | null = null;

function fail(message: string) {
  state.status = "error";
  state.error = message;
  loadFail?.(new Error(message));
  loading = null;
  if (running) running.reject(new Error(message));
  running = null;
  for (const j of queue.splice(0)) j.reject(new Error(message));
}

function onMessage(m: WorkerResponse) {
  if (m.type === "progress") {
    state.progress = m.total ? m.loaded / m.total : null;
    state.loadedMb = m.loaded / MB;
    if (m.total) state.totalMb = m.total / MB;
  } else if (m.type === "ready") {
    state.status = "ready";
    state.device = m.device;
    state.progress = 1;
    loadDone?.();
  } else if (m.type === "error") {
    fail(friendly(m.message));
  } else if (m.type === "result" || m.type === "failed") {
    const job = running;
    running = null;
    if (job && job.id === m.id) {
      if (m.type === "result") {
        state.lastCheckMs = m.ms;
        state.lastAudioMs = Math.round((job.audio.length / 16000) * 1000);
        job.resolve(m.text);
      } else {
        job.reject(new Error(friendly(m.message)));
      }
    }
    pump();
  }
}

function friendly(message: string): string {
  if (/fetch|network|Failed to load/i.test(message)) return "Couldn't download the speech model. Check your connection and try again.";
  if (/memory|allocation/i.test(message)) return "This phone ran out of memory loading the speech model. Close other apps and try again.";
  return `The speech model couldn't start (${message.slice(0, 120)}).`;
}

/** Downloads (first time) and starts the speech model. */
export function loadModel(): Promise<void> {
  if (state.status === "ready") return Promise.resolve();
  if (loading) return loading;
  state.status = "loading";
  state.error = null;
  loading = new Promise<void>((resolve, reject) => {
    loadDone = resolve;
    loadFail = reject;
    getWorker().postMessage({ type: "load" } satisfies WorkerRequest);
  });
  return loading;
}

function pump() {
  if (running || state.status !== "ready") return;
  const job = queue.shift();
  if (!job) return;
  running = job;
  getWorker().postMessage({ type: "transcribe", id: job.id, audio: job.audio } satisfies WorkerRequest);
}

/**
 * Turns 16 kHz audio into text. A live check resolves to null if a newer
 * live check replaced it before it ran.
 */
export function transcribe(audio: Float32Array, live = false): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (live) {
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i]!.live) queue.splice(i, 1)[0]!.resolve(null);
      }
    }
    queue.push({ id: nextId++, audio, live, resolve, reject });
    void loadModel().then(pump, reject);
  });
}

/** True while a check is running or waiting. */
export function isBusy(): boolean {
  return Boolean(running) || queue.length > 0;
}

/** Whether the model files are already on this device. */
export async function modelDownloaded(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(MODEL_CACHE);
    const keys = await cache.keys();
    return keys.some((r) => r.url.includes(RECITE_MODEL.id) && r.url.includes("decoder_model_merged"));
  } catch {
    return false;
  }
}

/** Removes the downloaded model from this device. */
export async function removeModel(): Promise<void> {
  worker?.terminate();
  worker = null;
  loading = null;
  running = null;
  queue.length = 0;
  Object.assign(state, { status: "idle", progress: null, loadedMb: 0, device: null, error: null });
  if (typeof caches !== "undefined") await caches.delete(MODEL_CACHE);
}

/**
 * Times a check of a few seconds of sound (a hum with some noise), to see how
 * fast this device runs the model.
 */
export async function checkModelSpeed(seconds = 5): Promise<{ ms: number; audioMs: number; device: string; manyCores: boolean }> {
  await loadModel();
  const audio = new Float32Array(16000 * seconds);
  for (let i = 0; i < audio.length; i++) audio[i] = 0.05 * Math.sin((2 * Math.PI * 150 * i) / 16000) + 0.01 * (Math.random() - 0.5);
  const started = performance.now();
  await transcribe(audio);
  // Several processor cores can only be used when the page is cross-origin isolated.
  const manyCores = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
  return { ms: Math.round(performance.now() - started), audioMs: seconds * 1000, device: state.device ?? "wasm", manyCores };
}
