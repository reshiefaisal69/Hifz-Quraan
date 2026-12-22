import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshSpeechServerStatus, resetSpeechServer, speechServerState, toPcm16, transcribeWithServer } from "./serverCheck";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  resetSpeechServer();
});

describe("toPcm16", () => {
  it("turns float samples into 16-bit PCM", () => {
    const pcm = toPcm16(Float32Array.from([0, 1, -1, 0.5, 2]));
    const v = new DataView(pcm.buffer);
    expect([0, 2, 4, 6, 8].map((o) => v.getInt16(o, true))).toEqual([0, 32767, -32768, 16384, 32767]);
  });
});

describe("transcribeWithServer", () => {
  it("is skipped unless the server is available", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await transcribeWithServer(new Float32Array(16000))).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the server's text", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("status") ? json({ configured: true, available: true }) : json({ text: "الله الصمد" }))));
    await refreshSpeechServerStatus();
    expect(speechServerState.status).toBe("available");
    expect(await transcribeWithServer(new Float32Array(16000))).toBe("الله الصمد");
  });

  it("falls back, and leaves the server alone for a while after a failure", async () => {
    let t = 1000;
    const fetchMock = vi.fn(async (url: string) => (url.includes("status") ? json({ configured: true, available: true }) : json({}, 504)));
    vi.stubGlobal("fetch", fetchMock);
    await refreshSpeechServerStatus();
    expect(await transcribeWithServer(new Float32Array(16000), () => t)).toBeNull();
    const calls = fetchMock.mock.calls.length;
    t += 30_000;
    expect(await transcribeWithServer(new Float32Array(16000), () => t)).toBeNull();
    expect(fetchMock.mock.calls.length).toBe(calls); // not tried again yet
    t += 31_000;
    await transcribeWithServer(new Float32Array(16000), () => t);
    expect(fetchMock.mock.calls.length).toBe(calls + 1);
  });

  it("knows when no server is set up", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ configured: false, available: false })));
    expect(await refreshSpeechServerStatus()).toBe("not-set-up");
  });
});
