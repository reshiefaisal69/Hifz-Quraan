// Read-only proxy to the Quran content API. It keeps API credentials on the
// server and only forwards the routes listed in the allowlist.

import { matchRequest } from "../../lib/allowlist";
import { upstream, UpstreamError } from "../../lib/upstream";
import { absolutizeAudio } from "../../lib/audioRewrite";

export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, "path") ?? "";
  const url = getRequestURL(event);
  const matched = matchRequest(path.split("/"), url.searchParams);
  if (!matched) {
    setResponseStatus(event, 404);
    setResponseHeader(event, "Cache-Control", "no-store");
    return { error: "Not found" };
  }

  const client = upstream();
  try {
    let body = await client.get(matched.path, matched.params);
    if (matched.route.name === "recitationAudio") body = absolutizeAudio(body, client.config.verseAudioBase);
    // Browsers keep it an hour, Vercel's CDN a day: inside the API terms' one-week limit.
    setResponseHeader(event, "Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400");
    return body;
  } catch (error) {
    const status = error instanceof UpstreamError && error.status === 404 ? 404 : 502;
    console.error(`[api/quran] ${matched.route.name} failed:`, error instanceof Error ? error.message : error);
    setResponseStatus(event, status);
    setResponseHeader(event, "Cache-Control", "no-store");
    return { error: status === 404 ? "Not found" : "The Quran service is not responding. Please try again." };
  }
});
