"use client";

import Link from "next/link";
import type { Chapter } from "@/lib/quran/types";
import { browserFetcher, getTafsir, getTafsirs, getVerseByKey } from "@/lib/quran/api";
import { useSettings } from "@/lib/store/hooks";
import { versesInChapter } from "@/lib/quran/verseKey";
import { useAsync } from "./useAsync";
import { RichText } from "./RichText";
import { ArabicWords } from "./VerseCard";

export function TafsirView({ chapter, verse }: { chapter: Chapter; verse: number }) {
  const [settings, setSettings] = useSettings();
  const key = `${chapter.id}:${verse}`;
  const translations = settings.translationIds.join(",");
  const verseData = useAsync(`verse:${key}:${translations}`, () => getVerseByKey(browserFetcher, key, settings.translationIds));
  const tafsirs = useAsync("resources/tafsirs", () => getTafsirs(browserFetcher));
  const tafsir = useAsync(`tafsir:${settings.tafsirId}:${key}`, () => getTafsir(browserFetcher, settings.tafsirId, key));
  const count = versesInChapter(chapter.id);

  return (
    <article>
      <header className="reader-header">
        <h1>
          Tafsir · {chapter.name_simple} {key}
        </h1>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" href={`/surah/${chapter.id}?verse=${verse}`}>Open in surah</Link>
          <label className="small row">
            <span>Tafsir</span>
            <select
              aria-label="Choose tafsir"
              value={settings.tafsirId}
              onChange={(e) => setSettings((s) => ({ ...s, tafsirId: Number(e.target.value) }))}
              disabled={!tafsirs.data}
            >
              {!tafsirs.data ? <option value={settings.tafsirId}>Loading…</option> : null}
              {tafsirs.data?.map((t) => (
                <option key={t.id} value={t.id}>{t.translated_name?.name ?? t.name} · {t.language_name}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {verseData.data ? (
        <div className="verse">
          <ArabicWords verse={verseData.data} settings={settings} />
          {(verseData.data.translations ?? []).map((t) => (
            <div key={t.resource_id} className="translation">
              <RichText html={t.text} keepClasses={false} />
            </div>
          ))}
        </div>
      ) : verseData.error ? (
        <p className="notice error" role="alert">Couldn&apos;t load this verse.</p>
      ) : (
        <p className="loading" role="status">Loading verse…</p>
      )}

      <section aria-label="Tafsir text" className="prose" style={{ marginTop: "1.5rem" }}>
        {tafsir.loading ? <p className="loading" role="status">Loading tafsir…</p> : null}
        {tafsir.error ? <p className="notice error" role="alert">Couldn&apos;t load this tafsir. Try another one.</p> : null}
        {tafsir.data === null ? <p className="notice">This tafsir has no entry for this verse.</p> : null}
        {tafsir.data ? (
          <>
            <p className="muted small">{tafsir.data.resource_name}</p>
            <RichText html={tafsir.data.text} />
          </>
        ) : null}
      </section>

      <nav className="pager" aria-label="Verse navigation">
        {verse > 1 ? <Link className="btn" href={`/tafsir/${chapter.id}:${verse - 1}`}>← {chapter.id}:{verse - 1}</Link> : <span />}
        {verse < count ? <Link className="btn" href={`/tafsir/${chapter.id}:${verse + 1}`}>{chapter.id}:{verse + 1} →</Link> : <span />}
      </nav>
    </article>
  );
}
