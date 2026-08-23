# GEDCOM Linter (wave W2) + Export (wave W3)

Implements [issue #8](https://github.com/gman-robotics/genealogy-wiki/issues/8)
("W2: Validate GEDCOM 7 fixtures — linter, not GPS judgment"), under the
confirmed wave order in [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)
(W1 → **W2** → W3 → W4 → W5). It is a plain Node.js tool with **zero runtime
dependencies**, kept as small and auditable as the rest of this template.

## What it checks

Every check is grounded in a structure cited in
[`agent/standards/gedcom.md`](../agent/standards/gedcom.md), which in turn
cites the published spec directly — nothing here is an invented tag or rule:

| Rule | What fails | Spec grounding |
|---|---|---|
| `invented-tag` | Any line tag that is neither a standard GEDCOM 7.0.18 tag (`scripts/gedcom-v7-tags.json`) nor a valid `_`-prefixed extension tag | `Tag = stdTag / extTag` (`#lines`) |
| `name-slash-grammar` | A `NAME` payload **directly under an `INDI` record** with an odd slash count (e.g. exactly 1). `NAME` under any other record (`REPO`, `SUBM`, ...) is a plain string and is never checked by this rule | `PersonalName` grammar (`#PERSONAL_NAME_STRUCTURE`, which only governs `g7:INDI-NAME`): 0 or exactly 2 slashes |
| `plac-jurisdiction-order` | A `PLAC` payload whose jurisdiction order contradicts the majority order established across the files linted together plus a standing baseline (see below) | `PLACE_STRUCTURE`'s "ordered from lowest to highest jurisdiction" |
| `fam-cardinality` | A `FAM` record with more than one **direct** `HUSB` child or more than one direct `WIFE` child. Nested `FAMILY_EVENT`-level `HUSB`/`WIFE` age-at-event slots (e.g. `1 MARR` / `2 HUSB` / `3 AGE 32y`, the spec's own example) are a different structure and are never counted | `FAMILY_RECORD`: `HUSB`/`WIFE` cardinality `{0:1}` on the `FAM` record itself |

Explicitly **out of scope** (per issue #8's "Not this ticket" list): BCG GPS
"reasonably exhaustive research" or any other GPS element. That is a
research-judgment call a parser cannot make — see
[`agent/standards/gps.md`](../agent/standards/gps.md). The `*-citation.md`
fixtures are not GEDCOM and this tool never reads them.

## Jurisdiction-order heuristic — how it works and what it can't catch

A GEDCOM grammar parser accepts `2 PLAC Elsewhere, Fiction County, Rivertown`
just as happily as the correctly-ordered version — the ordering requirement
is semantic, not syntactic (this is exactly why
[`invalid-place-order.ged`](../agent/standards/fixtures/invalid-place-order.ged)
is documented as "parse-valid, semantic fail"). Detecting that reliably
would normally mean checking every jurisdiction name against a real-world
gazetteer, but this template's fixtures are deliberately **fictional**
places (`Rivertown`, `Fiction County`, `Elsewhere`, `Farview`) specifically
so no real geographic or personal data ever appears here — so a gazetteer
would not help, and would be the wrong tool anyway once real (but still
non-famous) place names show up in a real family tree.

Instead, `lint-gedcom.js` looks at every `PLAC` line across **all files
linted together in the same run, plus a standing baseline**, and tallies,
for every adjacent pair of jurisdiction components, which order (`A` inside
`B`, or `B` inside `A`) is seen more often. A given line is only flagged
when its order is a *strict minority* against that combined consensus. This
is enough to correctly separate `valid.ged` (two internally-consistent
`PLAC` lines sharing `Fiction County, Elsewhere` as their outer
jurisdictions) from `invalid-place-order.ged` (the same three names,
reversed) when both are linted in one run — see
`scripts/lint-fixtures.test.js`.

**The standing baseline:** every run — including linting a single file on
its own via `npm run lint:gedcom` or `node scripts/lint-gedcom.js
some/file.ged` — unconditionally folds in the jurisdiction pairs from this
repo's own canonical `agent/standards/fixtures/valid.ged` (which
`lint-fixtures.test.js` already proves is error-free) *before* voting. This
means an isolated file no longer needs `valid.ged` passed alongside it in
the same command to be checked: `node scripts/lint-gedcom.js
agent/standards/fixtures/invalid-place-order.ged` on its own now fails
`plac-jurisdiction-order`, and so would any later real `.ged` anywhere in
the repo that reuses (or contradicts) one of the baseline's jurisdiction
pairs — see `scripts/lint-fixtures.test.js`'s
`assertIsolatedInvertedPlaceStillFails` for the exact proof, run through
`lintPaths`, the same function the CLI uses.

**Remaining limitation:** a jurisdiction pair that appears in neither the
baseline nor anywhere else in the current run still cannot be checked (there
is nothing to contradict, and there is still no real-world gazetteer). This
is a deliberate scope limit, not a bug — treat this rule as "catches
jurisdiction ordering that contradicts this project's own established,
spec-conformant examples or the rest of the corpus," not "verifies
real-world geography."

Note also that `findGedcomFiles`'s skip is a resolved-*path* skip against
exactly `agent/standards/fixtures/`, not a basename skip against any
directory named `fixtures` — so a later, real `tree/fixtures/*.ged` is
still linted by `npm run lint:gedcom`, not silently excluded.

## Usage

```bash
# Prove the linter against every W1/W2 fixture (valid pass, invalid fail
# for the documented reason, and the on-disk fixture set matches what's
# tested) — this is what CI runs:
npm test

# Strictly lint real .ged files in the repo (skips agent/standards/fixtures/
# itself, which is reference material with intentionally-invalid entries;
# does NOT skip any other directory that happens to be named "fixtures"):
npm run lint:gedcom

# Lint specific paths/files directly (fixtures included, since you asked
# for them by path):
node scripts/lint-gedcom.js agent/standards/fixtures/valid.ged
```

`lint-gedcom.js` exits `0` when every linted file has zero errors, and `1`
otherwise, so both scripts are CI-friendly as-is (see
`.github/workflows/gedcom-lint.yml`).

## Files

- [`gedcom-v7-tags.json`](gedcom-v7-tags.json) — the standard GEDCOM 7.0.18
  tag list, extracted from the "standard tag" field of every structure
  definition in FamilySearch's published registry (see the file's own
  `citation` / `source` fields). Do not hand-edit or add invented tags here;
  regenerate with [`gen-gedcom-tags.js`](gen-gedcom-tags.js) instead.
- [`gen-gedcom-tags.js`](gen-gedcom-tags.js) — regenerates
  `gedcom-v7-tags.json` from FamilySearch's published registry
  (`node scripts/gen-gedcom-tags.js [versionTag]`, e.g. `v7.0.18`). Requires
  network access; not run by `npm test` / CI / `lint:gedcom` — always diff
  and review its output before committing.
- [`lint-gedcom.js`](lint-gedcom.js) — the linter library + CLI.
- [`lint-fixtures.test.js`](lint-fixtures.test.js) — asserts every fixture in
  `agent/standards/fixtures/` behaves exactly as documented, that the
  on-disk `.ged` fixture set exactly matches what's tested (so a newly added
  fixture can't silently sit outside `npm test`'s coverage), and that
  `invalid-place-order.ged` still fails when linted in isolation via the
  same `lintPaths` function the CLI uses.

