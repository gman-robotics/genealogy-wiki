#!/usr/bin/env node
'use strict';

/*
 * Proves scripts/export-gedcom.js (wave W3, issue #4) against:
 *
 *   1. The wave W1/W2 Thistledown fixtures (a matching Markdown tree under
 *      tree/fixtures/thistledown-markdown/): the exported GEDCOM must be
 *      byte-identical to the committed tree/fixtures/thistledown.ged (so it
 *      can't silently drift from what's on disk) and must lint with zero
 *      errors via scripts/lint-gedcom.js's own lintCorpus — the same rules
 *      `npm run lint:gedcom` enforces.
 *   2. This repository's real individuals/ + sources/ tree, the same way,
 *      against the committed tree/tree.ged.
 *   3. An empty Markdown tree (no *.md files at all): the export must be
 *      exactly HEAD + TRLR, with zero INDI/FAM/SOUR records — i.e. no
 *      invented people, ever.
 *   4. A living: true individual (constructed in memory only — never
 *      written to individuals/, per this wave's "no living people" scope):
 *      BIRT/DEAT dates and places must never appear in the export.
 *
 * Run via `npm test` (alongside scripts/lint-fixtures.test.js), and so by
 * .github/workflows/gedcom-lint.yml on every push/PR.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const { lintCorpus, RULES } = require('./lint-gedcom');
const { exportGedcom, exportFromDirs } = require('./export-gedcom');

const ROOT = path.join(__dirname, '..');
const THISTLEDOWN_DIR = path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown');
const THISTLEDOWN_GED = path.join(ROOT, 'tree', 'fixtures', 'thistledown.ged');
const TREE_GED = path.join(ROOT, 'tree', 'tree.ged');

function assertLintsClean(label, text) {
  const results = lintCorpus([{ filePath: label, text }]);
  const { errors } = results.get(label);
  assert.strictEqual(
    errors.length,
    0,
    `expected ${label} to lint with zero errors via lint-gedcom.js (the same engine ` +
      `npm run lint:gedcom uses), got: ${JSON.stringify(errors)}`
  );
}

function assertMatchesCommittedFile(label, generatedText, committedPath) {
  assert.ok(
    fs.existsSync(committedPath),
    `expected committed export ${committedPath} to exist — regenerate with ` +
      `\`node scripts/export-gedcom.js ...\` (see tree/fixtures/README.md) and commit it`
  );
  const committedText = fs.readFileSync(committedPath, 'utf8');
  assert.strictEqual(
    generatedText,
    committedText,
    `${label}: re-running the exporter no longer matches the committed ` +
      `${path.relative(ROOT, committedPath)}. Regenerate and commit it (see tree/fixtures/README.md).`
  );
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gedcom-export-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function run() {
  let failures = 0;
  const check = (label, fn) => {
    try {
      fn();
      console.log(`  PASS  ${label}`);
    } catch (err) {
      failures += 1;
      console.error(`  FAIL  ${label}  — ${err.message}`);
    }
  };

  console.log('GEDCOM export proof (scripts/export-gedcom.js, wave W3):\n');

  check('Thistledown Markdown tree exports byte-identical to tree/fixtures/thistledown.ged', () => {
    const { text, warnings } = exportFromDirs({
      individualsDir: path.join(THISTLEDOWN_DIR, 'individuals'),
      sourcesDir: path.join(THISTLEDOWN_DIR, 'sources'),
    });
    assert.deepStrictEqual(warnings, [], `expected no warnings, got: ${JSON.stringify(warnings)}`);
    assertMatchesCommittedFile('thistledown export', text, THISTLEDOWN_GED);
  });

  check('tree/fixtures/thistledown.ged lints with zero errors (npm run lint:gedcom rules)', () => {
    const text = fs.readFileSync(THISTLEDOWN_GED, 'utf8');
    assertLintsClean(THISTLEDOWN_GED, text);
  });

  check('thistledown export reproduces the W1/W2 valid.ged couple structure (1 HUSB, 1 WIFE, slash NAME)', () => {
    const text = fs.readFileSync(THISTLEDOWN_GED, 'utf8');
    assert.ok(text.includes('1 NAME Cornelius /Thistledown/'), 'expected Cornelius NAME with slash grammar');
    assert.ok(text.includes('1 NAME Wilhelmina /Thistledown/'), 'expected Wilhelmina NAME with slash grammar');
    assert.ok(text.includes('1 HUSB @I9001@'), 'expected Cornelius as FAM HUSB');
    assert.ok(text.includes('1 WIFE @I9002@'), 'expected Wilhelmina as FAM WIFE');
    assert.strictEqual((text.match(/^1 HUSB /gm) || []).length, 1, 'expected exactly one direct HUSB');
    assert.strictEqual((text.match(/^1 WIFE /gm) || []).length, 1, 'expected exactly one direct WIFE');
  });

  check("real individuals/+sources/ tree exports byte-identical to tree/tree.ged", () => {
    const { text, warnings } = exportFromDirs({
      individualsDir: path.join(ROOT, 'individuals'),
      sourcesDir: path.join(ROOT, 'sources'),
    });
    assert.deepStrictEqual(warnings, [], `expected no warnings, got: ${JSON.stringify(warnings)}`);
    assertMatchesCommittedFile('real tree export', text, TREE_GED);
  });

  check('tree/tree.ged lints with zero errors (npm run lint:gedcom rules)', () => {
    const text = fs.readFileSync(TREE_GED, 'utf8');
    assertLintsClean(TREE_GED, text);
  });

  check('an empty Markdown tree exports a minimal HEAD/TRLR file — no invented individuals', () => {
    withTempDir((dir) => {
      const individualsDir = path.join(dir, 'individuals');
      const sourcesDir = path.join(dir, 'sources');
      fs.mkdirSync(individualsDir);
      fs.mkdirSync(sourcesDir);
      const { text, warnings } = exportFromDirs({ individualsDir, sourcesDir });
      assert.deepStrictEqual(warnings, []);
      assert.ok(!/^0 @.*@ INDI$/m.test(text), 'expected zero INDI records for an empty tree');
      assert.ok(!/^0 @.*@ FAM$/m.test(text), 'expected zero FAM records for an empty tree');
      assert.ok(!/^0 @.*@ SOUR$/m.test(text), 'expected zero SOUR records for an empty tree');
      assert.ok(text.startsWith('0 HEAD\n'), 'expected the file to start with 0 HEAD');
      assert.ok(text.trim().endsWith('0 TRLR'), 'expected the file to end with 0 TRLR');
      assertLintsClean('empty-tree export', text);
    });
  });

  check('an individuals/ dir that does not exist on disk exports the same minimal HEAD/TRLR file', () => {
    withTempDir((dir) => {
      const { text, warnings } = exportFromDirs({
        individualsDir: path.join(dir, 'no-such-individuals-dir'),
        sourcesDir: path.join(dir, 'no-such-sources-dir'),
      });
      assert.deepStrictEqual(warnings, []);
      assert.ok(!text.includes(' INDI'), 'expected zero INDI records');
      assertLintsClean('missing-dir export', text);
    });
  });

  check(
    'a living: true individual (in-memory only, never written to individuals/) never exports BIRT/DEAT dates or places',
    () => {
      // Synthetic, in-memory test record only — deliberately never written to
      // individuals/*.md. This wave's scope is explicitly "no living people";
      // this only proves the privacy-redaction *code path*, it does not add a
      // living person to the wiki's actual family tree data.
      const livingTestRecord = {
        id: 'I9999',
        name: 'Synthetic Living TestPerson',
        gender: 'F',
        birth: '1990-01-01',
        birth_place: 'Somewhere, Nowhere',
        death: null,
        death_place: '',
        parents: [],
        spouses: [],
        children: [],
        confidence: 'low',
        research_status: 'living',
        sources: [],
        living: true,
      };
      const { text, warnings } = exportGedcom({ individuals: [livingTestRecord], sources: [] });
      assert.deepStrictEqual(warnings, []);
      assert.ok(!text.includes('1990'), 'expected the birth year to never appear in the export');
      assert.ok(!text.includes('Somewhere, Nowhere'), 'expected the birth place to never appear in the export');
      assert.ok(!/^1 BIRT$/m.test(text), 'expected no BIRT structure for a living individual');
      assert.ok(!/^1 DEAT$/m.test(text), 'expected no DEAT structure for a living individual');
      assert.ok(text.includes('1 NOTE Living'), 'expected a NOTE explaining the redaction');
      assertLintsClean('living-person export', text);
    }
  );

  check('more than two parents fails loudly instead of silently dropping a relationship', () => {
    assert.throws(
      () =>
        exportGedcom({
          individuals: [
            { id: 'I0001', name: 'A', spouses: [], parents: [], children: [], sources: [] },
            { id: 'I0002', name: 'B', spouses: [], parents: [], children: [], sources: [] },
            { id: 'I0003', name: 'C', spouses: [], parents: [], children: [], sources: [] },
            {
              id: 'I0004',
              name: 'D',
              spouses: [],
              parents: ['I0001', 'I0002', 'I0003'],
              children: [],
              sources: [],
            },
          ],
          sources: [],
        }),
      /at most one HUSB and one WIFE/,
      'expected exportGedcom to throw rather than silently truncate a 3-parent list'
    );
  });

  check('a dangling spouse/source reference is skipped with a warning, not a crash', () => {
    const { text, warnings } = exportGedcom({
      individuals: [
        {
          id: 'I0001',
          name: 'Solo Person',
          gender: 'M',
          spouses: ['I0404'],
          parents: [],
          children: [],
          sources: ['S0404'],
        },
      ],
      sources: [],
    });
    assert.ok(warnings.some((w) => w.includes('I0404')), 'expected a warning about the dangling spouse ref');
    assert.ok(warnings.some((w) => w.includes('S0404')), 'expected a warning about the dangling source ref');
    assert.ok(!text.includes('FAMS'), 'expected no FAMS pointer for a spouse that was never loaded');
    assert.ok(!text.includes('1 SOUR @S0404@'), 'expected no SOUR citation for a source that was never loaded');
    assertLintsClean('dangling-reference export', text);
  });

  console.log('');
  if (failures > 0) {
    console.error(`${failures} export expectation(s) failed.`);
    return 1;
  }
  console.log('All export expectations passed.');
  return 0;
}

process.exitCode = run();
