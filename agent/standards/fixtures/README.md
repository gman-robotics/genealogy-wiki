# W1 Fixtures — Valid vs. Invalid, Against Cited Standards

All people, places, and repositories in these fixtures are **synthetic**:
either fictional (surname "Thistledown", places "Rivertown" / "Fiction
County" / "Elsewhere" / "Farview") or, where dates are given, over 150 years
in the past. None of this represents a real family, a real living person,
or real PII. Do not reuse these IDs (`I9001`, `I9002`, `S9001`, `S9002`) for
real data — they are reserved for fixtures.

Each pair below demonstrates one rule from [`../gedcom.md`](../gedcom.md) or
[`../gps.md`](../gps.md), with a direct citation.

## GEDCOM name — `PERSONAL_NAME_STRUCTURE`

- **Valid**: [`valid.ged`](valid.ged) — `1 NAME Cornelius /Thistledown/`
- **Invalid**: [`invalid-name.ged`](invalid-name.ged) — `1 NAME Cornelius /Thistledown` (missing the closing slash)

Per the GEDCOM 7.0.18 `PersonalName` grammar
(<https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#PERSONAL_NAME_STRUCTURE>):

```abnf
PersonalName = nameStr
             / [nameStr] "/" [nameStr] "/" [nameStr]
```

a name payload must have **zero or exactly two** slashes. `invalid-name.ged`
has exactly one, matching neither alternative in the grammar.

## GEDCOM place — `PLACE_STRUCTURE`

- **Valid**: [`valid.ged`](valid.ged) — `2 PLAC Rivertown, Fiction County, Elsewhere` (smallest → largest jurisdiction)
- **Semantically invalid, parse-valid**: [`invalid-place-order.ged`](invalid-place-order.ged) — `2 PLAC Elsewhere, Fiction County, Rivertown` (order reversed)

Per `PLACE_STRUCTURE`
(<https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#PLACE_STRUCTURE>),
the `PLAC` payload "shall be ordered from lowest to highest jurisdiction."
`invalid-place-order.ged` reverses that order — but the line is still a
syntactically well-formed `List:Text` payload, so a grammar-only GEDCOM
parser will accept it without complaint. Unlike `invalid-name.ged` (fails
the `PersonalName` grammar itself) and `invalid-family.ged` (fails a
structural cardinality rule), this fixture fails a **semantic / ordering
rule**, not the file grammar. Any future wave-W2 validator needs a
dedicated jurisdiction-order check to catch this case — a generic GEDCOM
parser will not reject it.

## GEDCOM family structure — `FAMILY_RECORD`

- **Valid**: [`valid.ged`](valid.ged) — one `HUSB` and one `WIFE` in `@F1@`
- **Invalid**: [`invalid-family.ged`](invalid-family.ged) — two `HUSB` lines in one `FAM` record

Per `FAMILY_RECORD`
(<https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#FAMILY_RECORD>),
`HUSB` and `WIFE` each have cardinality `{0:1}` within a `FAM` record.
`invalid-family.ged` has two `HUSB` structures, exceeding that cardinality.
(A real family with more than two partners should use additional `FAM`
records or `ASSO`, per the same section — not extra `HUSB`/`WIFE` lines.)

## BCG GPS element 2 — complete, accurate citation

- **Valid**: [`valid-citation.md`](valid-citation.md) — names the record set, exact locator, subject, date, and repository
- **Invalid**: [`invalid-citation.md`](invalid-citation.md) — "found online, says he died in the 1860s somewhere" with no locator or repository, and an unjustified `confidence: high`

See [`../gps.md`](../gps.md) for the citation and the mapping of this
element to `sources/*.md` in `agent/schema.md`.

## Regenerating / extending

These are read-only reference fixtures for wave **W1**. Wave **W2**
("validate," per [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6))
is expected to write an actual parser/linter that consumes files like these
as test cases — this wave intentionally does not build that tool.
