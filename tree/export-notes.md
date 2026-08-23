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
  (`DATE`/`PLAC`, including a `PHRASE` fallback for free-text dates like
  "circa 1850"), `FAMC`/`FAMS` pointers, `SOUR` citations, and a `NOTE`
  carrying `confidence`/`research_status` (per `agent/conventions.md`'s
  "Export Expectations" — GEDCOM 7 has no dedicated structure for either).
- **Sources** (`sources/*.md`) → `SOUR` records: `TITL` plus a `NOTE`
  summarizing type/quality/confidence/date/place/repository/url.
- **Families** — derived from the flat `spouses:`/`parents:`/`children:` ID
  lists (`agent/conventions.md` "Relationships") into `FAM` records with at
  most one `HUSB` and one `WIFE` (`agent/standards/gedcom.md` #3). Both ends
  of a parent-child link (a parent's `children:` and a child's `parents:`)
  are honored and unioned — an individual doesn't need to be re-declared on
  both sides for the link to export, but if the two disagree a warning is
  raised so the Markdown drift is visible rather than silently dropped. Two
  partners who declare the same `gender` (e.g. both `M`) still get exactly
  one `HUSB` and one `WIFE` (GEDCOM 7.0.18 `FAMILY_RECORD` has no other
  partner slot, and the spec is explicit these are role labels, not a
  sex/gender declaration) — also with a warning, since that's a
  worth-a-second-look assignment, not an invented sex. More than two
  `parents:`/`children:` resolving to one individual is a hard error (fail
  loudly, not a lossy guess) — fix the Markdown instead.
- **Source citations** — both an individual's `sources: []` and a source's
  `people: []` produce a `1 SOUR` citation on that individual; either side
  alone is enough (unioned, deduplicated), matching `agent/conventions.md`'s
  claim that both fields drive citations.
- **Living people** (`living: true`, or any case-insensitive spelling of
  `true`/`yes`/`y`/`1`) — `BIRT`/`DEAT` dates and places are never exported,
  regardless of what the rest of the frontmatter contains; a `NOTE` records
  that they were withheld. This repository currently has none. Privacy here
  is opt-in via `living:`, never inferred from birth year — but a
  non-`living` individual with no `death:` recorded and a birth year young
  enough to plausibly still be alive triggers a *warning* (not a
  redaction) nudging a human/agent to double-check whether `living: true`
  should apply.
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
no separate family repo (W5). This exporter only reads the Markdown tree
and writes `.ged` text; it has no UI and does not modify
`individuals/`/`sources/`. (Wave W4's static HTML + Mermaid tree diagrams
are a separate tool — see [`diagrams/README.md`](diagrams/README.md) — and
also only read the Markdown tree.)
