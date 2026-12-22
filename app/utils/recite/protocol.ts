// Messages between the page and the speech model's worker.

export type WorkerRequest = { type: "load" } | { type: "transcribe"; id: number; audio: Float32Array };

export type WorkerResponse =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: "webgpu" | "wasm" }
  | { type: "error"; message: string }
  | { type: "result"; id: number; text: string; ms: number }
  | { type: "failed"; id: number; message: string };
