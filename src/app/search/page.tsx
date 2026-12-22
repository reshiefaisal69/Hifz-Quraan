import type { Metadata } from "next";
import { SearchView } from "@/components/SearchView";
import { getChapters } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const chapters = await getChapters(serverFetcher).catch(() => []);
  return <SearchView chapters={chapters} initialQuery={typeof q === "string" ? q.slice(0, 200) : ""} />;
}
