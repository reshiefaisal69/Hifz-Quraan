"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Chapter, Verse } from "@/lib/quran/types";
import type { VerseSource } from "@/lib/quran/api";
import { TRANSLITERATION_RESOURCE_ID } from "@/lib/quran/constants";
import { useReadingState, useSettings } from "@/lib/store/hooks";
import { setLastRead, toggleBookmark } from "@/lib/store/bookmarks";
import { useAudio } from "./AudioProvider";
import { useSettingsDrawer } from "./SettingsPanel";
import { useVersePages } from "./useVersePages";
import { VerseCard } from "./VerseCard";
import { ReadingView } from "./ReadingView";
import { PlayIcon, SettingsIcon } from "./Icons";

export interface ReaderProps {
  source: VerseSource;
  /** Chapters by id, for names in juz and page views. */
  chapters: Chapter[];
  /** Verse key to scroll to once it has loaded, e.g. "2:255". */
  startAt?: string;
  playLabel: string;
}

export function Reader({ source, chapters, startAt, playLabel }: ReaderProps) {
  const [settings, setSettings] = useSettings();
  const [reading, setReading] = useReadingState();
  const audio = useAudio();
  const { setOpen } = useSettingsDrawer();
  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters]);

  const translationIds = useMemo(() => {
    const ids = [...settings.translationIds];
    if (settings.showTransliteration && !ids.includes(TRANSLITERATION_RESOURCE_ID)) ids.push(TRANSLITERATION_RESOURCE_ID);
    return ids;
  }, [settings.translationIds, settings.showTransliteration]);

  const pages = useVersePages(source, translationIds);
  const bookmarked = useMemo(() => new Set(reading.bookmarks.map((b) => b.verseKey)), [reading.bookmarks]);
  const onToggleBookmark = useCallback((key: string) => setReading((s) => toggleBookmark(s, key)), [setReading]);

  // Keep loading until the requested verse is on screen, then scroll to it.
  const scrolledTo = useRef<string | null>(null);
  const targetLoaded = startAt ? pages.verses.some((v) => v.verse_key === startAt) : false;
  useEffect(() => {
    if (!startAt || scrolledTo.current === startAt || pages.loading || pages.error) return;
    if (targetLoaded) {
      document.getElementById(`verse-${startAt}`)?.scrollIntoView({ block: "start" });
      scrolledTo.current = startAt;
    } else if (pages.hasMore) {
      pages.loadMore();
    }
  }, [startAt, targetLoaded, pages]);

  // Infinite scroll.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !pages.hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && pages.loadMore(), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [pages]);

  // Remember the last verse read on this device.
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).map((e) => (e.target as HTMLElement).dataset.verseKey);
        const key = visible[0];
        if (key) setReading((s) => setLastRead(s, key));
      },
      { threshold: 0.6 },
    );
    root.querySelectorAll("[data-verse-key]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages.verses, settings.readingMode, setReading]);

  // Follow the recitation.
  const activeKey = audio.currentVerseKey;
  useEffect(() => {
    if (!activeKey || !settings.autoScroll) return;
    document.getElementById(`verse-${activeKey}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [activeKey, settings.autoScroll]);

  const nameOf = (v: Verse) => chapterMap.get(Number(v.verse_key.split(":")[0]))?.name_simple ?? "Surah";

  return (
    <div ref={containerRef}>
      <div className="reader-toolbar">
        <button type="button" className="btn btn-primary" onClick={() => audio.play({ source, label: playLabel })}>
          <PlayIcon /> Listen
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={settings.readingMode === "translation"}
          onClick={() => setSettings((s) => ({ ...s, readingMode: "translation" }))}
        >
          Verse by verse
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={settings.readingMode === "reading"}
          onClick={() => setSettings((s) => ({ ...s, readingMode: "reading" }))}
        >
          Reading
        </button>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <SettingsIcon /> Settings
        </button>
      </div>

      {settings.readingMode === "reading" ? (
        <ReadingView
          verses={pages.verses}
          settings={settings}
          chapters={chapterMap}
          activeKey={activeKey}
          showSurahHeadings={source.kind !== "chapter"}
          onVerseClick={(v) => audio.play({ source: { kind: "chapter", id: Number(v.verse_key.split(":")[0]) }, from: v.verse_key, to: v.verse_key, label: `${nameOf(v)} ${v.verse_key}` })}
        />
      ) : (
        pages.verses.map((v) => {
          const chapter = chapterMap.get(Number(v.verse_key.split(":")[0]));
          return (
            <div key={v.verse_key}>
              {source.kind !== "chapter" && v.verse_number === 1 && chapter ? (
                <div className="surah-divider">
                  <span className="chapter-arabic">{chapter.name_arabic}</span>
                  <strong>{chapter.name_simple}</strong>
                </div>
              ) : null}
              <VerseCard
                verse={v}
                settings={settings}
                chapterName={chapter?.name_simple ?? "Surah"}
                source={source}
                active={activeKey === v.verse_key}
                bookmarked={bookmarked.has(v.verse_key)}
                onToggleBookmark={onToggleBookmark}
              />
            </div>
          );
        })
      )}

      {pages.error ? (
        <div className="notice error" role="alert">
          {pages.error}{" "}
          <button type="button" className="btn" onClick={pages.retry}>Try again</button>
        </div>
      ) : null}
      {pages.loading || (pages.verses.length === 0 && pages.hasMore && !pages.error) ? (
        <p className="loading" role="status">Loading verses…</p>
      ) : null}
      {pages.hasMore && pages.verses.length > 0 && !pages.loading && !pages.error ? (
        <div ref={sentinel} className="loading">
          <button type="button" className="btn" onClick={pages.loadMore}>Load more verses</button>
        </div>
      ) : null}
    </div>
  );
}
