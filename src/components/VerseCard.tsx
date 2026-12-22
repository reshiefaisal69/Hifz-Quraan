"use client";

import Link from "next/link";
import { memo, useState } from "react";
import type { Verse, Word } from "@/lib/quran/types";
import type { Settings } from "@/lib/store/settings";
import { TRANSLITERATION_RESOURCE_ID } from "@/lib/quran/constants";
import { browserFetcher, getFootnote, type VerseSource } from "@/lib/quran/api";
import { htmlToText } from "@/lib/html/sanitize";
import { RichText } from "./RichText";
import { useAudio } from "./AudioProvider";
import { BookIcon, BookmarkIcon, CopyIcon, LinkIcon, PlayIcon, RepeatIcon } from "./Icons";

export function wordText(word: Word, script: Settings["script"]): string {
  if (script === "indopak") return word.text_indopak ?? word.text_uthmani ?? "";
  return word.text_uthmani ?? "";
}

export function verseArabicText(verse: Verse, script: Settings["script"]): string {
  if (script === "indopak" && verse.text_indopak) return verse.text_indopak;
  if (verse.text_uthmani) return verse.text_uthmani;
  return (verse.words ?? []).filter((w) => w.char_type_name === "word").map((w) => w.text_uthmani ?? "").join(" ");
}

function tooltipFor(word: Word, mode: Settings["wordTooltip"]): string | null {
  const tr = word.translation?.text ?? "";
  const tl = word.transliteration?.text ?? "";
  if (mode === "translation") return tr || null;
  if (mode === "transliteration") return tl || null;
  if (mode === "both") return [tl, tr].filter(Boolean).join(" · ") || null;
  return null;
}

