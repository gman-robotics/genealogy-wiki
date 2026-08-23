# W1/W2 Fixtures — Valid vs. Invalid, Against Cited Standards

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
rule**, not the file grammar. A generic GEDCOM parser will not reject it —
catching this case requires the dedicated jurisdiction-order check the
wave-W2 linter added; see [`scripts/README.md`](../../../scripts/README.md#jurisdiction-order-heuristic--how-it-works-and-what-it-cant-catch)
for exactly how (and how it can't rely on a real-world gazetteer, since
these place names are intentionally fictional).

## GEDCOM family structure — `FAMILY_RECORD`

- **Valid**: [`valid.ged`](valid.ged) — one `HUSB` and one `WIFE` in `@F1@`
- **Invalid**: [`invalid-family.ged`](invalid-family.ged) — two `HUSB` lines directly in one `FAM` record
- **Valid, and NOT the same rule**: [`valid-fam-event-roles.ged`](valid-fam-event-roles.ged) — one direct `HUSB`/`WIFE` in `@F1@`, plus a nested `1 MARR` / `2 HUSB` / `3 AGE 32y` — the FamilySearch v7.0.18 spec's own worked example for the `HUSB` structure

Per `FAMILY_RECORD`
(<https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#FAMILY_RECORD>),
`HUSB` and `WIFE` each have cardinality `{0:1}` **as direct children of a
`FAM` record**. `invalid-family.ged` has two direct `HUSB` structures,
exceeding that cardinality. (A real family with more than two partners
should use additional `FAM` records or `ASSO`, per the same section — not
extra `HUSB`/`WIFE` lines.)

`HUSB`/`WIFE` also appear, nested one level deeper, as an unrelated
FAMILY_EVENT age-at-event role slot (e.g. under `MARR`) — this is
spec-legal and not subject to the `{0:1}` cardinality above.
`valid-fam-event-roles.ged` reproduces the spec's own `HUSB` structure
example verbatim to prove the linter does not false-fail it.

## BCG GPS element 2 — complete, accurate citation

- **Valid**: [`valid-citation.md`](valid-citation.md) — names the record set, exact locator, subject, date, and repository
- **Invalid**: [`invalid-citation.md`](invalid-citation.md) — "found online, says he died in the 1860s somewhere" with no locator or repository, and an unjustified `confidence: high`

See [`../gps.md`](../gps.md) for the citation and the mapping of this
element to `sources/*.md` in `agent/schema.md`.

## GEDCOM name — `NAME` restricted to `INDI` context

- **Valid, and NOT the same rule**: [`valid-repo-name.ged`](valid-repo-name.ged) — a `REPO` record's `NAME` payload containing a literal `/` (`Fiction County Archives / Reading Room`)

`PersonalName`'s 0-or-2-slashes grammar (`PERSONAL_NAME_STRUCTURE`) only
governs `g7:INDI-NAME` — `NAME` directly under an `INDI` record. The plain
`g7:NAME` structure is reused, with no slash grammar at all, on other
records such as `REPO`/`SUBM`. `valid-repo-name.ged` proves the linter does
not misapply the `PersonalName` slash rule outside `INDI`.

## GEDCOM tag — invented / non-7.0.18 tags

- **Valid**: [`valid-extension-tag.ged`](valid-extension-tag.ged) — a
  documented `_SKYPEID` extension tag, declared via `SCHMA`/`TAG`
- **Invalid**: [`invalid-tag.ged`](invalid-tag.ged) — `1 FAKETAG ...`, a tag
  that is neither a standard GEDCOM 7.0.18 tag nor a valid extension tag

Per the `Tag` grammar
(<https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#lines>):

```abnf
Tag     = stdTag / extTag
stdTag  = ucletter *tagchar
extTag  = underscore 1*tagchar
```

a tag is either one of the standard tags enumerated in the spec's structure
registry, or begins with `_` (an extension tag). `FAKETAG` in
`invalid-tag.ged` matches neither: it is not in the standard tag list
(`scripts/gedcom-v7-tags.json`, extracted from the "standard tag" field of
every structure definition in the published spec) and does not start with
`_`. `_SKYPEID` in `valid-extension-tag.ged` is a legitimate,
spec-sanctioned extension tag and must **not** be flagged as invented.

## Regenerating / extending

The six `valid.ged` / `invalid-name.ged` / `invalid-place-order.ged` /
`invalid-family.ged` / `valid-citation.md` / `invalid-citation.md` fixtures
above are the original, read-only reference fixtures from wave **W1**.
Wave **W2** ([issue #8](https://github.com/gman-robotics/genealogy-wiki/issues/8))
added the actual parser/linter these fixtures are test cases for —
[`scripts/lint-gedcom.js`](../../../scripts/lint-gedcom.js) — plus four more
`.ged` fixtures to close gaps found in review:
`invalid-tag.ged` / `valid-extension-tag.ged` (the "invented tag" rule,
which had no W1 fixture), `valid-fam-event-roles.ged` (proves spec-legal
nested `FAMILY_EVENT`-level `HUSB`/`WIFE` age roles don't false-fail
`fam-cardinality`), and `valid-repo-name.ged` (proves a `REPO` record's
`NAME` isn't wrongly held to the `INDI`-only `PersonalName` slash grammar).

Every fixture in this directory is proven against
[`scripts/lint-gedcom.js`](../../../scripts/lint-gedcom.js) by
[`scripts/lint-fixtures.test.js`](../../../scripts/lint-fixtures.test.js)
(run via `npm test`), which also asserts the on-disk `.ged` set here exactly
matches what it tests — so adding a new `.ged` fixture without also adding
it to `lint-fixtures.test.js`'s `EXPECTATIONS` map fails the test suite
loudly instead of silently going unchecked. See
[`scripts/README.md`](../../../scripts/README.md) for what the linter does
and does not check.

Wave **W3** ([issue #4](https://github.com/gman-robotics/genealogy-wiki/issues/4))
added the GEDCOM **export** tool these fixtures' `valid.ged` couple
(`I9001`/`I9002`) is reused to prove: see
[`../../../tree/fixtures/README.md`](../../../tree/fixtures/README.md) for a
matching Markdown tree and its exported, lint-clean `.ged` output.
