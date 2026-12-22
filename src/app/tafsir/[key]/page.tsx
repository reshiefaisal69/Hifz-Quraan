import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TafsirView } from "@/components/TafsirView";
import { getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";
import { parseVerseKey } from "@/lib/quran/verseKey";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  return { title: `Tafsir of ${decodeURIComponent(key)}` };
}

export default async function TafsirPage({ params }: Props) {
  const { key } = await params;
  const ref = parseVerseKey(decodeURIComponent(key));
  if (!ref) notFound();
  const chapters = await getChapters(serverFetcher);
  const chapter = chapters.find((c) => c.id === ref.chapter);
  if (!chapter) notFound();
  return <TafsirView chapter={chapter} verse={ref.verse} />;
}
