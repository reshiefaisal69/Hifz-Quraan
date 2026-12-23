---
type: process
description: Playing or downloading a range of verses
universe: live
status: verified
verified: 2026-12-23 @ a642c38
consumes: [../objects/audio/reciter.md, ../objects/audio/track.md, ../objects/platform/saved-state.md]
produces: [../objects/audio/offline-audio.md]
---

# Play a passage

From "play these verses" to sound, with repeats, and a copy kept on the device.

## Input → Movement → Output

A page asks for one or more verse ranges. The player gets the track, builds the play order with repeats, and moves through it. Files it plays are kept as recent where the host allows.

## Why this shape

Saving happens while playing, from the same download, so playback starts at once and repeating a passage needs no new download. If saving fails, the same audio streams instead.

## Steps

1. `playParts` adds the saved reciter, speed and repeats: `app/composables/usePlayer.ts:29`
2. `loadTrack` gets files and timings, or uses a download if the request fails: `app/utils/audioSources.ts:48`
3. `buildPass` makes the play order: `app/utils/player.ts:285`
4. `load` plays a saved file from the device, or plays a new one as it downloads and saves: `app/utils/player.ts:334`
5. `advance` moves on, and `prepareAhead` readies the next file and keeps the next four downloading: `app/utils/player.ts:649`, `app/utils/player.ts:500`

Downloading uses the same track, then records the files as a download: `app/utils/downloads.ts:34`

## If you change this

- **Hits:** the downloads page, "Listen to those verses" after reciting (`app/pages/recite/[surah].vue:145`), and `app/utils/player.test.ts`
- **Does not hit:** tapping one word, which has its own audio element: `app/utils/player.ts:758`

## Surfaces

| Surface | Role |
|---|---|
| reader, memorise sheet, downloads page, recite page | start it |

## See

- Objects: [player](../objects/audio/player.md), [track](../objects/audio/track.md), [offline audio](../objects/audio/offline-audio.md)
- Source: [player.ts](../../app/utils/player.ts)
