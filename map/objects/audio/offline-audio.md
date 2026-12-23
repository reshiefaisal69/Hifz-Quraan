---
type: object
description: Downloads and recently played files kept on the device
universe: live
status: verified
verified: 2026-12-23 @ 683a7f9
entity: app/utils/audioStore.ts
---

# Offline audio

Recitations kept on the device: the last three reciter-and-surah groups played, and anything the person downloads.

## Why this shape

The audio is in the browser's Cache Storage and a small index in localStorage says what is there and why. A file used by both a recent play and a download is stored once, and deleted only when nothing refers to it: `shared/lib/audio/store.ts:116`

## Shape

- Rules, with no browser code: `shared/lib/audio/store.ts:39`. Storing: `app/utils/audioStore.ts:38`
- Names: cache `hifz-audio-v1`, index `hifz-quraan:audio:v1`: `app/utils/audioStore.ts:11-12`
- Each file has one shared download at a time, joined by playing, fetching ahead and downloads; its bytes can be played before it is complete, and it is cancelled when nobody holds it: `app/utils/audioStore.ts:120`, `app/utils/audioStore.ts:211`
- A host that blocks saving is remembered for the visit, and its audio streams instead: `app/utils/audioStore.ts:284`

## Connected to

- **owned-by:** [player](player.md) for recent plays, `app/utils/downloads.ts:34` for downloads
- **joins:** [service worker](../platform/service-worker.md) by the cache name
- **looks-like-but-is-not:** [saved state](../platform/saved-state.md), which holds settings and bookmarks

## If you change this

- **Hits:**
  - Cache name: the service worker deletes every `hifz-` cache except its own and those starting `hifz-audio`. Any other `hifz-` name loses people's downloads at the next update: `public/sw.js:25`
  - Either name: files already saved are no longer found, unless you move them
  - `sanitizeIndex` drops fields it doesn't list: `shared/lib/audio/store.ts:52`
- **Does not hit:** the speech model's files, in a separate cache: `shared/lib/recite/model.ts:46`

## Surfaces

| Surface | Role |
|---|---|
| player, memorise sheet, downloads page | read and write |

## See

- Source: [audioStore.ts](../../../app/utils/audioStore.ts), [store.ts](../../../shared/lib/audio/store.ts)
