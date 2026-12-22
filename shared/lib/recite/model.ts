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

/**
 * How every check starts: <|startoftranscript|> <|ar|> <|transcribe|> <|notimestamps|>.
 * Tarteel trained the model with this start (Arabic, transcribe). The copy's
 * settings don't say it understands languages, so Transformers.js treats it
 * as English-only and refuses a `language` option; giving the start tokens
 * directly avoids that and makes it write Arabic.
 */
export const ARABIC_PROMPT_IDS = [50258, 50272, 50359, 50363] as const;

/**
 * Options for one check of `seconds` of audio. The answer is capped at about
 * what can be recited in that time: on noise the model can otherwise write on
 * and on, and every extra word costs time.
 */
export function decodeOptions(seconds: number): Record<string, unknown> {
  return {
    decoder_input_ids: [...ARABIC_PROMPT_IDS],
    return_timestamps: false,
    max_new_tokens: Math.min(220, Math.ceil(Math.max(0, seconds) * 8) + 12),
  };
}

/** Transformers.js (Apache-2.0), loaded only when recite mode is used. */
export const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

/** Where Transformers.js keeps downloaded models in the browser. */
export const MODEL_CACHE = "transformers-cache";
