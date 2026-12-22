import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/RichText";
import { getChapterInfo, getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";
import { parseIntInRange } from "@/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "@/lib/quran/constants";

// Rendered per request; the API responses themselves are cached for a day (see lib/server/upstream.ts).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Surah ${id} info` };
}

export default async function ChapterInfoPage({ params }: Props) {
  const { id: idParam } = await params;
  const id = parseIntInRange(idParam, 1, TOTAL_CHAPTERS);
  if (!id) notFound();
  const [chapters, info] = await Promise.all([getChapters(serverFetcher), getChapterInfo(serverFetcher, id)]);
  const chapter = chapters.find((c) => c.id === id);
  if (!chapter) notFound();
  return (
    <article>
      <header className="reader-header">
        <span className="chapter-arabic" lang="ar">{chapter.name_arabic}</span>
        <h1>About Surah {chapter.name_simple}</h1>
        <p className="muted">
          {chapter.translated_name?.name} · {chapter.verses_count} verses · revelation order {chapter.revelation_order} · pages{" "}
          {chapter.pages.join("–")}
        </p>
        <Link className="btn" href={`/surah/${id}`}>Read the surah</Link>
      </header>
      <RichText className="prose" html={info.text} />
      {info.source ? <p className="muted small">Source: {info.source}</p> : null}
    </article>
  );
}
