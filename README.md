# Hifz Quraan

Hifz Quraan is a Quran reader for reading, listening and memorising (hifz).
The first version aims to match the core reading features of Quran.com, without
accounts or login. Memorisation features will be added on top.

## Repository layout

- `.claude/skills/agent-workflow-setup/` — the agent workflow setup skill
  (verifier, worker, judge and memory agents, `/ship-feature`), with a final
  human code review and no automatic merging.

## License

The code in this repository is under the MIT License (see `LICENSE`). Quran
text, translations, tafsir and recitations are not part of this repository;
the app loads them from the Quran Foundation API under its own terms.

## Rules

Nothing in this repository is merged automatically. Every change ends in a
code review by the owner, and merging is the owner's decision.
