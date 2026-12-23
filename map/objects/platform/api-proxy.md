---
type: object
description: The only way the browser reaches the Quran API
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: server/api/quran/[...path].get.ts
---

# API proxy

`/api/quran/*` passes a fixed list of read-only requests to the Quran API. `/api/reciters` uses the same connection.

## Why this shape

It keeps the API secret on the server, and the list stops anyone using it to reach other addresses. Answers may be cached for an hour in browsers and a day at Vercel, within the terms' one-week limit: `server/api/quran/[...path].get.ts:22-23`

## Shape

- Allowed paths and parameters: `server/lib/allowlist.ts:19`
- Which API: Quran Foundation when `QF_CLIENT_ID` and `QF_CLIENT_SECRET` are set, otherwise the public one: `server/lib/upstream.ts:23-45`
- One shared connection, so the access token is reused: `server/lib/upstream.ts:138`
- Relative audio paths are made absolute for one route only: `server/api/quran/[...path].get.ts:21`

## Connected to

- **owns:** the way in for [quran data](../content/quran-data.md) and [reciters](../audio/reciter.md)
- **looks-like-but-is-not:** `/api/recite/*`, which goes to the [speech server](../recite/speech-server.md)

## If you change this

- **Hits:**
  - Route name `recitationAudio`: the audio fix is matched by that name: `server/lib/allowlist.ts:39`
  - Allowed parameters: an unlisted name is dropped without an error, but a value with unusual characters makes the whole request a 404: `server/lib/allowlist.ts:47`, `server/lib/allowlist.ts:68-76`
  - Environment names: `.env.example`, the README, Vercel's settings, and `QURAN_API_BASE` in `tests/integration/app.test.ts:73`
- **Does not hit:** recitation audio files, which browsers fetch straight from the reciter's host

## Surfaces

| Surface | Role |
|---|---|
| all pages, through the two fetchers | read |
| Vercel project settings | hold the API keys, if set |

## See

- Source: [allowlist.ts](../../../server/lib/allowlist.ts), [upstream.ts](../../../server/lib/upstream.ts)
- Test: [app.test.ts](../../../tests/integration/app.test.ts)
