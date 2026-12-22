# Hifz Quraan

Hifz Quraan is a Quran reader for reading, listening and memorising (hifz).
The first version aims to match the core reading features of Quran.com, without
accounts or login. Memorisation features will be added on top.

## Features

- Read by surah, juz (1-30) or Madani mushaf page (1-604), with short links
  such as `/2:255` and `/36`
- Verse by verse view, and a reading view with continuous Arabic text by page
- Uthmani, IndoPak and colour-coded tajweed script, with adjustable font size
- Up to five translations at once, with footnotes, and verse transliteration
- Word by word meaning and transliteration, on hover or under each word, and
  tap a word to hear it
- Recitations from many reciters: play a surah, juz, page, single verse, or
  from any verse onwards, with speed control, verse repeat and range repeat for
  memorisation, and the current verse highlighted and followed on screen
- Tafsir for every verse, with a choice of tafsir
- Search: jump to a surah (by number, name, meaning or Arabic name), a verse,
  a juz or a page, and full-text search of the Quran
- Surah information pages
- Bookmarks, "continue reading", light, sepia and dark themes; all saved on
  this device only (there are no accounts yet)

## Running it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
```

Checks:

```bash
npm run lint
npm run typecheck
npm test                  # unit and component tests (Vitest)
npm run test:integration  # builds, then runs the app against a fake Quran API
```

### Quran data and credentials

The browser never calls the Quran API directly. It calls this app's
`/api/quran/*` proxy, which only forwards a fixed list of read-only routes
(`src/lib/server/allowlist.ts`).

- With no settings, the proxy uses the public `api.quran.com` v4 endpoint.
  The Quran Foundation has deprecated it, though it is still online.
- To use the supported Quran Foundation Content API, copy `.env.example` to
  `.env.local` and set `QF_CLIENT_ID` and `QF_CLIENT_SECRET`. The server gets
  an OAuth2 token and keeps it; the secret never reaches the browser.

## Code layout

- `src/app/` — pages (Next.js App Router) and the `/api/quran` proxy
- `src/components/` — reader, verse card, audio player, settings drawer
- `src/lib/quran/` — API client, types, verse keys, audio queue, navigation
- `src/lib/html/sanitize.ts` — allow-list parser for HTML from the API
  (translations, tafsir, tajweed); API HTML is never injected as raw HTML
- `src/lib/server/` — upstream client, OAuth token handling, proxy allowlist
- `src/lib/store/` — settings, bookmarks and reading place in localStorage
- `tests/` — fixtures, test helpers and the integration test

## Credits

- Quran text, translations, word by word data, tafsir, chapter information and
  recitations: [Quran Foundation](https://quran.foundation) API, used under the
  Quran Foundation developer terms. Translators, tafsir authors and reciters
  are credited where their work is shown.
- Fonts: Amiri Quran and Scheherazade New, SIL Open Font License, via
  Fontsource.

Hifz Quraan is an independent project and is not affiliated with Quran.com or
the Quran Foundation.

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
the app loads them from the Quran Foundation API under its own terms.

## Rules

Nothing in this repository is merged automatically. Every change ends in a
code review by the owner, and merging is the owner's decision.
