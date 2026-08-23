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

## Next Recommended Actions

1. Await confirmation before starting W4 (local web UI, issue #5) per issue #6's locked wave order.
2. Begin real research once a first family/starting source is available (see issue #6's W5 note).
3. Re-run `npm run export:gedcom` after any change to `individuals/`/`sources/` and commit the refreshed `tree/tree.ged`.
