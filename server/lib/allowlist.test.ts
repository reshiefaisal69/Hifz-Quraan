import { describe, expect, it } from "vitest";
import { matchRequest } from "./allowlist";

const q = (s: string) => new URLSearchParams(s);

describe("matchRequest", () => {
  it("allows known routes", () => {
    expect(matchRequest(["chapters"], q("language=en"))?.route.name).toBe("chapters");
    expect(matchRequest(["verses", "by_chapter", "2"], q(""))?.route.name).toBe("versesByChapter");
    expect(matchRequest(["verses", "by_key", "2:255"], q(""))?.route.name).toBe("versesByKey");
    expect(matchRequest(["tafsirs", "169", "by_ayah", "1:1"], q(""))?.route.name).toBe("tafsirByAyah");
    expect(matchRequest(["quran", "recitations", "7"], q("chapter_number=1"))?.route.name).toBe("recitationAudio");
    expect(matchRequest(["foot_notes", "12345"], q(""))?.route.name).toBe("footnote");
    expect(matchRequest(["resources", "chapter_reciters"], q("language=en"))?.route.name).toBe("chapterReciters");
    const audio = matchRequest(["chapter_recitations", "12", "79"], q("segments=true&x=1"));
    expect(audio?.route.name).toBe("chapterAudio");
    expect(audio?.params.toString()).toBe("segments=true");
    expect(matchRequest(["chapter_recitations", "12"], q(""))).toBeNull();
  });

  it("refuses other paths and traversal", () => {
    expect(matchRequest(["users", "me"], q(""))).toBeNull();
    expect(matchRequest(["chapters", "..", "users"], q(""))).toBeNull();
    expect(matchRequest(["chapters", "1%2f..%2fx"], q(""))).toBeNull();
    expect(matchRequest(["verses", "by_chapter", "2", "extra"], q(""))).toBeNull();
    expect(matchRequest(["verses", "by_chapter", "abc"], q(""))).toBeNull();
    expect(matchRequest([], q(""))).toBeNull();
  });

  it("keeps only listed query parameters", () => {
    const m = matchRequest(["verses", "by_chapter", "1"], q("translations=131,20&words=true&token=secret&url=http://evil"));
    expect(m?.params.toString()).toBe("words=true&translations=131%2C20");
  });

  it("refuses unsafe parameter values", () => {
    expect(matchRequest(["verses", "by_chapter", "1"], q("translations=131&page=1;drop"))).toBeNull();
    expect(matchRequest(["verses", "by_chapter", "1"], q("fields=a b"))).toBeNull();
  });

  it("requires a bounded search query", () => {
    expect(matchRequest(["search"], q(""))).toBeNull();
    expect(matchRequest(["search"], q("q=%20%20"))).toBeNull();
    expect(matchRequest(["search"], q(`q=${"a".repeat(201)}`))).toBeNull();
    expect(matchRequest(["search"], q("q=رحمة&size=20"))?.params.get("q")).toBe("رحمة");
  });
});