## Not in this wave

Per the locked wave order: no family repo (W5). This linter only reads
`.ged` files that already exist; it does not generate or modify any (see
below for the wave-W3 and wave-W4 tools that do).

## Export (wave W3)

[`export-gedcom.js`](export-gedcom.js) implements
[issue #4](https://github.com/gman-robotics/genealogy-wiki/issues/4) ("W3:
GEDCOM export") — the next step in issue #6's confirmed wave order (W1 → W2 →
**W3** → W4 → W5). It renders this repository's `individuals/*.md` +
`sources/*.md` Markdown tree (`agent/schema.md`) into GEDCOM 7.0.18 text that
`lint-gedcom.js` above accepts: every tag it emits is a standard GEDCOM
7.0.18 tag, nothing invented.

```bash
# Export the real tree to tree/tree.ged (also runnable as `npm run export:gedcom`):
node scripts/export-gedcom.js --out tree/tree.ged

# Export a different Markdown tree (e.g. a fixture):
node scripts/export-gedcom.js \
  --individuals-dir some/individuals --sources-dir some/sources --out some/out.ged

# Print to stdout instead of writing a file:
node scripts/export-gedcom.js
```

See [`../tree/export-notes.md`](../tree/export-notes.md) for exactly what
gets exported (names, dates/places, families, source citations,
confidence/research_status notes) and the living-person privacy guarantee,
and [`../tree/fixtures/README.md`](../tree/fixtures/README.md) for the proof
against the wave W1/W2 Thistledown fixtures. `export-gedcom.test.js` (run via
`npm test`) proves:

