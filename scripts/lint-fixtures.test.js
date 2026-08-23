#!/usr/bin/env node
'use strict';

/*
 * Proves scripts/lint-gedcom.js against the W1/W2 fixtures in
 * agent/standards/fixtures/: every "valid*" fixture must lint clean, and
 * every "invalid*" fixture must fail for the specific documented rule (not
 * just "fail for some reason"). This is what `npm test` runs, and what CI
 * (.github/workflows/gedcom-lint.yml) checks on every push/PR.
 *
 * This intentionally does NOT touch the *-citation.md fixtures — those
 * demonstrate a BCG GPS element (citation completeness), which is a
 * research-judgment call, not something this GEDCOM linter checks (see
 * issue #8's "Not this ticket" list and agent/standards/gps.md).
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const { lintCorpus, lintPaths, RULES } = require('./lint-gedcom');

const FIXTURES_DIR = path.join(__dirname, '..', 'agent', 'standards', 'fixtures');

// filePath -> null (must lint with zero errors) | expected rule name
// (must have at least one error with this rule, and must NOT have any
// other rule's error — an invalid fixture should fail for exactly its
// documented reason, not accidentally trip an unrelated check too).
const EXPECTATIONS = {
  'valid.ged': null,
  'valid-extension-tag.ged': null,
  'valid-fam-event-roles.ged': null,
  'valid-repo-name.ged': null,
  'invalid-name.ged': RULES.NAME_SLASH_GRAMMAR,
  'invalid-place-order.ged': RULES.PLAC_JURISDICTION_ORDER,
  'invalid-family.ged': RULES.FAM_CARDINALITY,
  'invalid-tag.ged': RULES.INVENTED_TAG,
};

// Every *.ged file on disk in the fixtures dir must be listed in
// EXPECTATIONS (and vice versa) — otherwise a newly-added fixture would
// silently sit outside `npm test`'s proof instead of failing loudly.
function assertFixtureSetMatchesExpectations() {
  const onDisk = fs
    .readdirSync(FIXTURES_DIR)
    .filter((name) => name.toLowerCase().endsWith('.ged'))
    .sort();
  const expected = Object.keys(EXPECTATIONS).sort();
  assert.deepStrictEqual(
    onDisk,
    expected,
    `agent/standards/fixtures/*.ged on disk (${JSON.stringify(onDisk)}) does not match ` +
      `scripts/lint-fixtures.test.js's EXPECTATIONS (${JSON.stringify(expected)}). ` +
      `Add every new/removed .ged fixture to EXPECTATIONS so npm test actually covers it.`
  );
}

function loadFixtureEntries() {
  return Object.keys(EXPECTATIONS).map((name) => ({
    filePath: path.join(FIXTURES_DIR, name),
    text: fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'),
  }));
}

// Proves the fix for the "isolated inverted PLAC passes" gap: unlike the
// bundled-corpus checks above (which lint every fixture together and could
// mask the isolation gap), this calls `lintPaths` — the exact function
// `scripts/lint-gedcom.js`'s CLI (and so `npm run lint:gedcom`) uses — on
// *only* invalid-place-order.ged, with no other file (and in particular no
// valid.ged) in the same invocation, and asserts it still fails.
function assertIsolatedInvertedPlaceStillFails() {
  const target = path.join(FIXTURES_DIR, 'invalid-place-order.ged');
  const { results } = lintPaths([target]);
  const { errors } = results.get(target);
  const matching = errors.filter((e) => e.rule === RULES.PLAC_JURISDICTION_ORDER);
  assert.ok(
    matching.length > 0,
    `expected invalid-place-order.ged linted in isolation (no peer files) via lintPaths ` +
      `(the production lint:gedcom path) to still fail plac-jurisdiction-order, got: ${JSON.stringify(errors)}`
  );
  console.log(
    '  PASS  invalid-place-order.ged linted alone via lintPaths (production path) still fails plac-jurisdiction-order'
  );
}

function run() {
  let failures = 0;
  console.log('GEDCOM fixture proof (agent/standards/fixtures/*.ged):\n');

  try {
    assertFixtureSetMatchesExpectations();
    console.log('  PASS  on-disk *.ged fixtures exactly match EXPECTATIONS');
  } catch (err) {
    failures += 1;
    console.error(`  FAIL  fixture-set completeness — ${err.message}`);
  }

  const entries = loadFixtureEntries();
  const results = lintCorpus(entries);

  for (const [name, expectedRule] of Object.entries(EXPECTATIONS)) {
    const filePath = path.join(FIXTURES_DIR, name);
    const { errors } = results.get(filePath);

    try {
      if (expectedRule === null) {
        assert.strictEqual(
          errors.length,
          0,
          `expected 0 errors, got ${errors.length}: ${JSON.stringify(errors)}`
        );
        console.log(`  PASS  ${name}  (0 errors, as expected)`);
      } else {
        const matching = errors.filter((e) => e.rule === expectedRule);
        assert.ok(
          matching.length > 0,
          `expected at least one "${expectedRule}" error, got: ${JSON.stringify(errors)}`
        );
        const unexpected = errors.filter((e) => e.rule !== expectedRule);
        assert.strictEqual(
          unexpected.length,
          0,
          `expected only "${expectedRule}" errors, also got: ${JSON.stringify(unexpected)}`
        );
        console.log(
          `  PASS  ${name}  (failed as documented: ${expectedRule}, line ${matching[0].line})`
        );
      }
    } catch (err) {
      failures += 1;
      console.error(`  FAIL  ${name}  — ${err.message}`);
    }
  }

  try {
    assertIsolatedInvertedPlaceStillFails();
  } catch (err) {
    failures += 1;
    console.error(`  FAIL  invalid-place-order.ged (isolated, production path)  — ${err.message}`);
  }

  console.log('');
  if (failures > 0) {
    console.error(`${failures} fixture expectation(s) failed.`);
    return 1;
  }
  console.log(`All ${Object.keys(EXPECTATIONS).length} fixture expectations passed.`);
  return 0;
}

process.exitCode = run();
