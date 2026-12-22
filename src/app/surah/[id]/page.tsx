import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reader } from "@/components/Reader";
import { getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";
import { isValidVerse, parseIntInRange } from "@/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "@/lib/quran/constants";

// Rendered per request; the API responses themselves are cached for a day (see lib/server/upstream.ts).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ verse?: string | string[] }> };

async function load(idParam: string) {
  const id = parseIntInRange(idParam, 1, TOTAL_CHAPTERS);
  if (!id) notFound();
  const chapters = await getChapters(serverFetcher);
  const chapter = chapters.find((c) => c.id === id);
  if (!chapter) notFound();
  return { id, chapters, chapter };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const n = parseIntInRange(id, 1, TOTAL_CHAPTERS);
  if (!n) return { title: "Surah not found" };
  try {
    const { chapter } = await load(id);
    return { title: `Surah ${chapter.name_simple} (${chapter.translated_name?.name})` };
  } catch {
    return { title: `Surah ${n}` };
  }
}

export default async function SurahPage({ params, searchParams }: Props) {
  const { id: idParam } = await params;
  const { verse } = await searchParams;
  const { id, chapters, chapter } = await load(idParam);
  const verseNum = typeof verse === "string" ? parseIntInRange(verse, 1, 286) : null;
  const startAt = verseNum && isValidVerse(id, verseNum) ? `${id}:${verseNum}` : undefined;
  const prev = chapters.find((c) => c.id === id - 1);
  const next = chapters.find((c) => c.id === id + 1);

  return (
    <div>
      <header className="reader-header">
        <span className="chapter-arabic" lang="ar">{chapter.name_arabic}</span>
        <h1>
          {chapter.id}. {chapter.name_simple}
        </h1>
        <p className="muted">
          {chapter.translated_name?.name} · {chapter.verses_count} verses ·{" "}
          {chapter.revelation_place === "madinah" ? "Madani" : "Makki"} ·{" "}
          <Link href={`/surah/${chapter.id}/info`}>Surah info</Link>
        </p>
      </header>
      {chapter.bismillah_pre ? (
        <p className="bismillah" lang="ar" aria-label="Bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>
      ) : null}
      <Reader source={{ kind: "chapter", id }} chapters={chapters} startAt={startAt} playLabel={`Surah ${chapter.name_simple}`} />
      <nav className="pager" aria-label="Surah navigation">
        {prev ? <Link className="btn" href={`/surah/${prev.id}`}>← {prev.name_simple}</Link> : <span />}
        {next ? <Link className="btn" href={`/surah/${next.id}`}>{next.name_simple} →</Link> : <span />}
      </nav>
    </div>
  );
}
