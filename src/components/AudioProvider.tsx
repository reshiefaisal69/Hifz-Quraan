"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { browserFetcher, getAudioFiles, type VerseSource } from "@/lib/quran/api";
import { buildPlayQueue, resolveWordAudioUrl, type QueueItem } from "@/lib/quran/audio";
import { useSettings } from "@/lib/store/hooks";

export interface PlayRequest {
  source: VerseSource;
  /** Inclusive verse range; omit to play the whole source. */
  from?: string;
  to?: string;
  label: string;
}

interface AudioContextValue {
  queue: QueueItem[];
  index: number;
  playing: boolean;
  loading: boolean;
  error: string | null;
  label: string | null;
  currentVerseKey: string | null;
  play(request: PlayRequest): Promise<void>;
  toggle(): void;
  stop(): void;
  next(): void;
  previous(): void;
  playWord(audioUrl: string | null | undefined): void;
}

const AudioCtx = createContext<AudioContextValue | null>(null);

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error("useAudio must be used inside <AudioProvider>");
  return ctx;
}

export function AudioProvider({ children }: { children: ReactNode }) {
  const [settings] = useSettings();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const requestId = useRef(0);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [index, setIndexState] = useState(0);
  const indexRef = useRef(0);
  const setIndex = useCallback((i: number) => {
    indexRef.current = i;
    setIndexState(i);
  }, []);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(null);

  const getAudio = useCallback(() => {
    if (!audioRef.current) audioRef.current = new Audio();
    return audioRef.current;
  }, []);

  const startAt = useCallback(
    (items: QueueItem[], i: number) => {
      const item = items[i];
      const audio = getAudio();
      if (!item) {
        audio.pause();
        setPlaying(false);
        return;
      }
      if (audio.src !== item.url) audio.src = item.url;
      else audio.currentTime = 0;
      audio.playbackRate = settings.playbackRate;
      audio.play().then(
        () => setPlaying(true),
        () => {
          setPlaying(false);
          setError("Couldn't play this recitation. Check your connection and try again.");
        },
      );
    },
    [getAudio, settings.playbackRate],
  );

  // Advance through the queue when a verse finishes.
  useEffect(() => {
    const audio = getAudio();
    const onEnded = () => {
      const nextIndex = indexRef.current + 1;
      if (nextIndex >= queue.length) {
        setPlaying(false);
        return;
      }
      setIndex(nextIndex);
      startAt(queue, nextIndex);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, [getAudio, queue, startAt, setIndex]);

  // Apply speed changes to the verse that is playing.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = settings.playbackRate;
  }, [settings.playbackRate]);

  const play = useCallback(
    async (request: PlayRequest) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      setLabel(request.label);
      try {
        const files = await getAudioFiles(browserFetcher, settings.recitationId, request.source);
        if (id !== requestId.current) return;
        const range = request.from ? { from: request.from, to: request.to ?? request.from } : undefined;
        const items = buildPlayQueue(files, { verseRepeat: settings.verseRepeat, rangeRepeat: settings.rangeRepeat }, range);
        if (items.length === 0) throw new Error("No recitation audio was found for this selection.");
        setQueue(items);
        setIndex(0);
        startAt(items, 0);
      } catch (e) {
        if (id !== requestId.current) return;
        setQueue([]);
        setError(e instanceof Error ? e.message : "Couldn't load the recitation.");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [settings.recitationId, settings.verseRepeat, settings.rangeRepeat, startAt, setIndex],
  );

  const toggle = useCallback(() => {
    const audio = getAudio();
    if (!queue.length) return;
    if (audio.paused) {
      audio.playbackRate = settings.playbackRate;
      audio.play().catch(() => setError("Couldn't resume playback."));
    } else audio.pause();
  }, [getAudio, queue.length, settings.playbackRate]);

  const stop = useCallback(() => {
    requestId.current++;
    const audio = getAudio();
    audio.pause();
    audio.removeAttribute("src");
    setQueue([]);
    setIndex(0);
    setPlaying(false);
    setLoading(false);
    setError(null);
    setLabel(null);
  }, [getAudio, setIndex]);

  const jump = useCallback(
    (delta: number) => {
      if (!queue.length) return;
      const current = queue[index]?.verseKey;
      let i = index;
      // Skip the repeats of the current verse so next/previous move by one verse.
      do i += delta;
      while (i >= 0 && i < queue.length && queue[i]?.verseKey === current);
      if (delta < 0 && i >= 0) {
        const target = queue[i]?.verseKey;
        while (i > 0 && queue[i - 1]?.verseKey === target) i--;
      }
      if (i < 0 || i >= queue.length) return;
      setIndex(i);
      startAt(queue, i);
    },
    [index, queue, startAt, setIndex],
  );

  const playWord = useCallback(
    (audioUrl: string | null | undefined) => {
      const url = resolveWordAudioUrl(audioUrl);
      if (!url) return;
      audioRef.current?.pause();
      if (!wordAudioRef.current) wordAudioRef.current = new Audio();
      wordAudioRef.current.src = url;
      wordAudioRef.current.play().catch(() => undefined);
    },
    [],
  );

  useEffect(() => () => {
    audioRef.current?.pause();
    wordAudioRef.current?.pause();
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      queue,
      index,
      playing,
      loading,
      error,
      label,
      currentVerseKey: queue[index]?.verseKey ?? null,
      play,
      toggle,
      stop,
      next: () => jump(1),
      previous: () => jump(-1),
      playWord,
    }),
    [queue, index, playing, loading, error, label, play, toggle, stop, jump, playWord],
  );

  return <AudioCtx.Provider value={value}>{children}</AudioCtx.Provider>;
}
