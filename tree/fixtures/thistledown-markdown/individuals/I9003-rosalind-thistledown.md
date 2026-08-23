---
id: I9003
name: "Rosalind Thistledown"
fullname: "Rosalind Thistledown"
gender: F
birth: 1825-07-19
birth_place: "Rivertown, Fiction County, Elsewhere"
death: 1899-02-02
death_place: "Farview, Fiction County, Elsewhere"
parents: [I9001, I9002]
spouses: []
children: []
confidence: low
research_status: needs-sources
sources: [S9001]
tags: [fixture, w3-export-proof]
living: false
updated: 2026-08-23
---

# Rosalind Thistledown (I9003)

## Summary

Synthetic fixture individual, **not a real person**. Added to the wave W3
Thistledown Markdown tree specifically to prove `scripts/export-gedcom.js`
emits `FAMC`/`CHIL` structures for a parent-child link, and that the
regenerated `tree/fixtures/thistledown.ged` committed alongside this file
still lints clean via `scripts/lint-gedcom.js` (`npm run lint:gedcom`) — the
original W3 proof only covered the `HUSB`/`WIFE`/`FAMS` couple structure
(flagged in [PR #10](https://github.com/gman-robotics/genealogy-wiki/pull/10)
review). See
[`../../../agent/standards/fixtures/README.md`](../../../agent/standards/fixtures/README.md)
— `I9xxx`/`S9xxx` is the reserved fixture ID range and must never be reused
for real data.

## Life Events

- Birth: 19 Jul 1825, Rivertown, Fiction County, Elsewhere
- Death: 2 Feb 1899, Farview, Fiction County, Elsewhere

## Family

- Parents: [[I9001]] Cornelius Thistledown, [[I9002]] Wilhelmina Thistledown
- Spouse(s): none recorded
- Children: none recorded

## Sources & Evidence

- [[S9001]] — synthetic fixture register entry (not a real record)

## Research Notes

- This file exists solely to prove wave W3's GEDCOM export
  (`node scripts/export-gedcom.js`) against the wave W1/W2 Thistledown
  fixtures — specifically the `parents:`/`children:` → `FAMC`/`CHIL` path.
  Do not treat it as real genealogical data and do not add real people
  using the `I9xxx`/`S9xxx` reserved ID range.
