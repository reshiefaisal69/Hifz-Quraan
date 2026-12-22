"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Chapter, Juz } from "@/lib/quran/types";
import { quickNavigate } from "@/lib/quran/navigate";
import { describeJuz } from "@/lib/quran/juzMapping";
import { parseVerseKey } from "@/lib/quran/verseKey";
import { useReadingState } from "@/lib/store/hooks";

export function ChapterCard({ chapter }: { chapter: Chapter }) {
  return (
    <Link href={`/surah/${chapter.id}`} className="card chapter-card">
      <span className="chapter-num">{chapter.id}</span>
      <span className="chapter-names">
        <strong>{chapter.name_simple}</strong>
        <span className="muted small">
          {chapter.translated_name?.name} · {chapter.verses_count} verses
        </span>
      </span>
      <span className="chapter-arabic" lang="ar">{chapter.name_arabic}</span>
    </Link>
  );
}

export function HomeView({ chapters, juzs }: { chapters: Chapter[] | null; juzs: Juz[] | null }) {
  const [tab, setTab] = useState<"surah" | "juz">("surah");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<"asc" | "desc" | "revelation">("asc");
  const [reading] = useReadingState();
  const router = useRouter();

  const nav = useMemo(() => (chapters ? quickNavigate(query, chapters) : []), [query, chapters]);
  const sorted = useMemo(() => {
    const list = [...(chapters ?? [])];
    if (order === "desc") list.reverse();
    if (order === "revelation") list.sort((a, b) => a.revelation_order - b.revelation_order);
    return list;
  }, [chapters, order]);

  const last = reading.lastRead ? parseVerseKey(reading.lastRead.verseKey) : null;
  const lastChapter = last ? chapters?.find((c) => c.id === last.chapter) : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const first = nav[0];
    if (first) router.push(first.href);
    else if (query.trim()) router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div>
      <section className="hero">
        <h1>Hifz Quraan</h1>
        <p className="muted">Read, listen and memorise.</p>
        <form onSubmit={submit} role="search" className="stack">
          <label htmlFor="home-search" className="sr-only">Search the Quran</label>
          <input
            id="home-search"
            className="search-input"
            type="search"
            placeholder="Go to a surah, verse (2:255), juz 30, page 1, or search words"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </form>
        {query.trim() ? (
          <ul className="stack" style={{ listStyle: "none", padding: 0, textAlign: "left" }} aria-label="Quick results">
            {nav.map((r) => (
              <li key={r.href}>
                <Link href={r.href}>{r.label}</Link>
              </li>
            ))}
            <li>
              <Link href={`/search?q=${encodeURIComponent(query.trim())}`}>Search the Quran for “{query.trim()}”</Link>
            </li>
          </ul>
        ) : null}
      </section>

      {last && lastChapter ? (
        <p className="notice">
          Continue reading:{" "}
          <Link href={`/surah/${last.chapter}?verse=${last.verse}`}>
            {lastChapter.name_simple} {last.chapter}:{last.verse}
          </Link>
        </p>
      ) : null}

      <div className="tabs" role="tablist" aria-label="Browse by">
        <button role="tab" className="tab" aria-selected={tab === "surah"} onClick={() => setTab("surah")}>Surah</button>
        <button role="tab" className="tab" aria-selected={tab === "juz"} onClick={() => setTab("juz")}>Juz</button>
        <span className="header-spacer" />
        {tab === "surah" ? (
          <label className="small row">
            Sort
            <select value={order} onChange={(e) => setOrder(e.target.value as typeof order)} aria-label="Sort surahs">
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
              <option value="revelation">Revelation order</option>
            </select>
          </label>
        ) : null}
      </div>

      {tab === "surah" ? (
        chapters ? (
          <div className="grid" role="tabpanel">
            {sorted.map((c) => <ChapterCard key={c.id} chapter={c} />)}
          </div>
        ) : (
          <p className="notice error" role="alert">The surah list couldn&apos;t load. Please refresh the page to try again.</p>
        )
      ) : juzs ? (
        <div className="grid" role="tabpanel">
          {juzs.map((j) => (
            <Link key={j.juz_number} href={`/juz/${j.juz_number}`} className="card chapter-card">
              <span className="chapter-num">{j.juz_number}</span>
              <span className="chapter-names">
                <strong>Juz {j.juz_number}</strong>
                <span className="muted small">
                  {describeJuz(j)
                    .map((r) => `${chapters?.find((c) => c.id === r.chapter)?.name_simple ?? r.chapter} ${r.from}-${r.to}`)
                    .join(", ")}
                </span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid" role="tabpanel">
          {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={`/juz/${n}`} className="card chapter-card">
              <span className="chapter-num">{n}</span>
              <strong>Juz {n}</strong>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
