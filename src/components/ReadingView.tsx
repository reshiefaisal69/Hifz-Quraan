"use client";

import { Fragment } from "react";
import type { Chapter, Verse } from "@/lib/quran/types";
import type { Settings } from "@/lib/store/settings";
import { RichText } from "./RichText";
import { verseArabicText } from "./VerseCard";

export interface ReadingViewProps {
  verses: Verse[];
  settings: Settings;
  chapters: Map<number, Chapter>;
  activeKey: string | null;
  showSurahHeadings: boolean;
  onVerseClick: (verse: Verse) => void;
}

function endMarker(verse: Verse): string {
  const end = verse.words?.find((w) => w.char_type_name === "end");
  return end?.text_uthmani ?? `(${verse.verse_number})`;
}

/** Mushaf-style continuous Arabic text, grouped by page. */
export function ReadingView({ verses, settings, chapters, activeKey, showSurahHeadings, onVerseClick }: ReadingViewProps) {
  const pages: { page: number; verses: Verse[] }[] = [];
  for (const v of verses) {
    const last = pages[pages.length - 1];
    if (last && last.page === v.page_number) last.verses.push(v);
    else pages.push({ page: v.page_number, verses: [v] });
  }

  return (
    <div className="reading-view">
      {pages.map(({ page, verses: pageVerses }) => (
        <section key={page} className="reading-page" aria-label={`Page ${page}`}>
          <div className="reading-text" dir="rtl" lang="ar" data-script={settings.script}>
            {pageVerses.map((v) => {
              const chapterId = Number(v.verse_key.split(":")[0]);
              const chapter = chapters.get(chapterId);
              const heading =
                showSurahHeadings && v.verse_number === 1 && chapter ? (
                  <div className="surah-divider" dir="ltr">
                    <span className="chapter-arabic">{chapter.name_arabic}</span>
                    <strong>{chapter.name_simple}</strong>
                  </div>
                ) : null;
              const text =
                settings.script === "tajweed" && v.text_uthmani_tajweed ? (
                  <RichText as="span" html={v.text_uthmani_tajweed} />
                ) : (
                  <>
                    {verseArabicText(v, settings.script)}
                    <span className="ayah-marker">{endMarker(v)}</span>
                  </>
                );
              return (
                <Fragment key={v.verse_key}>
                  {heading}
                  <span
                    id={`verse-${v.verse_key}`}
                    data-verse-key={v.verse_key}
                    role="button"
                    tabIndex={0}
                    className={`reading-verse${activeKey === v.verse_key ? " is-active" : ""}`}
                    aria-label={`Verse ${v.verse_key}. Play`}
                    onClick={() => onVerseClick(v)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onVerseClick(v);
                      }
                    }}
                  >
                    {text}
                  </span>{" "}
                </Fragment>
              );
            })}
          </div>
          <div className="page-number">Page {page}</div>
        </section>
      ))}
    </div>
  );
}
