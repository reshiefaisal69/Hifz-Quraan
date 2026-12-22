import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SettingsPanel } from "./SettingsPanel";
import { mockQuranApi } from "../../tests/render";
import { DEFAULT_SETTINGS, SETTINGS_KEY, settingsStore } from "@/lib/store/settings";
import { clearAsyncCacheForTests } from "./useAsync";

describe("SettingsPanel", () => {
  beforeEach(() => {
    clearAsyncCacheForTests();
    settingsStore.set(DEFAULT_SETTINGS);
    mockQuranApi({
      "resources/translations": {
        translations: [
          { id: 131, name: "The Clear Quran", author_name: "Dr. Mustafa Khattab", language_name: "english" },
          { id: 20, name: "Saheeh International", author_name: "Saheeh International", language_name: "english" },
          { id: 97, name: "Tafheem ul Quran", author_name: "Abul A'la Maududi", language_name: "urdu" },
        ],
      },
      "resources/recitations": { recitations: [{ id: 7, reciter_name: "Mishari Rashid al-`Afasy", style: null }, { id: 1, reciter_name: "AbdulBaset AbdulSamad", style: "Mujawwad" }] },
      "resources/tafsirs": { tafsirs: [{ id: 169, name: "Ibn Kathir (Abridged)", author_name: "Hafiz Ibn Kathir", language_name: "english" }] },
    });
  });

  const saved = () => JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}");

  it("changes theme, script and font size", () => {
    render(<SettingsPanel onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Sepia" }));
    fireEvent.click(screen.getByRole("button", { name: "IndoPak" }));
    fireEvent.click(screen.getByRole("button", { name: "Increase arabic font size" }));
    expect(saved()).toMatchObject({ theme: "sepia", script: "indopak", arabicFontSize: DEFAULT_SETTINGS.arabicFontSize + 1 });
  });

  it("adds and filters translations", async () => {
    render(<SettingsPanel onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Filter translations"), { target: { value: "urdu" } });
    const urdu = await screen.findByRole("checkbox", { name: /Tafheem ul Quran/ });
    expect(screen.queryByRole("checkbox", { name: /Saheeh/ })).not.toBeInTheDocument();
    fireEvent.click(urdu);
    expect(saved().translationIds).toEqual([131, 97]);
  });

  it("picks a reciter and repeat count", async () => {
    render(<SettingsPanel onClose={() => {}} />);
    const select = await screen.findByLabelText("Reciter");
    await screen.findByRole("option", { name: /AbdulBaset/ });
    fireEvent.change(select, { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Increase repeat each verse" }));
    expect(saved()).toMatchObject({ recitationId: 1, verseRepeat: 2 });
  });

  it("closes with Escape and resets", () => {
    let closed = false;
    settingsStore.set({ ...DEFAULT_SETTINGS, theme: "dark" });
    render(<SettingsPanel onClose={() => (closed = true)} />);
    fireEvent.click(screen.getByRole("button", { name: "Reset all settings" }));
    expect(saved().theme).toBe("system");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(closed).toBe(true);
  });
});
