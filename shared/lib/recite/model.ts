// The speech model used to hear a recitation, and where it comes from.
//
// Tarteel's Whisper model fine-tuned on Quran recitation (Apache-2.0,
// https://huggingface.co/tarteel-ai/whisper-tiny-ar-quran), in the ONNX format
// browsers can run, published by another Hugging Face user. It is pinned to
// one version so it can't change under the app.

export const RECITE_MODEL = {
  id: "omartariq612/whisper-tiny-ar-quran-onnx",
  revision: "dd267ef0060ac2005165c8af46718d6ad984be02",
  /** On the processor: quantised files, 10.1 MB encoder + 86.8 MB decoder. */
  dtype: { encoder_model: "q8", decoder_model_merged: "q4" },
  /** On the graphics chip, quantised encoders run slowly, so the full one is used (32.9 MB). */
  gpuDtype: { encoder_model: "fp32", decoder_model_merged: "q4" },
  /** Download size shown before downloading (the larger of the two). */
  sizeMb: 120,
  credit: "Tarteel AI's whisper-tiny-ar-quran (Apache-2.0)",
} as const;

/** Transformers.js (Apache-2.0), loaded only when recite mode is used. */
export const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

/** Where Transformers.js keeps downloaded models in the browser. */
export const MODEL_CACHE = "transformers-cache";
