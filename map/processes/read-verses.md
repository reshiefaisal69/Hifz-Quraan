---
type: process
description: Opening a surah, juz or page
universe: live
status: verified
verified: 2026-12-23 @ 692549a
consumes: [../objects/platform/api-proxy.md, ../objects/platform/saved-state.md, ../objects/content/verse-key.md]
produces: [../objects/content/quran-data.md]
---

# Read verses

From a link to verses on the screen.

## Input → Movement → Output

A URL names a surah, juz or page. The server renders the page frame and chapter list, then the browser loads verses 50 at a time. The verses appear in the chosen script, translations and view.

## Why this shape

The person's translations are only known in the browser, so verses are loaded there. Rendering them on the server would show the defaults first.

## Steps

1. The page checks the number, and gives a 404 if it's wrong: `app/pages/surah/[id]/index.vue:9-10`
2. The chapter list loads on the server: `app/composables/useQuranData.ts:22`
3. The reader loads verses, and starts again if the translations change: `app/composables/useVersePages.ts:17`, `app/composables/useVersePages.ts:52`
4. The proxy checks the request and calls the Quran API: `server/api/quran/[...path].get.ts:11-23`
5. The words and HTML are drawn: `app/components/ArabicWords.vue:14-16`

## If you change this

- **Hits:** the server's page tests in `tests/integration/app.test.ts:85`, and offline reading, which replays the same addresses
- **Does not hit:** recite mode, which loads its own verses: `app/pages/recite/[surah].vue:55`

## Surfaces

| Surface | Role |
|---|---|
| surah, juz and page pages | start it |

## See

- Objects: [quran data](../objects/content/quran-data.md), [API HTML](../objects/content/api-html.md), [API proxy](../objects/platform/api-proxy.md)
- Source: [QuranReader.vue](../../app/components/QuranReader.vue)
