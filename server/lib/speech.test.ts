import { describe, expect, it, vi } from "vitest";
import { MAX_AUDIO_BYTES, SpeechError, readSpeechConfig, speechServerUp, transcribeOnServer } from "./speech";

const config = { url: "https://1-2-3-4.sslip.io", token: "secret-token-value" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("readSpeechConfig", () => {
  it("needs both a URL and a token", () => {
    expect(readSpeechConfig({})).toBeNull();
    expect(readSpeechConfig({ SPEECH_SERVER_URL: "https://a.test" })).toBeNull();
    expect(readSpeechConfig({ SPEECH_SERVER_URL: "https://a.test/", SPEECH_SERVER_TOKEN: " t " })).toEqual({ url: "https://a.test", token: "t" });
  });

  it("only sends audio over HTTPS (or to this machine, for tests)", () => {
    expect(readSpeechConfig({ SPEECH_SERVER_URL: "http://1.2.3.4", SPEECH_SERVER_TOKEN: "t" })).toBeNull();
    expect(readSpeechConfig({ SPEECH_SERVER_URL: "http://127.0.0.1:8000", SPEECH_SERVER_TOKEN: "t" })).not.toBeNull();
  });
});

describe("transcribeOnServer", () => {
  it("sends the audio with the token and returns the text", async () => {
    const fetchImpl = vi.fn(async () => json({ text: "قل هو الله احد", ms: 900 }));
    const out = await transcribeOnServer(config, new Uint8Array(32000), fetchImpl);
    expect(out).toEqual({ text: "قل هو الله احد", ms: 900 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://1-2-3-4.sslip.io/v1/transcribe");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret-token-value");
    expect(init.method).toBe("POST");
  });

  it("refuses audio that is too long or too short without calling the server", async () => {
    const fetchImpl = vi.fn();
    await expect(transcribeOnServer(config, new Uint8Array(MAX_AUDIO_BYTES + 2), fetchImpl)).rejects.toMatchObject({ status: 413 });
    await expect(transcribeOnServer(config, new Uint8Array(100), fetchImpl)).rejects.toMatchObject({ status: 400 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports busy, down and broken answers so the app can fall back", async () => {
    await expect(transcribeOnServer(config, new Uint8Array(32000), async () => json({ detail: "busy" }, 503))).rejects.toMatchObject({ status: 503 });
    await expect(transcribeOnServer(config, new Uint8Array(32000), async () => { throw new TypeError("connect"); })).rejects.toMatchObject({ status: 504 });
    await expect(transcribeOnServer(config, new Uint8Array(32000), async () => json({ nope: 1 }))).rejects.toBeInstanceOf(SpeechError);
    await expect(transcribeOnServer(config, new Uint8Array(32000), async () => json({}, 500))).rejects.toMatchObject({ status: 502 });
  });
});

describe("speechServerUp", () => {
  it("checks the health endpoint", async () => {
    expect(await speechServerUp(config, async () => json({ ok: true }))).toBe(true);
    expect(await speechServerUp(config, async () => json({ ok: false }))).toBe(false);
    expect(await speechServerUp(config, async () => { throw new TypeError("down"); })).toBe(false);
  });
});
