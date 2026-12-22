"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Chapter } from "@/lib/quran/types";
import { useReadingState } from "@/lib/store/hooks";
import { toggleBookmark } from "@/lib/store/bookmarks";
import { compareVerseKeys } from "@/lib/quran/audio";
import { parseVerseKey } from "@/lib/quran/verseKey";
import { verseHref } from "@/lib/quran/navigate";

export function BookmarksView({ chapters }: { chapters: Chapter[] }) {
  const [reading, setReading] = useReadingState();
  const [order, setOrder] = useState<"recent" | "quran">("recent");
  const names = useMemo(() => new Map(chapters.map((c) => [c.id, c.name_simple])), [chapters]);
  const list = useMemo(
    () =>
      order === "recent"
        ? [...reading.bookmarks].sort((a, b) => b.createdAt - a.createdAt)
        : [...reading.bookmarks].sort((a, b) => compareVerseKeys(a.verseKey, b.verseKey)),
    [reading.bookmarks, order],
  );

  const label = (key: string) => {
    const ref = parseVerseKey(key);
    return ref ? `${names.get(ref.chapter) ?? `Surah ${ref.chapter}`} ${key}` : key;
  };
  const href = (key: string) => {
    const ref = parseVerseKey(key);
    return ref ? verseHref(ref.chapter, ref.verse) : "/";
  };

  return (
    <div>
      <header className="reader-header">
        <h1>Bookmarks</h1>
        <p className="muted small">Saved on this device only.</p>
      </header>

      {reading.lastRead ? (
        <p className="notice">
          Last read: <Link href={href(reading.lastRead.verseKey)}>{label(reading.lastRead.verseKey)}</Link>
        </p>
      ) : null}

      {list.length === 0 ? (
        <p className="notice">No bookmarks yet. Tap the bookmark button on any verse to save it here.</p>
      ) : (
        <>
          <label className="small row" style={{ margin: "1rem 0" }}>
            Sort
            <select value={order} onChange={(e) => setOrder(e.target.value as "recent" | "quran")} aria-label="Sort bookmarks">
              <option value="recent">Most recent</option>
              <option value="quran">Quran order</option>
            </select>
          </label>
          <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
            {list.map((b) => (
              <li key={b.verseKey} className="card row" style={{ padding: ".75rem 1rem", justifyContent: "space-between" }}>
                <Link href={href(b.verseKey)}>{label(b.verseKey)}</Link>
                <button type="button" className="btn" onClick={() => setReading((s) => toggleBookmark(s, b.verseKey))} aria-label={`Remove bookmark ${b.verseKey}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
