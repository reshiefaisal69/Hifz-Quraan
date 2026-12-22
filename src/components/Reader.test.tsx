import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Reader } from "./Reader";
import { chapters, makeVerse } from "../../tests/fixtures/data";
import { mockQuranApi, renderWithProviders } from "../../tests/render";
import { READING_KEY } from "@/lib/store/bookmarks";
import { settingsStore, DEFAULT_SETTINGS } from "@/lib/store/settings";
import { readingStore, EMPTY_READING_STATE } from "@/lib/store/bookmarks";

function versesPage(page: number) {
  const start = page === 1 ? 1 : 51;
  const end = page === 1 ? 50 : 60;
  return {
    verses: Array.from({ length: end - start + 1 }, (_, i) => makeVerse(2, start + i, { page_number: 2 + Math.floor((start + i) / 10) })),
    pagination: { per_page: 50, current_page: page, next_page: page === 1 ? 2 : null, total_pages: 2, total_records: 60 },
  };
}

describe("Reader", () => {
  let calls: URL[];
  beforeEach(() => {
    settingsStore.set(DEFAULT_SETTINGS);
    readingStore.set(EMPTY_READING_STATE);
    calls = mockQuranApi({
      "verses/by_chapter/2": (url: URL) => versesPage(Number(url.searchParams.get("page") ?? 1)),
      "quran/recitations/7": { audio_files: [{ verse_key: "2:1", url: "https://v.example/002001.mp3" }, { verse_key: "2:2", url: "https://v.example/002002.mp3" }] },
    });
  });

  it("loads verses page by page with the chosen translation", async () => {
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="Surah Al-Baqarah" />);
    expect(await screen.findByText("Translation of 2:1")).toBeInTheDocument();
    expect(screen.queryByText("Translation of 2:51")).not.toBeInTheDocument();
    const first = calls.find((u) => u.pathname.endsWith("verses/by_chapter/2"))!;
    expect(first.searchParams.get("translations")).toBe("131");
    expect(first.searchParams.get("words")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Load more verses" }));
    expect(await screen.findByText("Translation of 2:60")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more verses" })).not.toBeInTheDocument();
  });

  it("keeps loading until the requested verse is there", async () => {
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} startAt="2:55" playLabel="x" />);
    expect(await screen.findByText("Translation of 2:55")).toBeInTheDocument();
  });

  it("asks for transliteration when it's turned on", async () => {
    settingsStore.set({ ...DEFAULT_SETTINGS, showTransliteration: true, translationIds: [131, 20] });
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="x" />);
    await screen.findByText("Translation of 2:1");
    const first = calls.find((u) => u.pathname.endsWith("verses/by_chapter/2"))!;
    expect(first.searchParams.get("translations")).toBe("131,20,57");
  });

  it("switches to the reading view", async () => {
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="x" />);
    await screen.findByText("Translation of 2:1");
    fireEvent.click(screen.getByRole("button", { name: "Reading" }));
    expect(screen.queryByText("Translation of 2:1")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Verse 2:1. Play" })).toBeInTheDocument();
    expect(screen.getAllByRole("region", { name: /^Page \d+$/ }).length).toBeGreaterThan(1);
  });

  it("saves bookmarks on this device", async () => {
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="x" />);
    await screen.findByText("Translation of 2:1");
    fireEvent.click(within("2:3").getByRole("button", { name: "Bookmark verse" }));
    expect(JSON.parse(window.localStorage.getItem(READING_KEY)!).bookmarks[0].verseKey).toBe("2:3");
    expect(within("2:3").getByRole("button", { name: "Remove bookmark" })).toHaveAttribute("aria-pressed", "true");
  });

  it("plays the surah and highlights the verse being recited", async () => {
    const play = vi.spyOn(window.HTMLMediaElement.prototype, "play");
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="Surah Al-Baqarah" />);
    await screen.findByText("Translation of 2:1");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Listen" }));
    });
    await waitFor(() => expect(play).toHaveBeenCalled());
    expect(calls.some((u) => u.pathname.endsWith("quran/recitations/7") && u.searchParams.get("chapter_number") === "2")).toBe(true);
    await waitFor(() => expect(document.getElementById("verse-2:1")).toHaveClass("is-active"));
    expect(screen.getByRole("region", { name: "Audio player" })).toHaveTextContent("Verse 2:1");
  });

  it("shows an error with a retry", async () => {
    mockQuranApi({});
    renderWithProviders(<Reader source={{ kind: "chapter", id: 2 }} chapters={chapters} playLabel="x" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not found");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

function within(verseKey: string) {
  const el = document.getElementById(`verse-${verseKey}`);
  if (!el) throw new Error(`verse ${verseKey} not rendered`);
  return {
    getByRole: (role: string, opts: { name: string }) => {
      const found = [...el.querySelectorAll<HTMLElement>("button, a")].find((b) => b.getAttribute("aria-label") === opts.name);
      if (!found) throw new Error(`no ${role} named ${opts.name} in ${verseKey}`);
      return found;
    },
  };
}
