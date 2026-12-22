import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { VerseCard } from "./VerseCard";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/store/settings";
import { makeVerse } from "../../tests/fixtures/data";
import { mockQuranApi, renderWithProviders } from "../../tests/render";

const verse = makeVerse(1, 2, {
  translations: [
    { resource_id: 131, resource_name: "Dr. Mustafa Khattab", text: "All praise is for Allah<sup foot_note=55>1</sup>" },
    { resource_id: 57, resource_name: "Transliteration", text: "Alhamdu lillahi" },
  ],
});

function renderCard(settings: Partial<Settings> = {}, props: Partial<Parameters<typeof VerseCard>[0]> = {}) {
  const onToggleBookmark = vi.fn();
  renderWithProviders(
    <VerseCard
      verse={verse}
      settings={{ ...DEFAULT_SETTINGS, ...settings }}
      chapterName="Al-Fatihah"
      source={{ kind: "chapter", id: 1 }}
      active={false}
      bookmarked={false}
      onToggleBookmark={onToggleBookmark}
      {...props}
    />,
  );
  return { onToggleBookmark };
}

describe("VerseCard", () => {
  beforeEach(() => {
    mockQuranApi({ "foot_notes/55": { foot_note: { id: 55, text: "A footnote." } } });
  });

  it("shows the Arabic words, the translation and its name", () => {
    renderCard();
    expect(screen.getByRole("button", { name: /بِسْمِ: In \(the\) name/ })).toBeInTheDocument();
    expect(screen.getByText(/All praise is for Allah/)).toBeInTheDocument();
    expect(screen.getByText("Dr. Mustafa Khattab")).toBeInTheDocument();
    expect(screen.queryByText("Alhamdu lillahi")).not.toBeInTheDocument();
  });

  it("shows transliteration and inline word by word when turned on", () => {
    renderCard({ showTransliteration: true, wordByWordInline: { translation: true, transliteration: true }, wordTooltip: "none" });
    expect(screen.getByText("Alhamdu lillahi")).toBeInTheDocument();
    expect(screen.getByText("In (the) name")).toBeInTheDocument();
    expect(screen.getByText("bis'mi")).toBeInTheDocument();
  });

  it("uses the IndoPak and tajweed scripts", () => {
    const { unmount } = renderWithProviders(
      <VerseCard verse={verse} settings={{ ...DEFAULT_SETTINGS, script: "indopak" }} chapterName="x" source={{ kind: "chapter", id: 1 }} active={false} bookmarked={false} onToggleBookmark={() => {}} />,
    );
    expect(screen.getByText("بِسۡمِ")).toBeInTheDocument();
    unmount();
    const { container } = renderWithProviders(
      <VerseCard verse={verse} settings={{ ...DEFAULT_SETTINGS, script: "tajweed" }} chapterName="x" source={{ kind: "chapter", id: 1 }} active={false} bookmarked={false} onToggleBookmark={() => {}} />,
    );
    expect(container.querySelector(".tj-ham_wasl")?.textContent).toBe("ٱ");
  });

  it("toggles the bookmark and links to the tafsir", () => {
    const { onToggleBookmark } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Bookmark verse" }));
    expect(onToggleBookmark).toHaveBeenCalledWith("1:2");
    expect(screen.getByRole("link", { name: "Tafsir of verse 1:2" })).toHaveAttribute("href", "/tafsir/1:2");
  });

  it("loads a footnote when its marker is clicked", async () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Footnote 1" }));
    await waitFor(() => expect(screen.getByRole("note")).toHaveTextContent("A footnote."));
  });

  it("copies the verse with its reference", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Copy verse text" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain("آية 2");
    expect(text).toContain("All praise is for Allah");
    expect(text).not.toContain("<sup");
    expect(text).toContain("Al-Fatihah 1:2");
  });
});
