import { HomeView } from "@/components/HomeView";
import { getChapters, getJuzs } from "@/lib/quran/api";
import { serverFetcher } from "@/lib/server/quranServer";

// Rendered per request; the API responses themselves are cached for a day (see lib/server/upstream.ts).
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [chapters, juzs] = await Promise.all([
    getChapters(serverFetcher).catch(() => null),
    getJuzs(serverFetcher).catch(() => null),
  ]);
  return <HomeView chapters={chapters} juzs={juzs} />;
}
