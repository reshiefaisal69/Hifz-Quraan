import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reader } from "@/components/Reader";
import { getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";
import { parseIntInRange } from "@/lib/quran/verseKey";
import { TOTAL_PAGES } from "@/lib/quran/constants";

// Rendered per request; the API responses themselves are cached for a day (see lib/server/upstream.ts).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params;
  return { title: `Page ${n}` };
}

export default async function MushafPage({ params }: Props) {
  const { n: param } = await params;
  const n = parseIntInRange(param, 1, TOTAL_PAGES);
  if (!n) notFound();
  const chapters = await getChapters(serverFetcher);
  return (
    <div>
      <header className="reader-header">
        <h1>Page {n}</h1>
      </header>
      <Reader source={{ kind: "page", id: n }} chapters={chapters} playLabel={`Page ${n}`} />
      <nav className="pager" aria-label="Page navigation">
        {n > 1 ? <Link className="btn" href={`/page/${n - 1}`}>← Page {n - 1}</Link> : <span />}
        {n < TOTAL_PAGES ? <Link className="btn" href={`/page/${n + 1}`}>Page {n + 1} →</Link> : <span />}
      </nav>
    </div>
  );
}
