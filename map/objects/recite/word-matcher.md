---
type: object
description: Comparing what was heard with the passage
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/recite/align.ts
---

# Word matcher

Decides whether each word of a passage was said correctly, said wrong, skipped, or not reached yet (`align`, run by `ReciteSession`).

## Why this shape

Speech models write plain Arabic and put spaces in odd places, while the passage is in Uthmani script. Both sides are cut down to bare letters, then lined up at the lowest total cost, so spelling and spacing differences aren't mistakes but clearly different words are. Strict mode forgives less.

## Shape

- Bare letters and spellings: `shared/lib/recite/normalize.ts:36`, `shared/lib/recite/normalize.ts:45`
- Thresholds and costs: `shared/lib/recite/align.ts:57-73`. The costs are balanced against each other
- Moved spaces: up to three words of one verse, with exactly the same letters: `shared/lib/recite/align.ts:230`
- Long passages: earlier verses are settled and set aside: `shared/lib/recite/session.ts:84-112`
- `tentative` means "don't call this a mistake yet": `shared/lib/recite/align.ts:24`

Known limits: four words heard as one, or a repeated phrase whose words ran together, can still show a mistake.

## Connected to

- **joins:** [quran data](../content/quran-data.md) for the passage; [phone model](phone-model.md) and [speech server](speech-server.md) for the heard text
- **looks-like-but-is-not:** `normalizeName`, which cleans up surah names for search: `shared/lib/quran/navigate.ts:12`

## If you change this

- **Hits:**
  - Any cost or threshold: both lenient and strict results. Run all of `shared/lib/recite/`
  - `heardEnd`: decides when a verse is settled: `shared/lib/recite/session.ts:96`
  - `WordResult` or `ExtraWord`: `app/composables/useRecite.ts:67` and the page's word colours, `app/pages/recite/[surah].vue:136`
- **Does not hit:** either speech model. Matching starts from their finished text

## Surfaces

| Surface | Role |
|---|---|
| recite page | reads the result |

## See

- Source: [align.ts](../../../shared/lib/recite/align.ts), [normalize.ts](../../../shared/lib/recite/normalize.ts), [session.ts](../../../shared/lib/recite/session.ts)
