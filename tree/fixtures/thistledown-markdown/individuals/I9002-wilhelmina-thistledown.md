---
id: I9002
name: "Wilhelmina Thistledown"
fullname: "Wilhelmina Thistledown"
gender: F
birth: 
birth_place: ""
death: 
death_place: ""
parents: []
spouses: [I9001]
children: [I9003]
confidence: low
research_status: needs-sources
sources: [S9001]
tags: [fixture, w3-export-proof]
living: false
updated: 2026-08-23
---

# Wilhelmina Thistledown (I9002)

## Summary

Synthetic fixture individual, **not a real person**. Reused verbatim from the
wave W1/W2 `agent/standards/fixtures/valid.ged` fixture (`@I2@`), which
deliberately records no birth/death for her — this proves the exporter omits
a `BIRT`/`DEAT` structure entirely (rather than emitting an empty one) when
no date or place is known. See
[`../../../agent/standards/fixtures/README.md`](../../../agent/standards/fixtures/README.md)
— `I9001`/`I9002`/`S9001`/`S9002` are reserved for fixtures and must never be
reused for real data.

## Life Events

- Birth: unknown
- Marriage: to [[I9001]] (Cornelius Thistledown)
- Death: unknown

## Family

- Parents: unknown (fixture; not modeled)
- Spouse(s): [[I9001]] Cornelius Thistledown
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
  structures against a fixture `lint:gedcom` actually sees on disk (PR #10
  review).