- the Thistledown fixture tree (now including a child, `I9003`, proving
  `FAMC`/`CHIL` on disk — not just in-memory) and this repo's real tree both
  export byte-identical to their committed `.ged` files and lint with zero
  errors;
- an empty Markdown tree (or a missing directory) exports a minimal
  `HEAD`/`TRLR` file with no invented individuals/families/sources;
- a `living: true` individual (or any case-insensitive `true`/`yes`/`y`/`1`
  spelling) never has its dates/places exported;
- more than two `parents:`/`children:` resolving to one individual fails
  loudly instead of silently dropping a relationship;
- a parent's `children: []` link is honored (unioned with the matching
  child's `parents: []`, not silently discarded) even when only one side
  declares it — with a warning when the two disagree;
- a source's `people: []` list produces a `SOUR` citation on that individual
  even if their own `sources: []` omits it;
- a dangling `spouses:`/`sources:`/`parents:`/`children:`/`people:`
  reference is skipped with a warning rather than crashing the export;
- a YAML block list (`key:` + indented `- item` lines) parses the same as an
  inline `[a, b]` list;
- a free-text birth/death date renders via the `DATE_VALUE` `PHRASE`
  fallback;
- two partners who declare the same `gender` still get exactly one `HUSB`
  and one `WIFE` (role labels, not a sex declaration), with a warning.

Still not in this wave: no family repo (W5), no BCG GPS judgment (the
exporter transcribes whatever `confidence`/`research_status` already
exists — it never assesses or upgrades it).

## Tree diagrams (wave W4)

[`generate-mermaid-tree.js`](generate-mermaid-tree.js) implements
[issue #5](https://github.com/gman-robotics/genealogy-wiki/issues/5) ("W4:
tree visualization UI") — the next step in issue #6's confirmed wave order
(W1 → W2 → W3 → **W4** → W5), under that issue's W4 lock: **static HTML +
Mermaid, in-repo**, no local server, no API keys, no in-page chat/model
("message the project agent" is a later, separate channel — see the
top-level `README.md`'s "Tree Viewer (W4)" section).

It renders `individuals/*.md` (the same Markdown tree wave W3 exports) as a
Mermaid `flowchart`, reusing [`export-gedcom.js`](export-gedcom.js)'s
`loadIndividuals` Markdown loader, following the node/edge/style
conventions already documented in
[`../agent/generate-mermaid-tree.md`](../agent/generate-mermaid-tree.md)
(name + birth–death year labels, "Living" instead of dates for
`living: true` people, dashed spouse edges, male/female/living `classDef`
styling). Three output formats — raw Mermaid source (`.mmd`), a
GitHub-renderable Markdown wrapper (`.md`), both fully offline-safe, and a
static HTML viewer (`.html`) that loads the Mermaid *rendering library*
from a CDN purely to draw the SVG — that one CDN fetch means `.html` is
*not* offline-safe (see `tree/diagrams/README.md`).

```bash
# Regenerate every committed diagram under tree/diagrams/ (also runnable as
# `npm run tree:diagrams`) — see tree/diagrams/README.md:
node scripts/generate-tree-diagrams.js

# Render one tree/format directly:
node scripts/generate-mermaid-tree.js --individuals-dir individuals --format html --out out.html
```

`generate-mermaid-tree.test.js` (run via `npm test`) proves the real
`individuals/` tree and the wave W1/W2/W3 Thistledown fixture tree both
render byte-identical to their committed `tree/diagrams/*` files; that an
empty (or missing) `individuals/` dir renders a minimal, node-free
flowchart (no invented people); that a `living: true` individual's label
never shows a birth/death year; that dangling or self-referential
`parents:`/`children:`/`spouses:` links are skipped with a warning rather
than crashing or drawing a self-loop; and that the generated HTML never
embeds an actual chat widget, model call, or API key.

Not in this wave: no chat box, no in-page model, no local server with
keys, no family repo (W5).
