import { describe, expect, it } from "vitest";
import { absolutizeAudio } from "./audioRewrite";

describe("absolutizeAudio", () => {
  it("makes audio URLs absolute and drops unusable entries", () => {
    const out = absolutizeAudio(
      {
        audio_files: [
          { verse_key: "1:1", url: "Alafasy/mp3/001001.mp3" },
          { verse_key: "1:2", url: "javascript:alert(1)" },
          { url: "x.mp3" },
        ],
        meta: { reciter_name: "Example" },
      },
      "https://verses.example/",
    );
    expect(out).toEqual({
      audio_files: [{ verse_key: "1:1", url: "https://verses.example/Alafasy/mp3/001001.mp3" }],
      meta: { reciter_name: "Example" },
    });
  });

  it("leaves other bodies alone", () => {
    expect(absolutizeAudio({ other: 1 }, "https://x/")).toEqual({ other: 1 });
    expect(absolutizeAudio(null, "https://x/")).toBeNull();
  });
});
