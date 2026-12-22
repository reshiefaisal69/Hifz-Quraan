import { describe, expect, it } from "vitest";
import { ARABIC_PROMPT_IDS, decodeOptions } from "./model";

describe("decodeOptions", () => {
  it("starts every check as Arabic transcription without timestamps", () => {
    // <|startoftranscript|> <|ar|> <|transcribe|> <|notimestamps|> in Whisper's multilingual vocabulary.
    expect(ARABIC_PROMPT_IDS).toEqual([50258, 50272, 50359, 50363]);
    expect(decodeOptions(3).decoder_input_ids).toEqual([50258, 50272, 50359, 50363]);
  });

  it("never passes language or task, which Transformers.js refuses for this model", () => {
    const o = decodeOptions(5);
    expect(o).not.toHaveProperty("language");
    expect(o).not.toHaveProperty("task");
    expect(o.return_timestamps).toBe(false);
  });

  it("caps the answer by the length of the audio", () => {
    expect(decodeOptions(1).max_new_tokens).toBe(20);
    expect(decodeOptions(10).max_new_tokens).toBe(92);
    expect(decodeOptions(60).max_new_tokens).toBe(220);
    expect(decodeOptions(-1).max_new_tokens).toBe(12);
  });

  it("gives each check its own copy of the start tokens", () => {
    const a = decodeOptions(1).decoder_input_ids as number[];
    a.push(1);
    expect(decodeOptions(1).decoder_input_ids).toHaveLength(4);
  });
});
