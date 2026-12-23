---
type: object
description: The small speech model that runs in the browser
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/recite/model.ts
---

# Phone model

The small speech model that runs on the person's own device, called "the phone's model" in the code. It gives live words, and does every check when the speech server can't.

## Why this shape

It runs in a worker so the page stays smooth. Both the model and its library are pinned to a version, so they can't change under the app. Live checks can be skipped; finished phrases never are.

## Shape

- Model, version and download size: `shared/lib/recite/model.ts:8`. Library: `shared/lib/recite/model.ts:43`
- Start tokens are given directly, because this copy refuses a language option: `shared/lib/recite/model.ts:20-27`
- Page side and queue: `app/utils/recite/recognizer.ts:131`. Worker: `app/workers/recognizer.worker.ts:38`
- Messages between them: `app/utils/recite/protocol.ts:3-10`

## Connected to

- **joins:** [word matcher](word-matcher.md)
- **looks-like-but-is-not:** [speech server](speech-server.md), a different and bigger model

## If you change this

- **Hits:**
  - Model id: `modelDownloaded` looks for it, and for a decoder file name, in the cache: `app/utils/recite/recognizer.ts:154`
  - `sizeMb` and `credit`, which people are shown, and the README's credits
  - Audio rate: 16 kHz is written separately in `app/utils/recite/mic.ts:4`, `shared/lib/recite/vad.ts:21`, `app/composables/useRecite.ts:19`, `app/utils/recite/recognizer.ts:89` and `app/workers/recognizer.worker.ts:91`
  - The isolation headers let it use several processor cores: `nuxt.config.ts:11-15`
- **Does not hit:** offline audio or the service worker's caches

## Surfaces

| Surface | Role |
|---|---|
| recite page, settings drawer | load, time and remove it |

## See

- Source: [model.ts](../../../shared/lib/recite/model.ts), [recognizer.ts](../../../app/utils/recite/recognizer.ts), [recognizer.worker.ts](../../../app/workers/recognizer.worker.ts)
