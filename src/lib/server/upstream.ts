import "server-only";

// Calls the Quran content API from the server.
//
// With QF_CLIENT_ID and QF_CLIENT_SECRET set, it uses the Quran Foundation
// Content API with OAuth2 client credentials (the secret never reaches the
// browser). Without them it uses the public legacy endpoint at
// api.quran.com, which has the same response shapes but is deprecated.
// QURAN_API_BASE overrides the base URL (used by the integration tests).

export type UpstreamMode = "foundation" | "legacy";

export interface UpstreamConfig {
  mode: UpstreamMode;
  baseUrl: string;
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scope: string;
  verseAudioBase: string;
}

const LEGACY_BASE = "https://api.quran.com/api/v4";

export function readConfig(env: Record<string, string | undefined> = process.env): UpstreamConfig {
  const clientId = env.QF_CLIENT_ID?.trim();
  const clientSecret = env.QF_CLIENT_SECRET?.trim();
  const prelive = env.QF_ENV === "prelive";
  const override = env.QURAN_API_BASE?.trim().replace(/\/+$/, "");
  if (clientId && clientSecret) {
    return {
      mode: "foundation",
      baseUrl: override || (prelive ? "https://apis-prelive.quran.foundation/content/api/v4" : "https://apis.quran.foundation/content/api/v4"),
      tokenUrl: env.QF_TOKEN_URL?.trim() || (prelive ? "https://prelive-oauth2.quran.foundation/oauth2/token" : "https://oauth2.quran.foundation/oauth2/token"),
      clientId,
      clientSecret,
      scope: env.QF_SCOPE?.trim() || "content.quran.read",
      verseAudioBase: "https://verses.quran.foundation/",
    };
  }
  return {
    mode: "legacy",
    baseUrl: override || LEGACY_BASE,
    scope: "",
    verseAudioBase: "https://verses.quran.com/",
  };
}

export class UpstreamError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "UpstreamError";
  }
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

export interface UpstreamClient {
  config: UpstreamConfig;
  get(path: string, params?: URLSearchParams): Promise<unknown>;
}

type FetchLike = (input: string, init?: RequestInit & { next?: { revalidate?: number } }) => Promise<Response>;

const REVALIDATE_SECONDS = 60 * 60 * 24; // one day, inside the API terms' one-week limit
const TIMEOUT_MS = 15_000;

export function createUpstreamClient(config: UpstreamConfig, fetchImpl: FetchLike = fetch, now: () => number = Date.now): UpstreamClient {
  let token: CachedToken | null = null;
  let pendingToken: Promise<string> | null = null;

  async function requestToken(): Promise<string> {
    const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
    const res = await fetchImpl(config.tokenUrl!, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "HifzQuraan/0.1",
      },
      body: new URLSearchParams({ grant_type: "client_credentials", scope: config.scope }).toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new UpstreamError(`Token request failed with ${res.status}`, 502);
    const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== "string" || !body.access_token) {
      throw new UpstreamError("Token response had no access_token", 502);
    }
    const ttl = typeof body.expires_in === "number" && body.expires_in > 0 ? body.expires_in : 3600;
    token = { value: body.access_token, expiresAt: now() + ttl * 1000 };
    return token.value;
  }

  async function getToken(forceRefresh = false): Promise<string> {
    // Refresh a minute early so a request never goes out with a token about to expire.
    if (!forceRefresh && token && token.expiresAt - 60_000 > now()) return token.value;
    if (!pendingToken) {
      pendingToken = requestToken().finally(() => {
        pendingToken = null;
      });
    }
    return pendingToken;
  }

  async function get(path: string, params: URLSearchParams = new URLSearchParams()): Promise<unknown> {
    const qs = params.toString();
    const url = `${config.baseUrl}/${path}${qs ? `?${qs}` : ""}`;

    const attempt = async (forceRefresh: boolean) => {
      const headers: Record<string, string> = { Accept: "application/json", "User-Agent": "HifzQuraan/0.1" };
      if (config.mode === "foundation") {
        headers["x-auth-token"] = await getToken(forceRefresh);
        headers["x-client-id"] = config.clientId!;
      }
      return fetchImpl(url, {
        headers,
        next: { revalidate: REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    };

    let res = await attempt(false);
    if (res.status === 401 && config.mode === "foundation") {
      token = null;
      res = await attempt(true);
    }
    if (res.status === 404) throw new UpstreamError("Not found", 404);
    if (!res.ok) throw new UpstreamError(`Upstream responded with ${res.status}`, 502);
    return res.json();
  }

  return { config, get };
}

let shared: UpstreamClient | null = null;

/** The process-wide client, so the access token is shared between requests. */
export function upstream(): UpstreamClient {
  shared ??= createUpstreamClient(readConfig());
  return shared;
}
