---
type: object
description: The one player that runs across all pages
universe: live
status: verified
verified: 2026-12-23 @ a642c38
entity: app/utils/player.ts
---

# Player

Plays a passage with repeats and as little gap as possible. There is one for the whole app, so it keeps playing between pages.

## Why this shape

Two audio elements take turns: one plays while the other loads the next file. While the screen is locked, the element that is playing moves on by itself, because phones may refuse to start a second one: `app/utils/player.ts:460-466`

## Shape

- One shared player: `app/composables/usePlayer.ts:15`. `playParts` applies the saved reciter, speed, repeats and surah intro: `app/composables/usePlayer.ts:34`
- A new play cancels the old one with a token: `app/utils/player.ts:300`
- Skips silence around verse files: `app/utils/player.ts:172-180`, measured by `app/utils/verseTrim.ts:23`
- With "keep recent" on, a file not yet on the device plays from its download as the bytes arrive (a MediaSource), and the same download saves it: `app/utils/player.ts:391`, `app/utils/streamSource.ts:31`. Without MediaSource it plays the address while the download saves alongside, so that file is fetched twice. Surah files with timings are saved only up to 8 MB: `app/utils/player.ts:358-362`
- The first time a verse file plays, its silence isn't skipped yet: it is measured once saved. The next four verse files download at once, and are cancelled when a jump means they are no longer coming up: `app/utils/player.ts:671`
- With the screen locked, nothing plays from a MediaSource: Chrome on Android can keep one "playing" without sound. When the page is hidden, a streaming element moves to the saved file or the address at the same place, and new files play from the address while they save: `app/utils/player.ts:247`, `app/utils/player.ts:260`
- A silent 10-second loop plays alongside the recitation, in step with play and pause, so a locked Android phone keeps treating the page as playing media (Chrome counts audio of 5 seconds or less as a short sound, and verse files are often that short). A pause of the loop by the phone pauses the recitation: `app/utils/player.ts:212`
- Surah intro: a part that starts a surah from verse 1 can begin with the surah's name and Makki or Madani, then Bismillah, chosen in settings separately for normal listening and for repeating (`shared/lib/audio/intro.ts`). The name is a segment with no audio: the player pauses the recitation (the silent loop keeps playing) and the device's voice says it (`app/utils/announce.ts`), `app/utils/player.ts:515`. With the screen locked it is skipped, and locking mid-name moves straight on. Bismillah is the whole-surah file's own opening when it has one before verse 1, otherwise the reciter's Al-Fatihah verse 1, loaded only when needed (`app/utils/player.ts:338`). A Bismillah that fails to load is skipped. Intro segments play once per round and are never highlighted

## Connected to

- **joins:** [track](track.md), [offline audio](offline-audio.md)
- **looks-like-but-is-not:** the recite mistake sound, which is in `app/utils/recite/feedback.ts`

## If you change this

- **Hits:**
  - `PlayerState`: the player dock, the reader's highlighted verse and `usePlayer`
  - Saving while playing: which files offline audio keeps as recent, `app/utils/player.ts:365`
  - Lock-screen controls and their playing or paused state: `app/utils/player.ts:894`, `app/utils/player.ts:899`
- **Does not hit:** the service worker, which leaves audio alone: `public/sw.js:7`

## Surfaces

| Surface | Role |
|---|---|
| reader, memorise sheet, downloads, recite page | start playback |
| player dock, lock screen | control it |
| settings drawer, memorise sheet | choose the surah intro |

## See

- Source: [player.ts](../../../app/utils/player.ts), [usePlayer.ts](../../../app/composables/usePlayer.ts), [intro.ts](../../../shared/lib/audio/intro.ts), [announce.ts](../../../app/utils/announce.ts)
