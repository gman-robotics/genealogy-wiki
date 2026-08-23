---
id: I9001
name: "Cornelius Thistledown"
fullname: "Cornelius Thistledown"
gender: M
birth: 1801-03-03
birth_place: "Rivertown, Fiction County, Elsewhere"
death: 1867-11-12
death_place: "Farview, Fiction County, Elsewhere"
parents: []
spouses: [I9002]
children: [I9003]
confidence: low
research_status: needs-sources
sources: [S9001]
tags: [fixture, w3-export-proof]
living: false
updated: 2026-08-23
---

# Cornelius Thistledown (I9001)

## Summary

Synthetic fixture individual, **not a real person**. Reused verbatim from the
wave W1/W2 `agent/standards/fixtures/valid.ged` fixture (`@I1@`) so this
Markdown tree round-trips through `scripts/export-gedcom.js` back into the
exact structures that fixture already proves against
`scripts/lint-gedcom.js`. See
[`../../../agent/standards/fixtures/README.md`](../../../agent/standards/fixtures/README.md)
— `I9001`/`I9002`/`S9001`/`S9002` are reserved for fixtures and must never be
reused for real data.

## Life Events

- Birth: 3 Mar 1801, Rivertown, Fiction County, Elsewhere
- Marriage: to [[I9002]] (Wilhelmina Thistledown)
- Death: 12 Nov 1867, Farview, Fiction County, Elsewhere

## Family

- Parents: unknown (fixture; not modeled)
- Spouse(s): [[I9002]] Wilhelmina Thistledown
- Children: [[I9003]] Rosalind Thistledown

## Sources & Evidence

- [[S9001]] — synthetic fixture register entry (not a real record)

## Research Notes

- This file exists solely to prove wave W3's GEDCOM export
  (`node scripts/export-gedcom.js`) against the wave W1/W2 Thistledown
  fixtures. Do not treat it as real genealogical data and do not add real
  people using the `I9xxx`/`S9xxx` reserved ID range.
- `children: [I9003]` (added alongside `I9003`'s matching `parents: [I9001,
  I9002]`) exists specifically to prove the exporter's `FAMC`/`CHIL`
  structures against a fixture `lint:gedcom` actually sees on disk — the
  original W3 Thistledown proof covered `HUSB`/`WIFE`/`FAMS` only (PR #10
  review).
