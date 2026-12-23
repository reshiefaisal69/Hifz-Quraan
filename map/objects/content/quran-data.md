---
type: object
description: Quran text, translations and tafsir from the API
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/quran/api.ts
---

# Quran data

Typed calls for chapters, verses, translations, tafsir and search, used by every page that shows Quran text.

## Why this shape

Each call takes a fetcher, so pages can load the first view on the server and the rest in the browser with the same code. The API's two sources and older shapes are smoothed out here, so pages see one shape.

## Shape

- Calls and shape fixes: `shared/lib/quran/api.ts:35-167`. Response types: `shared/lib/quran/types.ts:58`
- Two fetchers: `nuxtFetcher` (`app/composables/useQuranData.ts:8`) and `browserFetcher` (`shared/lib/quran/api.ts:19`). Both go through `/api/quran/`
- Requested text fields: `shared/lib/quran/api.ts:78-79`
- The reader loads 50 verses at a time: `app/composables/useVersePages.ts:26`

## Connected to

- **owned-by:** [API proxy](../platform/api-proxy.md), which decides what may be asked for
- **joins:** [verse key](verse-key.md) by `verse_key`
- **looks-like-but-is-not:** [track](../audio/track.md), which is audio

## If you change this

- **Hits:**
  - A new path or parameter needs an entry in the proxy's allowlist. An unlisted parameter is dropped without an error: `server/lib/allowlist.ts:68-70`
  - Removing `text_uthmani` from the word fields leaves recite mode with no words: `app/pages/recite/[surah].vue:67`
  - [API HTML](api-html.md), if a new field holds HTML
- **Does not hit:** reciters and recitation audio, which have their own loader (`app/utils/audioSources.ts:48`). Changing the reader's page size doesn't affect recite mode, which sets its own: `app/pages/recite/[surah].vue:59-63`

## Surfaces

| Surface | Role |
|---|---|
| reader, tafsir, search, recite, home pages; settings drawer | read |

## See

- Source: [api.ts](../../../shared/lib/quran/api.ts), [types.ts](../../../shared/lib/quran/types.ts)
