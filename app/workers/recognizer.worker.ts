// Runs the speech model off the main thread, so the page stays smooth while
// a recitation is being checked.

import { RECITE_MODEL, TRANSFORMERS_URL, decodeOptions } from "#shared/lib/recite/model";
import type { WorkerRequest, WorkerResponse } from "~/utils/recite/protocol";

/** The parts of Transformers.js used here. */
interface TransformersModule {
  env: { allowLocalModels: boolean; useBrowserCache: boolean };
  pipeline: (
    task: "automatic-speech-recognition",
    model: string,
    options: {
      revision: string;
      device: "webgpu" | "wasm";
      dtype: Record<string, string>;
      progress_callback: (p: { status: string; loaded?: number; total?: number }) => void;
    },
  ) => Promise<Transcriber>;
}
type Transcriber = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;

const scope = self as unknown as { postMessage: (m: WorkerResponse) => void; onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null };
const post = (m: WorkerResponse) => scope.postMessage(m);

let ready: Promise<Transcriber> | null = null;

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function load(): Promise<Transcriber> {
  const t = (await import(/* @vite-ignore */ TRANSFORMERS_URL)) as TransformersModule;
  t.env.allowLocalModels = false;
  t.env.useBrowserCache = true;
  const make = (device: "webgpu" | "wasm") =>
    t.pipeline("automatic-speech-recognition", RECITE_MODEL.id, {
      revision: RECITE_MODEL.revision,
      device,
      dtype: { ...(device === "webgpu" ? RECITE_MODEL.gpuDtype : RECITE_MODEL.dtype) },
      progress_callback: (p) => {
        if (p.status === "progress_total" && typeof p.loaded === "number" && typeof p.total === "number") {
          post({ type: "progress", loaded: p.loaded, total: p.total });
        }
      },
    });
  if (await hasWebGpu()) {
    try {
      const tr = await make("webgpu");
      await warmUp(tr);
      post({ type: "ready", device: "webgpu" });
      return tr;
    } catch {
      // Some phones list a GPU that can't run the model: use the processor instead.
    }
  }
  const tr = await make("wasm");
  await warmUp(tr);
  post({ type: "ready", device: "wasm" });
  return tr;
}

/** Most of a model's first run is one-off set-up; do it now rather than on the first verse. */
async function warmUp(tr: Transcriber): Promise<void> {
  await tr(new Float32Array(16000), { ...decodeOptions(1), max_new_tokens: 4 });
}

scope.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "load") {
    ready ??= load();
    try {
      await ready;
    } catch (err) {
      ready = null;
      post({ type: "error", message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  if (msg.type === "transcribe") {
    try {
      ready ??= load();
      const tr = await ready;
      const started = performance.now();
      const out = await tr(msg.audio, decodeOptions(msg.audio.length / 16000));
      const text = Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text;
      post({ type: "result", id: msg.id, text, ms: Math.round(performance.now() - started) });
    } catch (err) {
      post({ type: "failed", id: msg.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
};
