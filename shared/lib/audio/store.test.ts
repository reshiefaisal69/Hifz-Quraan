import { describe, expect, it } from "vitest";
import {
  EMPTY_INDEX, addDownload, addRecent, downloadId, downloadedTrack, formatBytes, isStored, orphaned, removeDownload, sanitizeIndex, type DownloadEntry,
} from "./store";

const u = (n: number) => `https://cdn.test/${n}.mp3`;
const entry = (id: string, urls: string[], verses = urls.map((url, i) => ({ verseKey: `79:${20 + i}`, url, startMs: null, endMs: null }))): DownloadEntry => ({
  id, reciterKey: "in:ar.alafasy", reciterName: "Alafasy", chapter: 79, chapterName: "An-Nazi'at", from: 20, to: 20 + urls.length - 1,
  urls, bytes: 10, at: 1, track: { reciterKey: "in:ar.alafasy", chapter: 79, singleFile: false, hasTimings: true, fileSize: null, verses },
});

describe("recently played", () => {
  it("keeps the newest three recitations and frees the oldest", () => {
    let idx = EMPTY_INDEX;
    idx = addRecent(idx, "a|1", u(1), 5, 1);
    idx = addRecent(idx, "b|2", u(2), 5, 2);
    idx = addRecent(idx, "c|3", u(3), 5, 3);
    idx = addRecent(idx, "a|1", u(4), 5, 4); // a becomes newest again
    const before = idx;
    idx = addRecent(idx, "d|4", u(5), 5, 5);
    expect(idx.recent.map((g) => g.key)).toEqual(["d|4", "a|1", "c|3"]);
    expect(orphaned(before, idx)).toEqual([u(2)]);
    expect(idx.recent[1]).toMatchObject({ urls: [u(1), u(4)], bytes: 10 });
  });

  it("doesn't count the same file twice", () => {
    const idx = addRecent(addRecent(EMPTY_INDEX, "a", u(1), 5, 1), "a", u(1), 5, 2);
    expect(idx.recent[0]).toMatchObject({ urls: [u(1)], bytes: 5 });
  });
});

describe("downloads", () => {
  it("keeps files that a download still needs when recent ones go", () => {
    let idx = addDownload(EMPTY_INDEX, entry("x", [u(1), u(2)]));
    idx = addRecent(idx, "a", u(1), 5, 1);
    const before = idx;
    idx = { ...idx, recent: [] };
    expect(orphaned(before, idx)).toEqual([]);
    expect(isStored(idx, u(1))).toBe(true);
    const after = removeDownload(idx, "x");
    expect(orphaned(idx, after).sort()).toEqual([u(1), u(2)]);
  });

  it("merges downloads of one surah for offline playback", () => {
    let idx = addDownload(EMPTY_INDEX, entry("x", [u(1), u(2)]));
    idx = addDownload(idx, entry("y", [u(3)], [{ verseKey: "79:30", url: u(3), startMs: null, endMs: null }]));
    expect(downloadedTrack(idx, "in:ar.alafasy", 79)?.verses.map((v) => v.verseKey)).toEqual(["79:20", "79:21", "79:30"]);
    expect(downloadedTrack(idx, "in:ar.alafasy", 80)).toBeNull();
  });

  it("cleans stored data", () => {
    const raw = {
      recent: [{ key: "a", urls: [u(1), "javascript:x", 5], bytes: -1 }, "junk"],
      downloads: [entry("x", [u(1)]), { id: "bad" }, { ...entry("y", ["http://insecure.test/a.mp3"]) }],
    };
    const idx = sanitizeIndex(raw);
    expect(idx.recent).toEqual([{ key: "a", urls: [u(1)], bytes: 0, at: 0 }]);
    expect(idx.downloads.map((d) => d.id)).toEqual(["x", "y"]);
    expect(idx.downloads[1]!.urls).toEqual([]);
    expect(idx.downloads[1]!.track.verses).toEqual([]);
    expect(sanitizeIndex(null)).toEqual(EMPTY_INDEX);
  });

  it("formats ids and sizes", () => {
    expect(downloadId("qc:3", 79, 20, 36)).toBe("qc:3|79|20-36");
    expect(formatBytes(0)).toBe("0 MB");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5.5 * 1024 * 1024)).toBe("5.5 MB");
    expect(formatBytes(30 * 1024 * 1024)).toBe("30 MB");
  });
});
