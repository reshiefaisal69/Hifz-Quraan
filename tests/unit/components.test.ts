import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick, shallowRef } from "vue";
import { chapters, makeVerse } from "../fixtures/data";
import { DEFAULT_SETTINGS } from "../../shared/lib/store/settings";

vi.mock("~/composables/useQuranData", () => ({
  useChapters: () => ({ data: shallowRef(chapters) }),
  nuxtFetcher: vi.fn(),
}));
vi.mock("~/utils/audioSources", () => ({
  useReciterList: () => shallowRef([
    { key: "qa:7", source: "qa", sourceId: "7", name: "Mishary Rashid Alafasy", style: "Murattal", provider: "", chapterFiles: false, exportable: false },
    { key: "in:ar.husary", source: "in", sourceId: "ar.husary", name: "Mahmoud Khalil Al-Husary", style: "Murattal", provider: "", chapterFiles: false, exportable: true },
  ]),
  loadTrack: vi.fn(),
  loadReciters: vi.fn(),
}));

const { default: VerseCard } = await import("~/components/VerseCard.vue");
const { default: PlayerDock } = await import("~/components/PlayerDock.vue");
const { default: MemoriseSheet } = await import("~/components/MemoriseSheet.vue");
const { usePlayer } = await import("~/composables/usePlayer");
const { useUi } = await import("~/composables/useUi");
const { settingsStore } = await import("../../shared/lib/store/settings");

describe("VerseCard", () => {
  const verse = makeVerse(1, 2, { translations: [{ resource_id: 20, resource_name: "Saheeh International", text: "All praise is due to Allah<sup foot_note=\"77\">1</sup>" }] });
  const mountCard = () =>
    mount(VerseCard, { props: { verse, settings: DEFAULT_SETTINGS, chapterName: "Al-Fatihah", active: false, bookmarked: false }, attachTo: document.body });

  it("shows the verse number, translation and actions", () => {
    const w = mountCard();
    expect(w.find(".roundel").text()).toBe("2");
    expect(w.text()).toContain("All praise is due to Allah");
    expect(w.find(".footnote-btn").exists()).toBe(true);
    expect(w.findAll(".verse-actions > button")).toHaveLength(3);
  });

  it("emits play, play from here and bookmark", async () => {
    const w = mountCard();
    await w.find('[aria-label="Play verse 1:2"]').trigger("click");
    await w.find('[aria-label="Play from verse 1:2"]').trigger("click");
    await w.find('[aria-label="Bookmark verse"]').trigger("click");
    expect(w.emitted("play")).toEqual([["1:2"]]);
    expect(w.emitted("playFrom")).toEqual([["1:2"]]);
    expect(w.emitted("toggleBookmark")).toEqual([["1:2"]]);
  });

  it("opens the More menu with memorise, recite, copy and tafsir", async () => {
    const w = mountCard();
    await w.find('[aria-haspopup="menu"]').trigger("click");
    const items = w.findAll('[role="menuitem"]').map((m) => m.text());
    expect(items).toEqual(["Memorise from here", "Recite from memory from here", "Copy text", "Copy link", "Tafsir"]);
    await w.findAll('[role="menuitem"]')[0]!.trigger("click");
    expect(w.emitted("memorise")).toEqual([["1:2"]]);
    await flushPromises();
    expect(w.find('[role="menu"]').exists()).toBe(false);
  });
});

