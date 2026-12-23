---
type: object
description: Who can be played, and what their terms allow
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/audio/reciters.ts
---

# Reciter

A voice the player can use, named by a key such as `qa:7`, `qc:12` or `in:ar.alafasy`.

## Why this shape

Three sources supply audio in different ways and under different terms. The key's prefix says which source it is, so the rest of the app can load, play and save correctly without a lookup.

## Shape

- Key format: `shared/lib/audio/reciters.ts:136`. Default: `shared/lib/audio/reciters.ts:56`
- `exportable` is true only for Islamic Network, because the Quran Foundation terms don't allow saving its files as MP3: `shared/lib/audio/reciters.ts:8-11`
- List: merged by `server/api/reciters.get.ts:30-34`. If the request fails, the browser uses the Islamic Network list: `app/utils/audioSources.ts:30`

## Connected to

- **owns:** [track](track.md), one per reciter and surah
- **joins:** [saved state](../platform/saved-state.md) by `reciterKey`
- **looks-like-but-is-not:** a [verse key](../content/verse-key.md)

## If you change this

- **Hits:**
  - Key format: saved settings fall back to the default reciter (`shared/lib/store/settings.ts:87-91`), and downloads are looked up by it (`shared/lib/audio/store.ts:149`)
  - A new source: `loadTrack` treats anything that isn't `in` or `qa` as `qc`: `app/utils/audioSources.ts:55-67`
  - `exportable`: the Save MP3 button (`app/components/MemoriseSheet.vue:214`) and its check (`app/utils/downloads.ts:82`). Files are joined by `shared/lib/audio/mp3.ts:27`
- **Does not hit:** single-word audio, which always comes from one host: `shared/lib/quran/constants.ts:22`

## Surfaces

| Surface | Role |
|---|---|
| reciter picker, memorise sheet, player, downloads | read |

## See

- Source: [reciters.ts](../../../shared/lib/audio/reciters.ts)
