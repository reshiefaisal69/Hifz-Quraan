import { notFound, redirect } from "next/navigation";
import { parseIntInRange, parseVerseKey } from "@/lib/quran/verseKey";
import { TOTAL_CHAPTERS } from "@/lib/quran/constants";

// Short links: /2:255 opens that verse, /36 opens Surah Ya-Sin.
export default async function ShortLink({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const ref = parseVerseKey(decoded);
  if (ref) redirect(`/surah/${ref.chapter}?verse=${ref.verse}`);
  const chapter = parseIntInRange(decoded, 1, TOTAL_CHAPTERS);
  if (chapter) redirect(`/surah/${chapter}`);
  notFound();
}