describe("PlayerDock", () => {
  beforeEach(() => usePlayer().player.stop());

  it("is hidden until something plays", () => {
    const w = mount(PlayerDock);
    expect(w.find(".dock").exists()).toBe(false);
  });

  it("shows verse, round and repeat progress", async () => {
    const { player } = usePlayer();
    Object.assign(player.state, {
      status: "playing",
      label: "An-Nazi'at 79:20-36",
      reciterName: "Mahmoud Khalil Al-Husary",
      progress: { verseKey: "79:22", verse: 3, verses: 17, repeat: 2, repeats: 5, round: 1, rounds: 0 },
      request: { parts: [{ chapter: 79, from: 20, to: 36 }], label: "x", reciterKey: "in:ar.husary", reciterName: "x", repeat: { verseRepeat: 5, rangeRepeat: 0 } },
    });
    const w = mount(PlayerDock);
    await nextTick();
    expect(w.text()).toContain("Verse 79:22, 3 of 17, round 1");
    expect(w.text()).toContain("Repeat 2 of 5");
    expect(w.findAll(".dot.is-on")).toHaveLength(2);
    expect(w.findAll(".rail i")).toHaveLength(17);
    expect(w.findAll(".rail i.is-done")).toHaveLength(2);
    expect((w.find('[aria-label="Times to play the selection"]').element as HTMLSelectElement).value).toBe("0");
    expect(w.find('[aria-label="Pause"]').exists()).toBe(true);
  });

  it("shows the surah intro while it plays", async () => {
    const { player } = usePlayer();
    Object.assign(player.state, {
      status: "playing",
      label: "Al-Mulk",
      reciterName: "Mishary Rashid Alafasy",
      announcing: "Surah Al-Mulk · Makki",
      progress: { verseKey: "67:1", verse: 1, verses: 30, repeat: 1, repeats: 1, round: 1, rounds: 1, intro: "name" },
      request: { parts: [{ chapter: 67, from: 1, to: 30 }], label: "x", reciterKey: "qa:7", reciterName: "x", repeat: { verseRepeat: 1, rangeRepeat: 1 } },
    });
    const w = mount(PlayerDock);
    await nextTick();
    expect(w.text()).toContain("Surah Al-Mulk · Makki");
    Object.assign(player.state, { announcing: null, progress: { ...player.state.progress!, intro: "bismillah" } });
    await nextTick();
    expect(w.find(".dock-sub").text()).toBe("Bismillah");
  });
});

describe("MemoriseSheet", () => {
  it("presets a range and keeps from before to", async () => {
    const w = mount(MemoriseSheet, { attachTo: document.body });
    useUi().openMemorise({ chapter: 112, from: 2, to: 4 });
    await flushPromises();
    const [surah, from, to] = w.findAll("select");
    expect((surah!.element as HTMLSelectElement).value).toBe("112");
    expect((from!.element as HTMLSelectElement).value).toBe("2");
    expect(from!.findAll("option")).toHaveLength(4);
    await to!.setValue("1");
    await nextTick();
    expect((from!.element as HTMLSelectElement).value).toBe("1");
    expect(w.text()).toContain("Al-Ikhlas 112:1, 1 verse");
    // Quran.com reciter: no MP3 button, and the note says why.
    expect(w.text()).not.toContain("Save MP3");
    expect(w.text()).toContain("Quran.com recitations stay inside the app");
    useUi().closeMemorise();
    w.unmount();
  });

  it("offers Save MP3 for Islamic Network reciters", async () => {
    const w = mount(MemoriseSheet, { attachTo: document.body });
    useUi().openMemorise({ chapter: 112 });
    await flushPromises();
    await w.find(".picker-current").trigger("click");
    const husary = w.findAll(".picker-item").find((b) => b.text().includes("Husary"))!;
    await husary.trigger("click");
    expect(w.text()).toContain("Save MP3");
    useUi().closeMemorise();
    w.unmount();
  });

  it("offers the surah intro for a passage from verse 1, with separate choices when repeating", async () => {
    settingsStore.set({ ...settingsStore.get(), verseRepeat: 1, rangeRepeat: 1 });
    const w = mount(MemoriseSheet, { attachTo: document.body });
    useUi().openMemorise({ chapter: 67, from: 1, to: 30 });
    await flushPromises();
    const fieldset = () => w.find(".intro-choices");
    expect(fieldset().find("legend").text()).toBe("Before the surah");
    let boxes = fieldset().findAll("input");
    expect(boxes.map((b) => (b.element as HTMLInputElement).checked)).toEqual([true, true]);

    // Repeating: off by default, and turning one on is kept for repeating only.
    await w.findAll("select")[3]!.setValue("3");
    await nextTick();
    expect(fieldset().find("legend").text()).toBe("Before the surah, when repeating");
    boxes = fieldset().findAll("input");
    expect(boxes.map((b) => (b.element as HTMLInputElement).checked)).toEqual([false, false]);
    await boxes[1]!.setValue(true);
    expect(settingsStore.get().surahIntro).toEqual({ listen: { name: true, bismillah: true }, repeat: { name: false, bismillah: true } });

    // Not from verse 1: nothing to choose.
    await w.findAll("select")[1]!.setValue("2");
    await nextTick();
    expect(fieldset().exists()).toBe(false);
    useUi().closeMemorise();
    w.unmount();
    settingsStore.set({ ...settingsStore.get(), surahIntro: DEFAULT_SETTINGS.surahIntro });
  });
});
