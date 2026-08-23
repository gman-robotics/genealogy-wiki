---
type: index
updated: 2026-08-23
---

# Export Notes (wave W3)

`tree/tree.ged` is a **derived** GEDCOM 7.0.18 export of this repository's
`individuals/` + `sources/` Markdown tree, produced by
[`scripts/export-gedcom.js`](../scripts/export-gedcom.js) (wave W3,
[issue #4](https://github.com/gman-robotics/genealogy-wiki/issues/4)). The
Markdown files remain the source of truth (`agent/schema.md`,
`agent/conventions.md`) — regenerate this file after any change to
`individuals/` or `sources/` rather than hand-editing it:

```bash
npm run export:gedcom
# or, equivalently:
node scripts/export-gedcom.js --out tree/tree.ged
```

`scripts/export-gedcom.test.js` (run via `npm test`) asserts that
re-running the exporter still matches this committed file exactly, and that
it lints with zero errors. `npm run lint:gedcom` separately, strictly lints
this file too, since `tree/` is not part of the skipped
`agent/standards/fixtures/` reference-fixtures directory.

## What gets exported, and how

- **Individuals** (`individuals/*.md`) → `INDI` records: `NAME` (0-or-2-slash
  `PersonalName` grammar — see `agent/schema.md`'s `surname` field for
  overriding the naive "last word is the surname" split), `SEX`, `BIRT`/`DEAT`
  (`DATE`/`PLAC`), `FAMC`/`FAMS` pointers, `SOUR` citations, and a `NOTE`
  carrying `confidence`/`research_status` (per `agent/conventions.md`'s
  "Export Expectations" — GEDCOM 7 has no dedicated structure for either).
- **Sources** (`sources/*.md`) → `SOUR` records: `TITL` plus a `NOTE`
  summarizing type/quality/confidence/date/place/repository/url.
- **Families** — derived from the flat `spouses:`/`parents:`/`children:` ID
  lists (`agent/conventions.md` "Relationships") into `FAM` records with at
  most one `HUSB` and one `WIFE` (`agent/standards/gedcom.md` #3). More than
  two `parents:` on one individual is a hard error (fail loudly, not a lossy
  guess) — fix the Markdown instead.
- **Living people** (`living: true`) — `BIRT`/`DEAT` dates and places are
  never exported, regardless of what the frontmatter contains; a `NOTE`
  records that they were withheld. This repository currently has none.
- **Empty tree** — if `individuals/` (and/or `sources/`) has zero `*.md`
  files, the export is exactly `0 HEAD` / ... / `0 TRLR`: no invented people,
  ever. Proven directly by `scripts/export-gedcom.test.js`.

## Proof against the wave W1/W2 Thistledown fixtures

See [`fixtures/README.md`](fixtures/README.md) — `fixtures/thistledown-markdown/`
is a tiny Markdown tree reusing the same synthetic Cornelius/Wilhelmina
Thistledown couple as `agent/standards/fixtures/valid.ged`, and
`fixtures/thistledown.ged` is its committed, lint-clean export.

## Not in this wave

Per the locked wave order ([issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)):
no web UI (W4), no separate family repo (W5). This exporter only reads the
Markdown tree and writes `.ged` text; it has no UI and does not modify
`individuals/`/`sources/`.
