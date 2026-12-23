---
type: object
description: The one player that runs across all pages
universe: live
status: verified
verified: 2026-12-23 @ 683a7f9
entity: app/utils/player.ts
---

# Player

Plays a passage with repeats and as little gap as possible. There is one for the whole app, so it keeps playing between pages.

## Why this shape

Two audio elements take turns: one plays while the other loads the next file. While the screen is locked, the element that is playing moves on by itself, because phones may refuse to start a second one: `app/utils/player.ts:312-318`

## Shape

- One shared player: `app/composables/usePlayer.ts:14`. `playParts` applies the saved reciter, speed and repeats: `app/composables/usePlayer.ts:29`
- A new play cancels the old one with a token: `app/utils/player.ts:176`
- Skips silence around verse files: `app/utils/player.ts:128-135`, measured by `app/utils/verseTrim.ts:23`
- With "keep recent" on, a file not yet on the device plays from its download as the bytes arrive (a MediaSource), and the same download saves it: `app/utils/player.ts:244`, `app/utils/streamSource.ts:31`. Without MediaSource it plays the address while the download saves alongside, so that file is fetched twice. Surah files with timings are saved only up to 8 MB: `app/utils/player.ts:212-215`
- The first time a verse file plays, its silence isn't skipped yet: it is measured once saved. The next four verse files download at once, and are cancelled when a jump means they are no longer coming up: `app/utils/player.ts:462`

## Connected to

- **joins:** [track](track.md), [offline audio](offline-audio.md)
- **looks-like-but-is-not:** the recite mistake sound, which is in `app/utils/recite/feedback.ts`

## If you change this

- **Hits:**
  - `PlayerState`: the player dock, the reader's highlighted verse and `usePlayer`
  - Saving while playing: which files offline audio keeps as recent, `app/utils/player.ts:218`
  - Lock-screen controls: `app/utils/player.ts:663`
- **Does not hit:** the service worker, which leaves audio alone: `public/sw.js:7`

## Surfaces

| Surface | Role |
|---|---|
| reader, memorise sheet, downloads, recite page | start playback |
| player dock, lock screen | control it |

## See

- Source: [player.ts](../../../app/utils/player.ts), [usePlayer.ts](../../../app/composables/usePlayer.ts)
