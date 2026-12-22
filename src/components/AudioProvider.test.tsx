import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AudioProvider, useAudio } from "./AudioProvider";
import { mockQuranApi } from "../../tests/render";
import { DEFAULT_SETTINGS, settingsStore } from "@/lib/store/settings";

function Probe() {
  const a = useAudio();
  return (
    <div>
      <output data-testid="state">{`${a.currentVerseKey ?? "-"}|${a.index}|${a.queue.length}|${a.playing}|${a.error ?? ""}`}</output>
      <button onClick={() => a.play({ source: { kind: "chapter", id: 1 }, label: "Al-Fatihah" })}>all</button>
      <button onClick={() => a.play({ source: { kind: "chapter", id: 1 }, from: "1:2", to: "1:3", label: "range" })}>range</button>
      <button onClick={a.next}>next</button>
      <button onClick={a.previous}>prev</button>
      <button onClick={a.stop}>stop</button>
      <button onClick={() => a.playWord("wbw/001_001_001.mp3")}>word</button>
    </div>
  );
}

const state = () => screen.getByTestId("state").textContent;

describe("AudioProvider", () => {
  let media: HTMLMediaElement[];
  beforeEach(() => {
    media = [];
    vi.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      media.push(this);
      return Promise.resolve();
    });
    mockQuranApi({
      "quran/recitations/7": {
        audio_files: [1, 2, 3, 4].map((n) => ({ verse_key: `1:${n}`, url: `https://v.example/00100${n}.mp3` })),
      },
      "quran/recitations/9": { audio_files: [] },
    });
  });

  it("plays verses in order and moves on when each ends", async () => {
    settingsStore.set(DEFAULT_SETTINGS);
    render(<AudioProvider><Probe /></AudioProvider>);
    await act(async () => fireEvent.click(screen.getByText("all")));
    await waitFor(() => expect(state()).toBe("1:1|0|4|true|"));
    const el = media[0]!;
    expect(el.src).toBe("https://v.example/001001.mp3");
    act(() => el.dispatchEvent(new Event("ended")));
    await waitFor(() => expect(state()).toMatch(/^1:2\|1\|4/));
    expect(el.src).toBe("https://v.example/001002.mp3");
  });

  it("repeats each verse and skips repeats with next and previous", async () => {
    settingsStore.set({ ...DEFAULT_SETTINGS, verseRepeat: 3, playbackRate: 1.5 });
    render(<AudioProvider><Probe /></AudioProvider>);
    await act(async () => fireEvent.click(screen.getByText("range")));
    await waitFor(() => expect(state()).toBe("1:2|0|6|true|"));
    expect(media[0]!.playbackRate).toBe(1.5);
    act(() => media[0]!.dispatchEvent(new Event("ended")));
    await waitFor(() => expect(state()).toMatch(/^1:2\|1\|/));
    fireEvent.click(screen.getByText("next"));
    await waitFor(() => expect(state()).toMatch(/^1:3\|3\|/));
    fireEvent.click(screen.getByText("prev"));
    await waitFor(() => expect(state()).toMatch(/^1:2\|0\|/));
  });

  it("stops at the end and on stop", async () => {
    settingsStore.set(DEFAULT_SETTINGS);
    render(<AudioProvider><Probe /></AudioProvider>);
    await act(async () => fireEvent.click(screen.getByText("range")));
    await waitFor(() => expect(state()).toMatch(/^1:2/));
    act(() => media[0]!.dispatchEvent(new Event("ended")));
    act(() => media[0]!.dispatchEvent(new Event("ended")));
    await waitFor(() => expect(state()).toBe("1:3|1|2|false|"));
    fireEvent.click(screen.getByText("stop"));
    expect(state()).toBe("-|0|0|false|");
  });

  it("reports when a reciter has no audio", async () => {
    settingsStore.set({ ...DEFAULT_SETTINGS, recitationId: 9 });
    render(<AudioProvider><Probe /></AudioProvider>);
    await act(async () => fireEvent.click(screen.getByText("all")));
    await waitFor(() => expect(state()).toContain("No recitation audio"));
  });

  it("plays a single word from the word audio host", async () => {
    settingsStore.set(DEFAULT_SETTINGS);
    render(<AudioProvider><Probe /></AudioProvider>);
    fireEvent.click(screen.getByText("word"));
    await waitFor(() => expect(media.at(-1)?.src).toBe("https://audio.qurancdn.com/wbw/001_001_001.mp3"));
  });
});
