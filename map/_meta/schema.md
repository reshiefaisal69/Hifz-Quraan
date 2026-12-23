# Rules for cards

There are two node types. Don't add a third without a question that needs it.

| Type | Folder | Is | Template |
|---|---|---|---|
| object | `objects/<cluster>/` | a part of the system | [object.md](../_templates/object.md) |
| process | `processes/` | a movement that really runs | [process.md](../_templates/process.md) |

Clusters: `content`, `audio`, `recite`, `platform`. File names are kebab-case.

## Frontmatter

| Field | Value |
|---|---|
| `description` | one line, shown in `_index.md` |
| `universe` | `live`, `leftover` or `ghost` ([meanings](../CONTEXT.md)) |
| `status` | `stub`, `verified` or `stale` |
| `verified` | date and commit the citations were checked against; required for `verified` |
| `entity` | the owning file (objects only) |
| `consumes`, `produces` | links to object cards (processes only) |

To see whether a card may be out of date, run `git diff <commit> -- <file>` for the files it cites.

## Adding or changing a card

1. Copy the template. Cite `path:line` from the repository root.
2. List first-level effects only. "Does not hit" names the likely wrong guess.
3. Point at the code instead of describing it line by line.
4. Add or fix the row in [effects](../effects/CONTEXT.md).
5. From the repository root, run:

```bash
python -I map/_tools/index.py map/objects/content map/objects/audio map/objects/recite map/objects/platform map/processes
python -I map/_tools/links.py .
```

`_index.md` files are generated: never edit them by hand. CI does not run these commands.
