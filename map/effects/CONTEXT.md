# What a change hits

Find your change and open the cards named. If this page and a card disagree, fix this page after checking the code.

## Easy to miss

A search for imports won't show these, and the type checker won't catch them.

| If you change | Also check | Card |
|---|---|---|
| the settings name, or the theme names | the script in `app/app.vue` | [saved state](../objects/platform/saved-state.md) |
| the audio cache name | the clean-up rule in `public/sw.js` | [offline audio](../objects/audio/offline-audio.md) |
| an API path or parameter | the allowlist: unlisted parameters are dropped without an error | [API proxy](../objects/platform/api-proxy.md) |
| `speech-server/app.py`, its setup files or requirements | rebuild `oracle-init.sh`; CI won't tell you | [speech server](../objects/recite/speech-server.md) |
| audio format or time limits for recite checks | browser, app server and Python must agree | [speech server](../objects/recite/speech-server.md) |
| `offline.html`, the manifest or an icon | `VERSION` in `public/sw.js`, or people keep the old copy | [service worker](../objects/platform/service-worker.md) |
| a `GET /api/` route | the service worker saves its answer for up to seven days | [service worker](../objects/platform/service-worker.md) |
| an optional field, or a new choice, of a setting or download | its `sanitize` function and lists of choices, or the value is lost | [saved state](../objects/platform/saved-state.md), [track](../objects/audio/track.md) |

## By area

| If you are changing | Open |
|---|---|
| how verses load or look | [read verses](../processes/read-verses.md), [quran data](../objects/content/quran-data.md) |
| translations, tafsir, footnotes, tajweed colours | [API HTML](../objects/content/api-html.md) |
| links, bookmarks, verse numbers | [verse key](../objects/content/verse-key.md), [saved state](../objects/platform/saved-state.md) |
| reciters, or who can be saved as MP3 | [reciter](../objects/audio/reciter.md) |
| playback, gaps, repeats | [play a passage](../processes/play-passage.md), [player](../objects/audio/player.md), [track](../objects/audio/track.md) |
| downloads and offline audio | [offline audio](../objects/audio/offline-audio.md), [service worker](../objects/platform/service-worker.md) |
| mistakes shown while reciting | [word matcher](../objects/recite/word-matcher.md) |
| microphone, pauses, live words | [recite from memory](../processes/recite-from-memory.md), [phone model](../objects/recite/phone-model.md) |
| the bigger speech model | [speech server](../objects/recite/speech-server.md) |
| settings or themes | [saved state](../objects/platform/saved-state.md) |
| CI, deploys, environment variables | [release](../processes/release.md), [API proxy](../objects/platform/api-proxy.md) |

## Outside this repository

Nothing in the code shows these, so check them by hand.

| Outside | Relies on |
|---|---|
| Vercel project settings | names of environment variables, `vercel.json` |
| GitHub Actions settings | secret `VERCEL_TOKEN` and the optional variables |
| Oracle Cloud | a pasted copy of `oracle-init.sh`, which won't update itself |
| people's browsers | localStorage names, cache names, saved links |
