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
  `tree/export-notes.md`. Issue #6 (wave order) remains open per its own
  "Done when" — W4 (web UI) and W5 (private family repo) are still not
  started.
- W3 revision, per [PR #10](https://github.com/gman-robotics/genealogy-wiki/pull/10)
  [review](https://github.com/gman-robotics/genealogy-wiki/pull/10#pullrequestreview-5003452207)
  (still not merged; issue #6 still open; no W4/W5 started): `parents:`/
  `children:` are now unioned from both ends instead of `children:` being
  collected and discarded (with a warning on disagreement); the Thistledown
  fixture gained a child (`I9003`) so the committed, `lint:gedcom`-checked
  `.ged` actually proves `FAMC`/`CHIL` on disk; a source's `people: []` now
  also drives `SOUR` citations; `living: "yes"`-style spellings are honored;
  a non-`living` recent birth with no `death:` now warns (does not
  redact — privacy stays opt-in); YAML block lists parse; free-text dates'
  `PHRASE` fallback and same-gender `HUSB`/`WIFE` assignment are now tested.

## Next Recommended Actions

1. Await confirmation before starting W4 (local web UI, issue #5) per issue #6's locked wave order.
2. Begin real research once a first family/starting source is available (see issue #6's W5 note).
3. Re-run `npm run export:gedcom` after any change to `individuals/`/`sources/` and commit the refreshed `tree/tree.ged`.
