import type { Metadata } from "next";
import { BookmarksView } from "@/components/BookmarksView";
import { getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";

export const metadata: Metadata = { title: "Bookmarks" };
export const dynamic = "force-dynamic";

export default async function BookmarksPage() {
  const chapters = await getChapters(serverFetcher).catch(() => []);
  return <BookmarksView chapters={chapters} />;
}
