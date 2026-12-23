---
type: object
description: Turning HTML from the API into safe elements
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: shared/lib/html/sanitize.ts
---

# API HTML

Translations, tafsir, tajweed text and search results arrive as HTML. `RichText` shows them through an allow-list parser.

## Why this shape

The text comes from another service, so it is never put on the page as raw HTML. The parser builds a tree of allowed tags, and `RichText` turns that tree into Vue elements.

## Shape

- Allowed tags: `shared/lib/html/sanitize.ts:14`. Dropped with their contents: `shared/lib/html/sanitize.ts:25`
- API class names get a prefix, `tj-` for tajweed and `x-` otherwise, so they can't pick up app styles: `shared/lib/html/sanitize.ts:141`
- Footnote markers become buttons when asked: `app/components/RichText.ts:10-15`

## Connected to

- **owned-by:** [quran data](quran-data.md) supplies the HTML
- **looks-like-but-is-not:** `verseArabicText`, which is plain text: `app/utils/verseText.ts:9`

## If you change this

- **Hits:**
  - A changed `tj-` or `x-` prefix loses the matching styles, such as tajweed colours, in `app/assets/css/main.css`
  - Every `RichText` use: verse card, reading view, Arabic words, surah info, tafsir, search
  - Copying a verse, which uses `htmlToText`: `shared/lib/html/sanitize.ts:156`
- **Does not hit:** recite mode, which uses plain word text

## Surfaces

| Surface | Role |
|---|---|
| reader, surah info, tafsir, search | read |

## See

- Source: [sanitize.ts](../../../shared/lib/html/sanitize.ts), [RichText.ts](../../../app/components/RichText.ts)