export function ArabicWords({ verse, settings }: { verse: Verse; settings: Settings }) {
  const audio = useAudio();
  if (settings.script === "tajweed" && verse.text_uthmani_tajweed) {
    return <RichText className="arabic" html={verse.text_uthmani_tajweed} dir="rtl" lang="ar" />;
  }
  const words = verse.words ?? [];
  if (words.length === 0) {
    return (
      <p className="arabic" dir="rtl" lang="ar" data-script={settings.script}>
        {verseArabicText(verse, settings.script)}
      </p>
    );
  }
  const inline = settings.wordByWordInline;
  return (
    <div className="arabic words" dir="rtl" lang="ar" data-script={settings.script}>
      {words.map((w) => {
        const text = wordText(w, settings.script);
        if (w.char_type_name !== "word") {
          return (
            <span key={w.id} className="word word-end" aria-label={`End of verse ${verse.verse_number}`}>
              {text}
            </span>
          );
        }
        const tip = tooltipFor(w, settings.wordTooltip);
        const meaning = w.translation?.text ?? "";
        return (
          <button
            key={w.id}
            type="button"
            className="word"
            onClick={() => audio.playWord(w.audio_url)}
            aria-label={meaning ? `${text}: ${meaning}. Play word` : `${text}. Play word`}
          >
            <span>{text}</span>
            {inline.transliteration && w.transliteration?.text ? <span className="word-sub">{w.transliteration.text}</span> : null}
            {inline.translation && meaning ? <span className="word-sub">{meaning}</span> : null}
            {tip ? <span className="word-tooltip" aria-hidden="true">{tip}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface VerseCardProps {
  verse: Verse;
  settings: Settings;
  chapterName: string;
  source: VerseSource;
  active: boolean;
  bookmarked: boolean;
  onToggleBookmark: (verseKey: string) => void;
}

function VerseCardInner({ verse, settings, chapterName, source, active, bookmarked, onToggleBookmark }: VerseCardProps) {
  const audio = useAudio();
  const [copied, setCopied] = useState<"text" | "link" | null>(null);
  const [footnote, setFootnote] = useState<{ id: string; text: string | null; error?: boolean } | null>(null);
  const translations = (verse.translations ?? []).filter((t) => t.resource_id !== TRANSLITERATION_RESOURCE_ID);
  const transliteration = (verse.translations ?? []).find((t) => t.resource_id === TRANSLITERATION_RESOURCE_ID);
  const chapterId = Number(verse.verse_key.split(":")[0]);

  const copy = async (kind: "text" | "link") => {
    const link = `${window.location.origin}/surah/${chapterId}?verse=${verse.verse_number}`;
    const text =
      kind === "link"
        ? link
        : [
            verseArabicText(verse, settings.script === "tajweed" ? "uthmani" : settings.script),
            ...translations.map((t) => htmlToText(t.text)),
            `${chapterName} ${verse.verse_key}`,
          ].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  };

  const showFootnote = (id: string) => {
    if (footnote?.id === id) return setFootnote(null);
    setFootnote({ id, text: null });
    getFootnote(browserFetcher, id).then(
      (text) => setFootnote((f) => (f?.id === id ? { id, text } : f)),
      () => setFootnote((f) => (f?.id === id ? { id, text: null, error: true } : f)),
    );
  };

  return (
    <article id={`verse-${verse.verse_key}`} data-verse-key={verse.verse_key} className={`verse${active ? " is-active" : ""}`} aria-label={`Verse ${verse.verse_key}`}>
      <div className="verse-head verse-actions">
        <span className="verse-key">{verse.verse_key}</span>
        <button
          className="icon-btn"
          aria-label={`Play verse ${verse.verse_key}`}
          title="Play this verse"
          onClick={() => audio.play({ source: { kind: "chapter", id: chapterId }, from: verse.verse_key, to: verse.verse_key, label: `${chapterName} ${verse.verse_key}` })}
        >
          <PlayIcon />
        </button>
        <button
          className="icon-btn"
          aria-label={`Play from verse ${verse.verse_key}`}
          title="Play from here"
          onClick={() => audio.play({ source, from: verse.verse_key, to: "999:999", label: chapterName })}
        >
          <RepeatIcon />
        </button>
        <button className="icon-btn" aria-pressed={bookmarked} aria-label={bookmarked ? "Remove bookmark" : "Bookmark verse"} onClick={() => onToggleBookmark(verse.verse_key)}>
          <BookmarkIcon filled={bookmarked} />
        </button>
        <button className="icon-btn" aria-label="Copy verse text" title={copied === "text" ? "Copied" : "Copy"} onClick={() => copy("text")}>
          <CopyIcon />
        </button>
        <button className="icon-btn" aria-label="Copy link to verse" title={copied === "link" ? "Link copied" : "Copy link"} onClick={() => copy("link")}>
          <LinkIcon />
        </button>
        <Link className="icon-btn" href={`/tafsir/${verse.verse_key}`} aria-label={`Tafsir of verse ${verse.verse_key}`} title="Tafsir">
          <BookIcon />
        </Link>
        <span className="sr-only" aria-live="polite">{copied === "text" ? "Copied" : copied === "link" ? "Link copied" : ""}</span>
      </div>

      <ArabicWords verse={verse} settings={settings} />

      {settings.showTransliteration && transliteration ? (
        <RichText className="transliteration" html={transliteration.text} keepClasses={false} />
      ) : null}

      {translations.map((t) => (
        <div key={`${t.resource_id}`} className="translation">
          {translations.length > 1 || t.resource_name ? <div className="translation-name">{t.resource_name}</div> : null}
          <RichText html={t.text} keepClasses={false} onFootnote={showFootnote} />
        </div>
      ))}

      {footnote ? (
        <div className="footnote" role="note">
          {footnote.text ? <RichText html={footnote.text} keepClasses={false} /> : footnote.error ? "Couldn't load this footnote." : "Loading footnote…"}
        </div>
      ) : null}
    </article>
  );
}

export const VerseCard = memo(VerseCardInner);
