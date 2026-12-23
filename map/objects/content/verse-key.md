---
type: object
description: Verse numbers such as 2:255, links and the fixed counts
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/quran/verseKey.ts
---

# Verse key

A verse is named by text such as `2:255` everywhere: links, bookmarks, audio, recite mode and the API.

## Why this shape

One text form works as a URL part, a storage value and an API value. It is always checked against fixed verse counts, so a bad link or bad saved value is refused early.

## Shape

- Parse and check: `shared/lib/quran/verseKey.ts:21`. Route numbers: `shared/lib/quran/verseKey.ts:34`
- Counts and default ids: `shared/lib/quran/constants.ts:6-19`
- Link to a verse: `shared/lib/quran/navigate.ts:29`. Short links such as `/2:255`: `app/pages/[slug].vue:8-11`
- Order: `compareVerseKeys` lives in the audio file: `shared/lib/quran/audio.ts:79`

## Connected to

- **joins:** [quran data](quran-data.md), [track](../audio/track.md), [saved state](../platform/saved-state.md), [word matcher](../recite/word-matcher.md)
- **looks-like-but-is-not:** the verse number across the whole Quran (1 to 6236), used only for Islamic Network files: `shared/lib/audio/tracks.ts:33`

## If you change this

- **Hits:**
  - Saved bookmarks and last read: keys that no longer parse are dropped: `shared/lib/store/bookmarks.ts:30`
  - The verse link format is also written by hand in several pages: search `app/` for `?verse=`. It is read at `app/pages/surah/[id]/index.vue:17`
  - `VERSE_COUNTS` also decides Islamic Network file numbers: `shared/lib/audio/tracks.ts:46-49`
  - Code that splits the text itself, such as `app/utils/verseText.ts:25`
- **Does not hit:** reciter keys (`qa:7`), which look similar but are parsed separately: `shared/lib/audio/reciters.ts:134`

## Surfaces

| Surface | Role |
|---|---|
| all pages, bookmarks, player, recite mode | read |

## See

- Source: [verseKey.ts](../../../shared/lib/quran/verseKey.ts), [constants.ts](../../../shared/lib/quran/constants.ts)
