import { NextResponse } from "next/server";
import { matchRequest } from "@/lib/server/allowlist";
import { upstream, UpstreamError } from "@/lib/server/upstream";
import { absolutizeAudio } from "@/lib/server/audioRewrite";

// Read-only proxy to the Quran content API. It keeps API credentials on the
// server and only forwards the routes listed in the allowlist.

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const url = new URL(request.url);
  const matched = matchRequest(path, url.searchParams);
  if (!matched) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const client = upstream();
  try {
    let body = await client.get(matched.path, matched.params);
    if (matched.route.name === "recitationAudio") body = absolutizeAudio(body, client.config.verseAudioBase);
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" },
    });
  } catch (error) {
    const status = error instanceof UpstreamError && error.status === 404 ? 404 : 502;
    console.error(`[api/quran] ${matched.route.name} failed:`, error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: status === 404 ? "Not found" : "The Quran service is not responding. Please try again." },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
