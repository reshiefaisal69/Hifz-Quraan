---
type: process
description: From the microphone to marked words
universe: live
status: verified
verified: 2026-12-23 @ 692549a
consumes: [../objects/content/quran-data.md, ../objects/recite/phone-model.md, ../objects/recite/speech-server.md, ../objects/platform/saved-state.md]
produces: [../objects/recite/word-matcher.md]
---

# Recite from memory

From speech to each word marked right, wrong or skipped.

## Input → Movement → Output

The microphone gives a stream of sound, which is cut into phrases at pauses. Each phrase becomes text and is matched against the passage. The page shows the words and counts the mistakes.

## Why this shape

People need to see words at once, but the better check is slower. So the phone model shows live words, and the finished phrase decides. When the speech server is in use, live words are never counted as mistakes: `app/composables/useRecite.ts:75`

## Steps

1. The page loads the passage words: `app/pages/recite/[surah].vue:55-69`
2. `start` loads the phone model and opens the microphone: `app/composables/useRecite.ts:146`
3. The voice detector ends a phrase at a pause, or after 12 s: `shared/lib/recite/vad.ts:36`, `app/composables/useRecite.ts:21`, `app/composables/useRecite.ts:120`
4. A finished phrase goes to the speech server, or to the phone model if that gives nothing: `app/composables/useRecite.ts:90`
5. Phrases are matched in order. A slow one holds back those after it: `app/composables/useRecite.ts:70-73`
6. The matcher updates the words, and new mistakes make a sound: `app/composables/useRecite.ts:79`

## If you change this

- **Hits:** `generation`, which stops answers from an earlier attempt being used (`app/composables/useRecite.ts:105`), and the microphone permission header (`nuxt.config.ts:10`)
- **Does not hit:** saved state. Results are not kept after you leave the page

## Surfaces

| Surface | Role |
|---|---|
| recite page | runs it |

## See

- Objects: [word matcher](../objects/recite/word-matcher.md), [phone model](../objects/recite/phone-model.md), [speech server](../objects/recite/speech-server.md)
- Source: [useRecite.ts](../../app/composables/useRecite.ts)
