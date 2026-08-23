# Wave W3 export proof fixtures

This directory (`tree/fixtures/`) is **not** skipped by
[`scripts/lint-gedcom.js`](../../scripts/lint-gedcom.js)'s `npm run
lint:gedcom` scan — only the read-only wave W1/W2 reference fixtures under
`agent/standards/fixtures/` are (see that script's `CANONICAL_FIXTURES_DIR`
skip and `scripts/README.md`'s note that "a later, real `tree/fixtures/*.ged`
... is NOT skipped"). Every `.ged` file committed here is therefore strictly,
automatically linted on every push/PR, which is exactly how this directory
proves wave W3 (GEDCOM export, [issue #4](https://github.com/gman-robotics/genealogy-wiki/issues/4)):

- [`thistledown-markdown/`](thistledown-markdown/) — a tiny Markdown tree
  (`individuals/`, `sources/`) reusing the same synthetic Thistledown people
  (`I9001`/`I9002`) and reserved fixture ID range (`I9xxx`/`S9xxx`) as the
  wave W1/W2 fixtures in
  [`agent/standards/fixtures/`](../../agent/standards/fixtures/README.md) —
  see that README for why these IDs are reserved and never reused for real
  data. Also includes `I9003` (Rosalind Thistledown), a child of `I9001`/
  `I9002` via matching `parents:`/`children:` lists — added specifically so
  the committed `.ged` below proves `FAMC`/`CHIL`, not just `HUSB`/`WIFE`/
  `FAMS` (a gap flagged in
  [PR #10](https://github.com/gman-robotics/genealogy-wiki/pull/10) review:
  the original couple-only fixture never exercised the child-link export
  path on disk).
- [`thistledown.ged`](thistledown.ged) — the committed output of running
  `scripts/export-gedcom.js` against `thistledown-markdown/`. Regenerate with:

  ```bash
  node scripts/export-gedcom.js \
    --individuals-dir tree/fixtures/thistledown-markdown/individuals \
    --sources-dir tree/fixtures/thistledown-markdown/sources \
    --out tree/fixtures/thistledown.ged
  ```

  `scripts/export-gedcom.test.js` (run via `npm test`) regenerates this in
  memory and asserts it is byte-identical to the committed file (so it can't
  silently drift) and lints clean with zero errors via
  `scripts/lint-gedcom.js`'s own `lintCorpus`. `npm run lint:gedcom` then
  independently re-lints the committed file itself as a normal `.ged` file in
  the repo.

See [`../tree.ged`](../tree.ged) and [`../export-notes.md`](../export-notes.md)
for the real (non-fixture) export of this repository's actual
`individuals/`/`sources/` tree.
