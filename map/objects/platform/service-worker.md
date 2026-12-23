---
type: object
description: Opening and reading the app with no connection
universe: live
status: verified
verified: 2026-12-23 @ a642c38
entity: public/sw.js
---

# Service worker

Keeps the app's files, pages and recently read Quran text, so it opens and reads offline.

## Why this shape

Pages and data come from the network first, with a saved copy as the fallback. Copies are used for at most seven days, because the Quran Foundation terms don't allow keeping API content longer: `public/sw.js:5-6`

## Shape

- Cache names and the seven-day limit: `public/sw.js:9-15`
- What is handled and how: `public/sw.js:88-101`
- Registered in `app/plugins/client-setup.client.ts:30`, but not in development
- `/sw.js` is always checked for a newer version: `nuxt.config.ts:53`
- Installing the app: the manifest is fetched with credentials, so a Vercel preview behind sign-in can read it (`nuxt.config.ts:43`). The browser's install offer is kept from start-up (`app/plugins/client-setup.client.ts:13`, `app/composables/useInstall.ts:20`) for the button in Settings, "App on this device": `app/components/SettingsDrawer.vue:215`

## Connected to

- **joins:** [offline audio](../audio/offline-audio.md) by the cache name
- **looks-like-but-is-not:** the speech model's worker, `app/workers/recognizer.worker.ts`

## If you change this

- **Hits:**
  - The clean-up rule: loosening it can delete people's downloaded recitations: `public/sw.js:25`
  - Editing `offline.html`, the manifest or an icon: also raise `VERSION`, or people keep the old copy: `public/sw.js:79-86`
  - `VERSION`: a new value deletes the old saved files, pages and data
  - Any new `GET /api/` route is saved for up to seven days, even if it sends `no-store`: `public/sw.js:96`, `public/sw.js:55-61`. `/api/recite/status` is already saved this way
  - `offline.html`, the manifest and `icon.svg` must exist, or installing fails: `public/sw.js:18`
- **Does not hit:** audio from reciters' hosts, or anything on another site: `public/sw.js:92`

## Surfaces

| Surface | Role |
|---|---|
| every page in a production build | goes through it |

## See

- Source: [sw.js](../../../public/sw.js)
- Test: [sw.test.ts](../../../tests/unit/sw.test.ts), which reads the file from `public/sw.js`
