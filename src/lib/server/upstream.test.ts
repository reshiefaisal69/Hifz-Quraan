import { describe, expect, it, vi } from "vitest";
import { createUpstreamClient, readConfig, UpstreamError } from "./upstream";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("readConfig", () => {
  it("uses the public legacy API without credentials", () => {
    const c = readConfig({});
    expect(c.mode).toBe("legacy");
    expect(c.baseUrl).toBe("https://api.quran.com/api/v4");
  });

  it("uses the Quran Foundation API with credentials", () => {
    const c = readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "secret" });
    expect(c.mode).toBe("foundation");
    expect(c.baseUrl).toBe("https://apis.quran.foundation/content/api/v4");
    expect(c.tokenUrl).toBe("https://oauth2.quran.foundation/oauth2/token");
    expect(c.scope).toBe("content.quran.read");
  });

  it("supports prelive and a base override", () => {
    const c = readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "s", QF_ENV: "prelive", QURAN_API_BASE: "http://localhost:9/api/" });
    expect(c.baseUrl).toBe("http://localhost:9/api");
    expect(c.tokenUrl).toBe("https://prelive-oauth2.quran.foundation/oauth2/token");
  });

  it("needs both id and secret", () => {
    expect(readConfig({ QF_CLIENT_ID: "id" }).mode).toBe("legacy");
  });
});

describe("createUpstreamClient", () => {
  it("calls the legacy API without auth headers", async () => {
    const fetchImpl = vi.fn(async () => json({ chapters: [] }));
    const client = createUpstreamClient(readConfig({}), fetchImpl);
    await client.get("chapters", new URLSearchParams("language=en"));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.quran.com/api/v4/chapters?language=en");
    expect(init.headers).not.toHaveProperty("x-auth-token");
  });

  it("gets a token once, reuses it and sends it with the client id", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith("/oauth2/token")) {
        expect(init?.method).toBe("POST");
        expect((init?.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("id:secret").toString("base64")}`);
        expect(String(init?.body)).toBe("grant_type=client_credentials&scope=content.quran.read");
        return json({ access_token: "tok", expires_in: 3600 });
      }
      expect((init?.headers as Record<string, string>)["x-auth-token"]).toBe("tok");
      expect((init?.headers as Record<string, string>)["x-client-id"]).toBe("id");
      return json({ ok: true });
    });
    const client = createUpstreamClient(readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "secret" }), fetchImpl);
    await Promise.all([client.get("chapters"), client.get("juzs")]);
    await client.get("chapters");
    expect(calls.filter((c) => c.endsWith("/oauth2/token"))).toHaveLength(1);
  });

  it("refreshes an expiring token", async () => {
    let now = 0;
    let tokens = 0;
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith("/oauth2/token") ? json({ access_token: `t${++tokens}`, expires_in: 120 }) : json({}),
    );
    const client = createUpstreamClient(readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "s" }), fetchImpl, () => now);
    await client.get("chapters");
    now = 61_000; // within a minute of expiry
    await client.get("chapters");
    expect(tokens).toBe(2);
  });

  it("retries once with a new token after a 401", async () => {
    let tokens = 0;
    let contentCalls = 0;
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith("/oauth2/token")) return json({ access_token: `t${++tokens}`, expires_in: 3600 });
      contentCalls++;
      return contentCalls === 1 ? json({ message: "expired" }, 401) : json({ ok: true });
    });
    const client = createUpstreamClient(readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "s" }), fetchImpl);
    await expect(client.get("chapters")).resolves.toEqual({ ok: true });
    expect(tokens).toBe(2);
  });

  it("maps errors", async () => {
    const notFound = createUpstreamClient(readConfig({}), async () => json({}, 404));
    await expect(notFound.get("chapters/999")).rejects.toMatchObject({ status: 404 });
    const broken = createUpstreamClient(readConfig({}), async () => json({}, 500));
    await expect(broken.get("chapters")).rejects.toBeInstanceOf(UpstreamError);
    const badToken = createUpstreamClient(readConfig({ QF_CLIENT_ID: "id", QF_CLIENT_SECRET: "s" }), async () => json({ nope: 1 }));
    await expect(badToken.get("chapters")).rejects.toThrow(/access_token/);
  });
});
