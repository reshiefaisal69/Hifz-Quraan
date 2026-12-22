# Hifz Quraan

Hifz Quraan is a Quran reader for reading, listening and memorising (hifz). It
covers the core reading features of Quran.com without accounts, and adds tools
for memorising: verse-range repeat with any reciter, and recitations kept on
the device for offline use.

## Features

- Read by surah, juz (1-30) or Madani mushaf page (1-604), with short links
  such as `/2:255` and `/36`
- Verse by verse view, and a reading view with continuous Arabic text by page
- Uthmani, IndoPak and colour-coded tajweed script, with adjustable font size
- Up to five translations at once, with footnotes, and verse transliteration
- Word by word meaning and transliteration, and tap a word to hear it
- Reciters from Quran.com (the whole Quran.com list, plus its verse-by-verse
  recitations) and from Islamic Network
- Gapless recitation: reciters with one file per surah play verse after verse
  with no gap, using the verse timings; verse-by-verse reciters have the next
  verse loaded before the current one ends, and the silence recorded before
  and after each verse file is skipped so verses run on with a short breath
- Recite from memory: the verses are hidden, you recite aloud, and each word
  appears as you say it, with wrong, skipped and added words in red and an
  optional sound. A speech model trained on Quran recitation runs on the
  device (downloaded once, up to 120 MB). Optionally, each finished phrase is
  checked again by a bigger Quran-trained model on your own speech server
  (`speech-server/`, for example on Oracle Cloud's free Ampere server)
- Memorise a passage: pick a surah, a verse range (for example 79:20-36) and a
  reciter, play each verse up to 20 times and the passage up to 20 times or
  until you stop, at 0.5x to 2x speed
- Offline: download any reciter's surah or verse range to play with no
  connection; the last three recitations played are kept automatically;
  Islamic Network recitations can also be saved as one MP3 file
- Installable web app (add to home screen) that opens offline
- Tafsir for every verse, surah information, full-text search
- Bookmarks, "continue reading", light, sepia and dark themes; all saved on
  this device only (there are no accounts)

## Running it

Requires Node.js 22.22 or newer (24 is used in CI).

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && node .output/server/index.mjs
```

Checks:

```bash
npm run lint
npm run typecheck
npm test                  # unit and component tests (Vitest)
npm run test:integration  # builds, then runs the app against a fake Quran API
```

### Stack

- [Nuxt 4](https://nuxt.com) with Vue 3.5 for the pages, and Nuxt's built-in
  server (Nitro) for the API routes. One project, deployed to Vercel with
  Nitro's Vercel preset. The pages and the API are kept apart so a future
  mobile app (for example Capacitor) can reuse the same Vue screens and call
  the same API.
- Vitest and Vue Test Utils for tests, ESLint with typescript-eslint and
  eslint-plugin-vue.

### Quran data and credentials

The browser never calls the Quran API directly. It calls this app's
`/api/quran/*` route, which only forwards a fixed list of read-only routes
(`server/lib/allowlist.ts`), and `/api/reciters`, which merges the reciter
lists.

- With no settings, the server uses the public `api.quran.com` v4 endpoint.
  The Quran Foundation has deprecated it, though it is still online.
- To use the supported Quran Foundation Content API, copy `.env.example` to
  `.env` and set `QF_CLIENT_ID` and `QF_CLIENT_SECRET`. The server gets an
  OAuth2 token and keeps it; the secret never reaches the browser.

### Recitation audio

Audio always comes straight from the reciter's host; this app never re-hosts
or proxies it.

- Quran.com chapter reciters: one file per surah from Quran Foundation's audio
  hosts, with verse timings from `chapter_recitations/{id}/{surah}`.
- Quran.com verse-by-verse recitations: one file per verse.
- Islamic Network (`cdn.islamic.network`): one file per verse.

Downloads and recently played files are stored in the browser's Cache
Storage, with a small index in localStorage (`app/utils/audioStore.ts`).
The service worker (`public/sw.js`) keeps the app and recently read Quran text
for up to seven days, as the Quran Foundation terms allow.

## Code layout

- `app/pages/` — pages (Nuxt file routing)
- `app/components/` — reader, verse card, player dock, memorise sheet,
  settings drawer, reciter picker
- `app/utils/player.ts` — the recitation player (two audio elements, gapless
  moves, repeats); `audioStore.ts` (offline cache), `downloads.ts`
- `shared/lib/audio/` — reciters, tracks, the play timeline and repeat
  logic, the cache index, MP3 joining (no browser code, fully unit-tested)
- `shared/lib/recite/` — recite from memory: Arabic text cleanup, word
  alignment, the session and pause detection (no browser code, unit-tested)
- `app/pages/recite/`, `app/composables/useRecite.ts`, `app/utils/recite/`,
  `app/workers/recognizer.worker.ts` — the recite page, microphone and the
  speech model's worker
- `shared/lib/quran/` — API client, types, verse keys, navigation
- `shared/lib/html/sanitize.ts` — allow-list parser for HTML from the API
  (translations, tafsir, tajweed); API HTML is never injected as raw HTML
- `server/api/` — `/api/quran/*`, `/api/reciters`, and `/api/recite/*` (passes
  finished phrases to the speech server)
- `speech-server/` — the optional speech server (Python, faster-whisper) and
  its setup for Oracle Cloud's free Ampere server; see its README
- `server/lib/` — upstream client, OAuth token handling, proxy allowlist
- `public/` — service worker, web app manifest, icons, offline page
- `tests/` — fixtures, component tests and the integration test

## Credits

- Quran text, translations, word by word data, tafsir, chapter information and
  Quran.com recitations: [Quran Foundation](https://quran.foundation) API and
  audio hosts, used under the Quran Foundation developer terms. Downloads of
  these recitations stay inside the app (the terms don't allow exporting
  them). Translators, tafsir authors and reciters are credited where their
  work is shown.
- Islamic Network recitations: [alquran.cloud](https://alquran.cloud), whose
  terms allow streaming and downloading them for personal and educational use.
- Recite from memory: Tarteel AI's
  [whisper-tiny-ar-quran](https://huggingface.co/tarteel-ai/whisper-tiny-ar-quran)
  speech model (Apache-2.0), in an ONNX copy pinned to one version, run with
  [Transformers.js](https://github.com/huggingface/transformers.js)
  (Apache-2.0), which is loaded from jsDelivr only when recite mode is used.
- Fonts: Amiri Quran, Scheherazade New and Literata, SIL Open Font License,
  via Fontsource.

Hifz Quraan is an independent project and is not affiliated with Quran.com,
the Quran Foundation or Islamic Network.

## Agent workflow

- `.claude/skills/agent-workflow-setup/` — the agent workflow setup skill
  (verifier, worker, judge and memory agents, `/ship-feature`), with a final
  human code review and no automatic merging.

## Branches and deploys

- `main` is the live app at hifz-quraan.vercel.app. It deploys to Vercel
  production after the CI checks pass.
- `develop` is the sandbox at hifz-quraan-develop.vercel.app. It deploys as a
  Vercel preview after the same checks, and you sign in to Vercel to open it.
- New work goes into `develop` by pull request. Once it has been tested on the
  sandbox, a pull request from `develop` into `main` takes it live.

## License

The code in this repository is under the MIT License (see `LICENSE`). Quran
text, translations, tafsir and recitations are not part of this repository;
the app loads them from the Quran Foundation and Islamic Network under their
own terms.

## Rules

Nothing in this repository is merged automatically. Every change ends in a
code review by the owner, and merging is the owner's decision.
