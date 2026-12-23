# How to read the map

1. Start from [effects](effects/CONTEXT.md) if you are changing something, or from a cluster's `_index.md` if you are learning.
2. Read the card, then the source it cites. If they disagree, the source wins: fix the card.
3. Stop at the first level of "Hits". Follow a link only if your change reaches that part.

Paths such as `app/app.vue:3` start at the repository root.

## Words that mean more than one thing

| Word | Meaning here |
|---|---|
| store | `shared/lib/store/` holds settings and bookmarks in localStorage. `shared/lib/audio/store.ts` holds the rules for offline audio, and `app/utils/audioStore.ts` does the storing |
| session | one recite-from-memory attempt (`ReciteSession`). There are no user accounts or logins |
| model | the speech model: a small one in the browser, a bigger one on the speech server. Not a data model |
| server | `server/` is this app's own server (Nitro). `speech-server/` is a separate Python program |
| chapter, surah | the same thing: `chapter` in code and the API, `surah` in pages and URLs |
| `qa`, `qc`, `in` | reciter sources: Quran.com by verse, Quran.com by chapter, Islamic Network |
| regroup, split, merge | ways the [word matcher](objects/recite/word-matcher.md) accepts words heard with different spacing |
| sandbox | the deploy of `develop`, not an isolated test environment |
| legacy | the public `api.quran.com` API. Deprecated, but it is the default and in use |

## Universes

| Universe | Rule |
|---|---|
| live | in force: build on it |
| leftover | still there, but not the main path |
| ghost | named but not wired in: don't build on it |

Every card here is live. These are not:

| What | Universe | Where |
|---|---|---|
| `buildPlayQueue` | ghost: only its test uses it; playback uses `buildPass` | `shared/lib/quran/audio.ts:49` |
| `nextDistinctUrl` | ghost: only its test uses it; the player has `nextToPrepare` | `shared/lib/audio/timeline.ts:105` |
| `filesForRange` | ghost: only its test uses it | `shared/lib/audio/tracks.ts:105` |
| `trackSource` | ghost: nothing uses it | `shared/lib/audio/tracks.ts:119` |
| React in comments | leftover: the app is Vue | `shared/lib/store/localStore.ts:1`, `shared/lib/html/sanitize.ts:4` |
| `speech-server.env.example`, `convert-model.sh` | ghost: named in a comment but don't exist; see `speech-server/deploy/setup.sh` and `speech-server/convert_model.py` | `speech-server/app.py:10` |
| `recitationId` setting | leftover: read once to upgrade old saved settings | `shared/lib/store/settings.ts:89` |
