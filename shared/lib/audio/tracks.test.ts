import { describe, expect, it } from "vitest";
import { ayahTrackFromFiles, chapterTrackFromAudio, filesForRange, globalAyahNumber, islamicNetworkTrack, versesInRange } from "./tracks";

describe("globalAyahNumber", () => {
  it("counts verses across the Quran", () => {
    expect(globalAyahNumber(1, 1)).toBe(1);
    expect(globalAyahNumber(2, 1)).toBe(8);
    expect(globalAyahNumber(79, 20)).toBe(5732);
    expect(globalAyahNumber(114, 6)).toBe(6236);
    expect(globalAyahNumber(1, 8)).toBeNull();
    expect(globalAyahNumber(115, 1)).toBeNull();
  });
});

describe("islamicNetworkTrack", () => {
  it("builds one file per verse at the edition's bitrate", () => {
    const t = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!;
    expect(t.verses).toHaveLength(46);
    expect(t.verses[19]).toEqual({ verseKey: "79:20", url: "https://cdn.islamic.network/quran/audio/128/ar.alafasy/5732.mp3", startMs: null, endMs: null });
    expect(islamicNetworkTrack("in:ar.nope", "ar.nope", 1)).toBeNull();
  });
});

describe("ayahTrackFromFiles", () => {
  it("keeps this surah's safe files in order", () => {
    const t = ayahTrackFromFiles("qa:7", 1, {
      audio_files: [
        { verse_key: "1:2", url: "https://verses.quran.com/Alafasy/mp3/001002.mp3" },
        { verse_key: "1:1", url: "Alafasy/mp3/001001.mp3" },
        { verse_key: "1:3", url: "javascript:alert(1)" },
        { verse_key: "2:1", url: "https://x.test/a.mp3" },
        { verse_key: "1:2", url: "https://dup.test/a.mp3" },
      ],
    });
    expect(t.verses.map((v) => [v.verseKey, v.url])).toEqual([
      ["1:1", "https://verses.quran.com/Alafasy/mp3/001001.mp3"],
      ["1:2", "https://verses.quran.com/Alafasy/mp3/001002.mp3"],
    ]);
  });
});

describe("chapterTrackFromAudio", () => {
  const body = (timings: unknown, field = "timestamps") => ({
    audio_file: { audio_url: "//download.quranicaudio.com/q/079.mp3", file_size: 5_000_000, [field]: timings },
  });

  it("reads verse timings from either field name", () => {
    const timings = [
      { verse_key: "79:2", timestamp_from: 4000, timestamp_to: 8000 },
      { verse_key: "79:1", timestamp_from: 0, timestamp_to: 4000 },
    ];
    for (const field of ["timestamps", "verse_timings"]) {
      const t = chapterTrackFromAudio("qc:3", 79, body(timings, field))!;
      expect(t.singleFile).toBe(true);
      expect(t.hasTimings).toBe(true);
      expect(t.fileSize).toBe(5_000_000);
      expect(t.verses.map((v) => [v.verseKey, v.startMs, v.endMs, v.url])).toEqual([
        ["79:1", 0, 4000, "https://download.quranicaudio.com/q/079.mp3"],
        ["79:2", 4000, 8000, "https://download.quranicaudio.com/q/079.mp3"],
      ]);
    }
  });

  it("drops broken timings and falls back to the whole surah without any", () => {
    const t = chapterTrackFromAudio("qc:3", 79, body([{ verse_key: "79:1", timestamp_from: 10, timestamp_to: 5 }, { verse_key: "80:1", timestamp_from: 0, timestamp_to: 9 }]))!;
    expect(t.hasTimings).toBe(false);
    expect(t.verses).toEqual([{ verseKey: "79:1", url: "https://download.quranicaudio.com/q/079.mp3", startMs: null, endMs: null }]);
    expect(chapterTrackFromAudio("qc:3", 79, { audio_file: { audio_url: "javascript:x" } })).toBeNull();
    expect(chapterTrackFromAudio("qc:3", 79, {})).toBeNull();
  });
});

describe("ranges", () => {
  it("selects verses and their distinct files", () => {
    const t = islamicNetworkTrack("in:ar.alafasy", "ar.alafasy", 79)!;
    expect(versesInRange(t, 20, 36)).toHaveLength(17);
    expect(filesForRange(t, 20, 22)).toHaveLength(3);
    const c = chapterTrackFromAudio("qc:3", 79, {
      audio_file: { audio_url: "https://a.test/079.mp3", timestamps: [1, 2, 3].map((n) => ({ verse_key: `79:${n}`, timestamp_from: n * 1000, timestamp_to: n * 1000 + 1000 })) },
    })!;
    expect(filesForRange(c, 1, 3)).toEqual(["https://a.test/079.mp3"]);
  });
});
