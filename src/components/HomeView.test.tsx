import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { HomeView } from "./HomeView";
import { chapters } from "../../tests/fixtures/data";
import { readingStore, EMPTY_READING_STATE } from "@/lib/store/bookmarks";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const juzs = [{ id: 1, juz_number: 1, verse_mapping: { "1": "1-7", "2": "1-141" }, first_verse_id: 1, last_verse_id: 148, verses_count: 148 }];

describe("HomeView", () => {
  it("lists surahs and sorts them", () => {
    render(<HomeView chapters={chapters} juzs={juzs} />);
    const links = () => screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/surah/"));
    expect(links()[0]).toHaveAttribute("href", "/surah/1");
    fireEvent.change(screen.getByLabelText("Sort surahs"), { target: { value: "desc" } });
    expect(links()[0]).toHaveAttribute("href", "/surah/112");
    fireEvent.change(screen.getByLabelText("Sort surahs"), { target: { value: "revelation" } });
    expect(links()[0]).toHaveAttribute("href", "/surah/1");
    expect(links()[1]).toHaveAttribute("href", "/surah/112");
  });

  it("shows juz with the surahs they cover", () => {
    render(<HomeView chapters={chapters} juzs={juzs} />);
    fireEvent.click(screen.getByRole("tab", { name: "Juz" }));
    expect(screen.getByText("Al-Fatihah 1-7, Al-Baqarah 1-141")).toBeInTheDocument();
  });

  it("offers quick results and goes to the first on Enter", () => {
    render(<HomeView chapters={chapters} juzs={juzs} />);
    const input = screen.getByLabelText("Search the Quran");
    fireEvent.change(input, { target: { value: "2:255" } });
    expect(screen.getByRole("link", { name: "Al-Baqarah 2:255" })).toHaveAttribute("href", "/surah/2?verse=255");
    fireEvent.submit(input.closest("form")!);
    expect(push).toHaveBeenCalledWith("/surah/2?verse=255");
    fireEvent.change(input, { target: { value: "mercy" } });
    fireEvent.submit(input.closest("form")!);
    expect(push).toHaveBeenLastCalledWith("/search?q=mercy");
  });

  it("offers to continue reading", () => {
    readingStore.set({ ...EMPTY_READING_STATE, lastRead: { verseKey: "36:12", at: 1 } });
    render(<HomeView chapters={chapters} juzs={juzs} />);
    expect(screen.getByRole("link", { name: "Ya-Sin 36:12" })).toHaveAttribute("href", "/surah/36?verse=12");
  });

  it("explains when the surah list couldn't load", () => {
    render(<HomeView chapters={null} juzs={null} />);
    expect(screen.getByRole("alert")).toHaveTextContent("couldn't load");
  });
});
