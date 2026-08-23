# GEDCOM 7.0.18 — Agent-Readable Notes

## Citation

> The FamilySearch GEDCOM Specification, version **7.0.18**, published
> **17 February 2026**.
> Primary spec: <https://gedcom.io/specifications/FamilySearchGEDCOMv7.html>
> Release notes: <https://github.com/FamilySearch/GEDCOM/releases/tag/v7.0.18>
> Changelog index: <https://gedcom.io/changelog/>
> Specification index (all versions): <https://gedcom.io/specs/>

Version 7.0.18 is a patch release; it fixes a grammar typo in the `Longitude`
data type introduced in 7.0.17. It does not change any of the structures
referenced below, which are unchanged since GEDCOM 7.0's release. Always
prefer the version pinned above (or a later 7.x patch) over any 5.x
specification when this template's tooling reads or writes GEDCOM.

**Not in scope:** GEDCOM X is a separate specification (the backend data
model behind FamilySearch's Family Tree, linked from the same `gedcom.io`
index page). It is not referenced or implemented here. This is outside
this wave's locked scope: [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)'s
confirmed wave order pins W1 to "GEDCOM 7.0.18 + BCG GPS" only, and its
hard-no list is explicit that no GEDCOM tags or fake standards are to be
invented. (Issue #6's separate "Fog" section lists unrelated, still-open
W4/UI questions — family-repo naming, whether the UI is static HTML vs. a
small server, and how the UI talks to the agent — and does not mention
GEDCOM X at all; an earlier draft of this note miscited "Fog" as the
reason. GEDCOM X remains deferred; nothing here implements it.)

## Structures this template relies on

The tags and cardinalities below are quoted/paraphrased directly from the
spec sections named. Nothing here is an invented tag.

### 1. Personal names — `PERSONAL_NAME_STRUCTURE`

Spec section: [`PERSONAL_NAME_STRUCTURE`](https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#PERSONAL_NAME_STRUCTURE)

- The `NAME` line's payload is a `PersonalName`. Its grammar (from the
  spec's ABNF) is:

  ```abnf
  PersonalName = nameStr
               / [nameStr] "/" [nameStr] "/" [nameStr]
  ```

  In plain terms: a name payload either has **zero** slashes, or **exactly
  two** slashes surrounding the surname-equivalent part (e.g. `John /Doe/`).
  An odd number of slashes (e.g. a single trailing `/`) does not match either
  branch of the grammar and is **invalid**.
- Optional `PERSONAL_NAME_PIECES` substructures (`GIVN`, `SURN`, `SPFX`,
  `NPFX`, `NSFX`, `NICK`) may refine the payload, but the spec states the
  slash-delimited payload is the primary representation and pieces are
  "optional auxiliary information."
- `NAME` may repeat (`{0:M}` on `INDI`); the first occurrence is the
  preferred display name if an application must pick one.

This template's `individuals/*.md` frontmatter stores `name` / `fullname` as
plain strings (see `agent/schema.md`) rather than raw GEDCOM `NAME` payloads.
Wave W3's exporter (`scripts/export-gedcom.js`) renders those strings into a
valid `PersonalName` payload — wrapping the surname portion in a single
matched pair of slashes, using `name`'s last word as the surname unless an
explicit `surname:` frontmatter field overrides that split (see
`agent/schema.md`).

### 2. Places — `PLACE_STRUCTURE`

Spec section: [`PLACE_STRUCTURE`](https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#PLACE_STRUCTURE)

- `PLAC` takes a `List:Text` payload: "a comma-separated list of region
  names, ordered from smallest to largest" jurisdiction.
- An optional `FORM` substructure documents what each comma-separated
  position means (e.g. `City, County, State, Country`), and "shall be
  ordered from lowest to highest jurisdiction" in the same order as `PLAC`.
- Reversing that order (largest-to-smallest) contradicts the spec's
  ordering requirement even though nothing prevents a parser from accepting
  the string syntactically.

This template's `birth_place` / `death_place` / `place` fields already use
free-text "smallest, ..., largest" strings (e.g. `"Boston, Suffolk,
Massachusetts, USA"` in `agent/schema.md`'s example) — consistent with
`PLAC`'s ordering rule. Keep new place strings in that order.

### 3. Families — `FAMILY_RECORD`

Spec section: [`FAMILY_RECORD`](https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#FAMILY_RECORD)

- A `FAM` record has at most **one** direct `HUSB` (`{0:1}`) and at most
  **one** direct `WIFE` (`{0:1}`), plus any number of `CHIL` (`{0:M}`).
- The spec is explicit that `HUSB` / `WIFE` are role labels, not a
  declaration of sex or gender: "Sex, gender, titles, and roles of partners
  should not be inferred based on the partner that the `HUSB` or `WIFE`
  structure points to." Families with more than two partners use multiple
  `FAM` records or `ASSO`, not extra `HUSB`/`WIFE` lines.
- **Not the same structure:** `HUSB`/`WIFE` also appear, nested one level
  deeper, inside a `FAMILY_EVENT` (e.g. `MARR`) as an age-at-event role
  slot — the spec's own example is `1 HUSB @I1@` / `1 WIFE @I2@` / `1 MARR`
  / `2 HUSB` / `3 AGE 32y`. That nested pair is unrelated to the `{0:1}`
  cardinality above and may legally appear once per event.

This template's bidirectional `parents` / `spouses` / `children` ID-list
convention (`agent/conventions.md`, "Relationships") is the Markdown
equivalent of `FAM`'s `HUSB`/`WIFE`/`CHIL` links plus `INDI`'s `FAMS`/`FAMC`
back-pointers.

### 4. Source citations — `SOURCE_RECORD`

Spec section: [`SOURCE_RECORD`](https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#SOURCE_RECORD)

- A `SOUR` record describes an entire source (title, repository, etc.); the
  specific page/entry relevant to a fact is recorded separately as a
  `SOURCE_CITATION` pointing back to it.

This mirrors this template's split between a `sources/Sxxxx-*.md` file (the
source record) and the `sources:` ID list plus prose citation inside each
`individuals/*.md` body (the citation) — see `agent/schema.md`.

## Fixtures

See [`fixtures/`](fixtures/) for tiny, synthetic valid/invalid GEDCOM
snippets built directly from the rules above.
