---
type: index
updated: 2026-08-23
---

# Progress Dashboard

High-level view of the state of the wiki. Updated by the Family History Agent after significant sessions.

## Summary Stats (maintain roughly)

- Individuals with files: 1 (placeholder `I0001` only; no real research yet)
- Individuals with ≥ 2 independent sources: 0
- Open high-priority questions: see `indexes/open-questions.md`
- Active brick walls: see `indexes/brick-walls.md`
- Sources recorded: 1 (placeholder `S0001` only)

## Current Focus

- Platform template tooling (waves W1–W3), not yet real family research.

## Recently Completed

- W1 (#7): agent-readable GEDCOM 7.0.18 + BCG GPS standards, with fixtures.
- W2 (#9): zero-dependency GEDCOM 7.0.18 fixture/structure linter (`npm run lint:gedcom`).
- W3 (#4): Markdown tree → GEDCOM 7.0.18 exporter (`scripts/export-gedcom.js`,
  `npm run export:gedcom`), proven against the wave W1/W2 Thistledown
  fixtures and against an empty tree (no invented individuals). See
  `tree/export-notes.md`.
- W3 revision, per [PR #10](https://github.com/gman-robotics/genealogy-wiki/pull/10)
  [review](https://github.com/gman-robotics/genealogy-wiki/pull/10#pullrequestreview-5003452207):
  `parents:`/`children:` are now unioned from both ends instead of `children:` being
  collected and discarded (with a warning on disagreement); the Thistledown
  fixture gained a child (`I9003`) so the committed, `lint:gedcom`-checked
  `.ged` actually proves `FAMC`/`CHIL` on disk; a source's `people: []` now
  also drives `SOUR` citations; `living: "yes"`-style spellings are honored;
  a non-`living` recent birth with no `death:` now warns (does not
  redact — privacy stays opt-in); YAML block lists parse; free-text dates'
  `PHRASE` fallback and same-gender `HUSB`/`WIFE` assignment are now tested.
- W4 (#5): static HTML + Mermaid tree diagrams, checked into
  `tree/diagrams/` (`scripts/generate-mermaid-tree.js`, `npm run
  tree:diagrams`), rendered from `individuals/` and the wave W1/W2/W3
  Thistledown fixtures. Opens as a plain file (`.html`, no local server, no
  API keys) or as GitHub-rendered Markdown (`.md`); no chat box or in-page
  model per issue #6's W4 lock — "message the project agent" stays a
  one-line pointer to a later, separate channel (see top-level `README.md`).
  Issue #6 (wave order) remains open per its own "Done when" — issue #5
  itself also stays open pending human/project-owner sign-off; W5 (private
  family repo) is still not started.
- W6 (#12): read-only Bun/TS web window (`server/`, `npm run w6:serve` /
  `npm run test:w6`) over `individuals/`+`sources/` and the Thistledown
  fixtures. No fact-table edits, no FamilySearch/Ancestry/Find a Grave
  links, no living-person leakage (frontmatter or free-text body), no
  in-page model/chat, binds to loopback by default.
- W7 (#14): three deterministic verb tools (`tools/`, `npm run
  test:w7`) — attach evidence (cite a new source, apply/propose a fact),
  correct a field (compare-and-swap; refuses if ambiguous), and resolve
  identity (no silent merge; requires an explicit pick). CLI/module only,
  Thistledown fixture book only; W6's read-only server is untouched.

## Next Recommended Actions

1. Await confirmation before starting W5 (private family repo) per issue #6's locked wave order — do not name or create it until a starting source exists.
2. Begin real research once a first family/starting source is available (see issue #6's W5 note).
3. Re-run `npm run export:gedcom` after any change to `individuals/`/`sources/` and commit the refreshed `tree/tree.ged`; re-run `npm run tree:diagrams` the same way and commit the refreshed `tree/diagrams/wiki-tree.*`.
