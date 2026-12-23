---
type: object
description: Audio files and verse timings, and the order they play in
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/audio/tracks.ts
---

# Track

The audio for one surah by one reciter (`SurahTrack`), and the list of pieces (`Segment`) the player plays from it.

## Why this shape

Some reciters have a file per verse and some have one per surah with timings. A track hides that: every verse has a URL and, when needed, a start and end. Repeats and order are worked out separately with no browser code, so they can be unit-tested.

## Shape

- Track: `shared/lib/audio/tracks.ts:16`. Built by source: `shared/lib/audio/tracks.ts:42`, `shared/lib/audio/tracks.ts:55`, `shared/lib/audio/tracks.ts:80`
- With no timings, the whole surah plays as one piece: `shared/lib/audio/tracks.ts:97-99`
- Play order: `buildPass` (`shared/lib/audio/timeline.ts:54`). Repeat 0 means "until stopped": `shared/lib/audio/timeline.ts:87`
- A surah started from verse 1 can begin with intro segments (`intro: "name"` with no audio, or `"bismillah"`), which carry the first verse's key and index and play once per round: `shared/lib/audio/timeline.ts:62-67`, `shared/lib/audio/intro.ts`
- Keep playing, seek or change file: `shared/lib/audio/timeline.ts:124`

## Connected to

- **owned-by:** [reciter](reciter.md)
- **joins:** [verse key](../content/verse-key.md)
- **looks-like-but-is-not:** `buildPlayQueue`, an unused older queue ([universes](../../CONTEXT.md#universes))

## If you change this

- **Hits:**
  - [Player](player.md), which plays the segments
  - Saved downloads keep a copy of the track. A new field must also be added to `sanitizeIndex`, or it is lost on reload: `shared/lib/audio/store.ts:89-101`
- **Does not hit:** the repeat choices in settings, which are stored separately: `shared/lib/store/settings.ts:25-27`

## Surfaces

| Surface | Role |
|---|---|
| player, downloads | read |

## See

- Source: [tracks.ts](../../../shared/lib/audio/tracks.ts), [timeline.ts](../../../shared/lib/audio/timeline.ts)
