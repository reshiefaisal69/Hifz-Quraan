# Hifz Quraan: start here

A Quran reader and memorising app (Nuxt 4, Vue 3), with an optional Python speech server. This page only points to things.

## Where things live

| Folder | What it holds |
|---|---|
| `app/` | pages, components, composables, and code that needs a browser |
| `shared/lib/` | logic with no browser code and most of the unit tests, used by `app/` and `server/` |
| `server/` | API routes, and the code that calls the Quran API and speech server |
| `public/` | service worker, icons, offline page |
| `speech-server/` | the optional Python server ([its README](speech-server/README.md)) |
| `tests/` | component, service worker and integration tests; other tests sit next to their code |
| [map/](map/AGENTS.md) | what each part is, and what else a change affects |

## Where to go

| If you are | Open |
|---|---|
| about to change code | [what a change hits](map/effects/CONTEXT.md), then only the cards it names |
| trying to understand a part | [the map](map/AGENTS.md) |
| running, testing or configuring the app | [README: Running it](README.md#running-it) |
| working on the speech server | [speech-server/README.md](speech-server/README.md) |
| releasing | [the release process](map/processes/release.md) |
| setting up agents for this repo | [agent-workflow-setup](.claude/skills/agent-workflow-setup/SKILL.md) |

## Rules

- Branches: [README: Branches and deploys](README.md#branches-and-deploys). Merging: [README: Rules](README.md#rules).
- If your change makes a card wrong, fix the card in the same pull request.
