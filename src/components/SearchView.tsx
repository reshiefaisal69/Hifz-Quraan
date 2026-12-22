"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Chapter } from "@/lib/quran/types";
import { browserFetcher, searchQuran } from "@/lib/quran/api";
import { quickNavigate, verseHref } from "@/lib/quran/navigate";
import { parseVerseKey } from "@/lib/quran/verseKey";
import { useAsync } from "./useAsync";
import { RichText } from "./RichText";

export function SearchView({ chapters, initialQuery }: { chapters: Chapter[]; initialQuery: string }) {
  const router = useRouter();
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery.trim());
  const [page, setPage] = useState(1);

  // Keep the field in step with the address bar (back/forward).
  const [lastInitial, setLastInitial] = useState(initialQuery);
  if (lastInitial !== initialQuery) {
    setLastInitial(initialQuery);
    setInput(initialQuery);
    setQuery(initialQuery.trim());
    setPage(1);
  }

  const nav = useMemo(() => quickNavigate(input, chapters), [input, chapters]);
  const results = useAsync(query.length >= 2 ? `search:${query}:${page}` : null, () => searchQuran(browserFetcher, query, page));

  useEffect(() => {
    if (results.data) window.scrollTo({ top: 0 });
  }, [results.data]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    router.replace(`/search?q=${encodeURIComponent(q)}`);
    setQuery(q);
    setPage(1);
  };

  const nameOf = (key: string) => {
    const ref = parseVerseKey(key);
    return ref ? chapters.find((c) => c.id === ref.chapter)?.name_simple ?? `Surah ${ref.chapter}` : key;
  };

  return (
    <div>
      <section className="hero">
        <h1>Search</h1>
        <form onSubmit={submit} role="search" className="row" style={{ flexWrap: "nowrap" }}>
          <label htmlFor="search-q" className="sr-only">Search the Quran</label>
          <input
            id="search-q"
            className="search-input"
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Words in Arabic or English, a surah name, or a verse like 2:255"
            maxLength={200}
            autoFocus
          />
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
      </section>

      {nav.length ? (
        <section aria-label="Go to" className="stack">
          <h2 className="small muted">Go to</h2>
          <div className="row">
            {nav.map((r) => (
              <Link key={r.href} className="btn" href={r.href}>{r.label}</Link>
            ))}
          </div>
        </section>
      ) : null}

      {query.length >= 2 ? (
        <section aria-label="Verses" className="stack" style={{ marginTop: "1.5rem" }}>
          {results.loading ? <p className="loading" role="status">Searching…</p> : null}
          {results.error ? <p className="notice error" role="alert">Search isn&apos;t responding right now. Please try again.</p> : null}
          {results.data ? (
            <>
              <p className="muted small" aria-live="polite">
                {results.data.total_results} result{results.data.total_results === 1 ? "" : "s"} for “{query}”
              </p>
              {results.data.results.map((r) => {
                const ref = parseVerseKey(r.verse_key);
                return (
                  <article key={r.verse_key} className="card" style={{ padding: "1rem" }}>
                    <Link href={ref ? verseHref(ref.chapter, ref.verse) : "/"}>
                      <strong>{nameOf(r.verse_key)} {r.verse_key}</strong>
                    </Link>
                    <RichText className="arabic" dir="rtl" lang="ar" html={r.highlighted || r.text} keepClasses={false} />
                    {(r.translations ?? []).map((t, i) => (
                      <div key={i} className="translation">
                        <RichText html={t.text} keepClasses={false} />
                        {t.name ? <div className="translation-name">{t.name}</div> : null}
                      </div>
                    ))}
                  </article>
                );
              })}
              {results.data.total_pages > 1 ? (
                <nav className="pager" aria-label="Search pages">
                  <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Previous</button>
                  <span className="muted small">Page {results.data.current_page} of {results.data.total_pages}</span>
                  <button className="btn" disabled={page >= results.data.total_pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
                </nav>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
