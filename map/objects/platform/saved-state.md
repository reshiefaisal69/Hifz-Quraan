---
type: object
description: Settings, bookmarks and last read, kept in the browser
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/store/settings.ts
---

# Saved state

Settings, bookmarks and the last verse read. They are kept in the browser's localStorage and never stored on a server.

## Why this shape

Anything read back is cleaned first, so old or damaged data can't break the page. The server always renders with the defaults, and the saved values are applied once the page starts, which keeps both renders the same.

## Shape

- Shared store: `shared/lib/store/localStore.ts:12`. Vue side: `app/composables/useStores.ts:10`
- Names: `hifz-quraan:settings:v1` (`shared/lib/store/settings.ts:150`) and `hifz-quraan:reading:v1` (`shared/lib/store/bookmarks.ts:60`)
- `surahIntro` holds two choices, for normal listening (on by default) and for repeating (off by default), each with the name and Bismillah: `shared/lib/audio/intro.ts`
- Theme and font sizes are applied in `app/plugins/client-setup.client.ts:15-21`

## Connected to

- **joins:** [reciter](../audio/reciter.md) by `reciterKey`, [verse key](../content/verse-key.md)
- **looks-like-but-is-not:** [offline audio](../audio/offline-audio.md), which has its own index

## If you change this

- **Hits:**
  - Settings name, or the `theme` field: `app/app.vue:3` has both typed in, to set the theme before the page paints
  - A new setting must be added in three places: the type, the defaults and `sanitizeSettings`. The type checker catches a missing required field, but an optional one is silently dropped on every save: `shared/lib/store/settings.ts:114`, `shared/lib/store/localStore.ts:42`
  - A new choice for an existing setting: also its list at `shared/lib/store/settings.ts:74-79`, or it resets on every save
  - A new theme: that list, plus the picker (`app/components/SettingsDrawer.vue:129`), `app/app.vue:3` and the colours in `app/assets/css/main.css:36-48`
  - Renaming either key: people lose what they saved, unless you copy it over
- **Does not hit:** a second device. Nothing syncs

## Surfaces

| Surface | Role |
|---|---|
| settings drawer, player dock, memorise sheet, reader, bookmarks | read and write |

## See

- Source: [settings.ts](../../../shared/lib/store/settings.ts), [bookmarks.ts](../../../shared/lib/store/bookmarks.ts), [useStores.ts](../../../app/composables/useStores.ts)
