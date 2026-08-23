#!/usr/bin/env node
'use strict';

/*
 * GEDCOM 7.0.18 fixture/structure linter — wave W2 (issue #8).
 *
 * Checks, each grounded directly in the cited GEDCOM 7.0.18 structures in
 * agent/standards/gedcom.md (which quotes https://gedcom.io/specifications/FamilySearchGEDCOMv7.html):
 *
 *   1. invented-tag           — every line tag must be a standard GEDCOM 7.0.18
 *                                tag (scripts/gedcom-v7-tags.json) or a valid
 *                                "_"-prefixed extension tag (extTag grammar,
 *                                #lines). Nothing here is invented.
 *   2. name-slash-grammar     — a NAME directly under an INDI record (the
 *                                PersonalName grammar, #PERSONAL_NAME_STRUCTURE)
 *                                must have 0 or exactly 2 slashes. NAME under
 *                                any other record (e.g. REPO, SUBM) is a
 *                                plain xsd:string and is not checked.
 *   3. plac-jurisdiction-order — PLAC payload must list jurisdictions smallest
 *                                to largest (#PLACE_STRUCTURE). This is a
 *                                *semantic* rule: a plain grammar parser accepts
 *                                any comma list, so this linter instead checks
 *                                each adjacent jurisdiction pair against the
 *                                majority order established across the files
 *                                being linted together *plus* a standing
 *                                baseline seeded from this repo's own
 *                                agent/standards/fixtures/valid.ged (so a
 *                                single isolated file is still checked, not
 *                                just files bundled alongside a peer). See the
 *                                "Jurisdiction order heuristic" note in
 *                                scripts/README.md for exactly what this can
 *                                and cannot catch.
 *   4. fam-cardinality        — a FAM record has at most one *direct* HUSB
 *                                child and at most one direct WIFE child
 *                                (#FAMILY_RECORD, cardinality {0:1}). Does
 *                                NOT count the unrelated, spec-legal
 *                                event-level HUSB/WIFE age-at-event slots
 *                                nested under a FAMILY_EVENT (e.g. `MARR`).
 *
 * Deliberately NOT checked: BCG GPS "reasonably exhaustive research" or any
 * other GPS element — that is a research-judgment call, not something a
 * parser can verify (see agent/standards/gps.md and issue #8's "Not this
 * ticket" list).
 */

const fs = require('fs');
const path = require('path');

const TAGS_DATA = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'gedcom-v7-tags.json'), 'utf8')
);
const VALID_TAG_SET = new Set(TAGS_DATA.tags);
const GEDCOM_VERSION = TAGS_DATA.version;
const GEDCOM_CITATION = TAGS_DATA.citation;

const RULES = Object.freeze({
  SYNTAX: 'syntax',
  INVENTED_TAG: 'invented-tag',
  NAME_SLASH_GRAMMAR: 'name-slash-grammar',
  PLAC_JURISDICTION_ORDER: 'plac-jurisdiction-order',
  FAM_CARDINALITY: 'fam-cardinality',
});

// GEDCOM line grammar: LEVEL [xref] TAG [payload]. xref only ever appears
// immediately after the level (https://gedcom.io/specifications/FamilySearchGEDCOMv7.html#lines).
const LINE_RE = /^(\d+)\s+(?:(@[^@\s]+@)\s+)?([A-Za-z0-9_]+)(?:\s([\s\S]*))?$/;

function isExtensionTag(tag) {
  return tag.startsWith('_');
}

function splitLines(text) {
  return text.split(/\r\n|\r|\n/);
}

function parseGedcom(text) {
  const parsed = [];
  const syntaxErrors = [];
  const rawLines = splitLines(text);
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const lineNo = i + 1;
    if (raw.trim() === '') continue;
    const m = LINE_RE.exec(raw);
    if (!m) {
      syntaxErrors.push({
        line: lineNo,
        rule: RULES.SYNTAX,
        message: `Line does not match the GEDCOM "LEVEL [xref] TAG [payload]" grammar: ${JSON.stringify(raw)}`,
      });
      continue;
    }
    parsed.push({
      lineNo,
      raw,
      level: parseInt(m[1], 10),
      xref: m[2] || null,
      tag: m[3],
      value: m[4] !== undefined ? m[4] : '',
    });
  }
  return { parsed, syntaxErrors };
}

function checkInventedTags(parsed) {
  const errors = [];
  for (const p of parsed) {
    if (!isExtensionTag(p.tag) && !VALID_TAG_SET.has(p.tag)) {
      errors.push({
        line: p.lineNo,
        rule: RULES.INVENTED_TAG,
        message: `Tag "${p.tag}" is not a standard GEDCOM ${GEDCOM_VERSION} tag and is not a valid "_"-prefixed extension tag. ${GEDCOM_CITATION}`,
      });
    }
  }
  return errors;
}

// The 0-or-2-slashes `PersonalName` grammar (PERSONAL_NAME_STRUCTURE) only
// governs `g7:INDI-NAME` — a NAME structure directly under an INDI record.
// The plain `g7:NAME` structure (payload type `xsd:string`, no slash
// grammar at all) is reused as a generic name field on other records, e.g.
// REPO and SUBM ("g7:REPO-NAME" / "g7:SUBM-NAME") and HEAD.SOUR.NAME — a
// literal "/" there (e.g. a product name like "Acme / Archives") is not a
// PersonalName and must not be flagged.
function checkNameSlashGrammar(parsed) {
  const errors = [];
  let currentRecordTag = null;
  for (const p of parsed) {
    if (p.level === 0) {
      currentRecordTag = p.tag;
    }
    if (p.tag !== 'NAME' || currentRecordTag !== 'INDI') continue;
    const slashCount = (p.value.match(/\//g) || []).length;
    if (slashCount !== 0 && slashCount !== 2) {
      errors.push({
        line: p.lineNo,
        rule: RULES.NAME_SLASH_GRAMMAR,
        message: `NAME payload ${JSON.stringify(p.value)} has ${slashCount} slash(es); the PersonalName grammar requires 0 or exactly 2 (PERSONAL_NAME_STRUCTURE, ${GEDCOM_CITATION}).`,
      });
    }
  }
  return errors;
}

// Only a FAM record's *direct* (level+1) HUSB/WIFE children are the
// FAMILY_RECORD "g7:FAM-HUSB" / "g7:FAM-WIFE" spouse pointers this
// cardinality rule constrains. HUSB/WIFE also appear, deeper-nested, as
// FAMILY_EVENT age-at-event role slots (e.g. under `MARR`) — a completely
// different structure ("g7:HUSB"/"g7:WIFE" under FAMILY_EVENT_STRUCTURE)
// that is spec-legal to repeat once per event and must NOT be counted here.
// Official spec example (HUSB tag file, FamilySearch GEDCOM v7.0.18):
//   0 @F1@ FAM / 1 HUSB @I1@ / 1 WIFE @I2@ / 1 MARR / 2 HUSB / 3 AGE 32y
// — exactly one FAM-level HUSB, plus one nested event-level HUSB carrying an
// AGE; only the former is a FAM-HUSB pointer.
function checkFamCardinality(parsed) {
  const errors = [];
  for (let i = 0; i < parsed.length; i++) {
    const p = parsed[i];
    if (!(p.level === 0 && p.tag === 'FAM')) continue;
    const counts = { HUSB: 0, WIFE: 0 };
    let j = i + 1;
    while (j < parsed.length && parsed[j].level > p.level) {
      const child = parsed[j];
      if (
        child.level === p.level + 1 &&
        (child.tag === 'HUSB' || child.tag === 'WIFE')
      ) {
        counts[child.tag] += 1;
        if (counts[child.tag] > 1) {
          errors.push({
            line: child.lineNo,
            rule: RULES.FAM_CARDINALITY,
            message: `FAM record ${p.xref || '(no xref)'} has ${counts[child.tag]} direct ${child.tag} structures; FAMILY_RECORD caps ${child.tag} at cardinality {0:1} (${GEDCOM_CITATION}). (Nested FAMILY_EVENT-level HUSB/WIFE age-at-event slots, e.g. under MARR, are a different structure and are not counted.)`,
          });
        }
      }
      j++;
    }
  }
  return errors;
}

// Splits a PLAC "List:Text" payload into its comma-separated jurisdiction
// components, per PLACE_STRUCTURE (smallest-to-largest ordering).
function splitPlaceComponents(value) {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// PLAC jurisdiction order is a semantic rule a grammar parser cannot verify
// in isolation (any comma list "parses"). Instead of a real-world gazetteer
// (which would misfire on fixtures that deliberately use fictional place
// names), this collects every adjacent jurisdiction pair (A immediately
// inside B) across ALL files being linted in this run *plus* a standing
// baseline (see loadBaselinePlaceVotes below) and lets the majority
// establish the "true" smallest->largest direction for that pair. Any PLAC
// line whose adjacent pair contradicts a *strict* majority is flagged. See
// scripts/README.md for this heuristic's remaining limitations (a
// jurisdiction pair with no corroborating evidence anywhere, in-run or in
// the baseline, still cannot be caught without a gazetteer).
function collectPlaceLines(files) {
  const placeLines = [];
  for (const file of files) {
    for (const p of file.parsed) {
      if (p.tag !== 'PLAC') continue;
      const components = splitPlaceComponents(p.value);
      if (components.length < 2) continue;
      placeLines.push({ file, lineNo: p.lineNo, components });
    }
  }
  return placeLines;
}

// Canonical, spec-conformant reference fixture used to seed a *standing*
// jurisdiction-order baseline (see loadBaselinePlaceVotes) — not merely
// "another file in this run." Kept separate from the fixtures the CLI is
// asked to lint, and from lint-fixtures.test.js's own corpus (which already
// includes this file directly and is unaffected by the extra seeding).
const BASELINE_FIXTURE_PATH = path.join(
  __dirname,
  '..',
  'agent',
  'standards',
  'fixtures',
  'valid.ged'
);

let cachedBaselinePlaceLines = null;

// The jurisdiction-order heuristic previously only worked when a later file
// was linted *in the same run* as a peer that already established the
// correct order (e.g. valid.ged) — so an isolated inverted PLAC file linted
// on its own (the actual `npm run lint:gedcom` / CLI path) had nothing to
// contradict and passed silently. To fix that without a real-world
// gazetteer, every run also loads this fixed, spec-conformant baseline —
// the project's own canonical valid.ged fixture, which is proven
// error-free by lint-fixtures.test.js — and folds its jurisdiction pairs
// into the vote tally *unconditionally*, so a single isolated file reusing
// (or contradicting) one of those established pairs is still checked
// without needing valid.ged passed alongside it on the command line. This
// remains a heuristic: a jurisdiction pair absent from both the baseline
// and the current run still cannot be verified (see scripts/README.md).
function loadBaselinePlaceVotes() {
  if (cachedBaselinePlaceLines !== null) return cachedBaselinePlaceLines;
  try {
    const text = fs.readFileSync(BASELINE_FIXTURE_PATH, 'utf8');
    const { parsed } = parseGedcom(text);
    cachedBaselinePlaceLines = collectPlaceLines([
      { parsed, filePath: BASELINE_FIXTURE_PATH },
    ]);
  } catch (err) {
    // The baseline fixture is part of this repo; if it's ever missing
    // (e.g. this module is vendored elsewhere without it), degrade to the
    // pre-existing in-run-only heuristic rather than crashing the linter.
    cachedBaselinePlaceLines = [];
  }
  return cachedBaselinePlaceLines;
}

function buildJurisdictionVotes(placeLines) {
  const votes = new Map(); // key: "A|B" meaning A observed immediately inside B
  const bump = (a, b) => {
    const key = `${a}|${b}`;
    votes.set(key, (votes.get(key) || 0) + 1);
  };
  for (const { components } of placeLines) {
    for (let i = 0; i < components.length - 1; i++) {
      bump(components[i], components[i + 1]);
    }
  }
  return votes;
}

function checkPlaceJurisdictionOrder(placeLines, votes) {
  const errors = [];
  for (const { lineNo, components } of placeLines) {
    for (let i = 0; i < components.length - 1; i++) {
      const a = components[i];
      const b = components[i + 1];
      const forward = votes.get(`${a}|${b}`) || 0;
      const backward = votes.get(`${b}|${a}`) || 0;
      if (backward > forward) {
        errors.push({
          line: lineNo,
          rule: RULES.PLAC_JURISDICTION_ORDER,
          message: `PLAC lists "${a}" immediately inside "${b}", but "${b}" is established as inside "${a}" ${backward} time(s) elsewhere vs. ${forward} time(s) this way — PLAC payload must list jurisdictions smallest to largest (PLACE_STRUCTURE, ${GEDCOM_CITATION}).`,
        });
      }
    }
  }
  return errors;
}

/**
 * Lints a single file's already-parsed lines for the rules that only need
 * that one file's content (tags, NAME grammar, FAM cardinality). PLAC order
 * is corpus-wide and handled by lintCorpus.
 */
function lintSingleFile(parsed, syntaxErrors) {
  return [
    ...syntaxErrors,
    ...checkInventedTags(parsed),
    ...checkNameSlashGrammar(parsed),
    ...checkFamCardinality(parsed),
  ].sort((a, b) => a.line - b.line);
}

/**
 * Lints a set of { filePath, text } entries together, so the PLAC
 * jurisdiction-order check can compare across files. Returns a Map from
 * filePath to { errors, parsed }.
 */
function lintCorpus(fileEntries) {
  const files = fileEntries.map(({ filePath, text }) => {
    const { parsed, syntaxErrors } = parseGedcom(text);
    return { filePath, text, parsed, syntaxErrors };
  });

  const placeLines = collectPlaceLines(files);
  // Votes include this run's own PLAC lines plus the standing baseline
  // (see loadBaselinePlaceVotes); the baseline itself is never added to
  // `files`/`results`, so it never appears in the report or is treated as
  // "linted" — it only contributes votes.
  const votes = buildJurisdictionVotes([...placeLines, ...loadBaselinePlaceVotes()]);

  const results = new Map();
  for (const file of files) {
    const ownPlaceLines = placeLines.filter((pl) => pl.file === file);
    const placeErrors = checkPlaceJurisdictionOrder(ownPlaceLines, votes);
    const errors = [
      ...lintSingleFile(file.parsed, file.syntaxErrors),
      ...placeErrors,
    ].sort((a, b) => a.line - b.line);
    results.set(file.filePath, { errors, parsed: file.parsed });
  }
  return results;
}

// `skipDirPaths` defaults to exactly agent/standards/fixtures/ (the
// canonical reference-fixtures directory): those files are reference
// material with deliberately-invalid entries, proven separately (with
// specific expected-failure-reason assertions) by
// scripts/lint-fixtures.test.js / `npm test`, not by the "everything here
// must pass" strict scan below. This is a resolved-*path* skip, not a
// basename skip: a later, real `tree/fixtures/*.ged` (or any other
// directory that merely happens to be named "fixtures") is NOT skipped —
// only this one specific directory is. A root path is always walked even
// if it *is* that directory — the skip only applies to descendants found
// while recursing, so `lint-gedcom.js agent/standards/fixtures` (an
// explicit, deliberate check) still works.
const CANONICAL_FIXTURES_DIR = path.resolve(BASELINE_FIXTURE_PATH, '..');

function findGedcomFiles(
  rootPaths,
  skipDirNames = new Set(['.git', 'node_modules']),
  skipDirPaths = new Set([CANONICAL_FIXTURES_DIR])
) {
  const found = [];
  const visitFile = (p) => {
    if (fs.statSync(p).isFile() && p.toLowerCase().endsWith('.ged')) {
      found.push(p);
    }
  };
  const visitDir = (p) => {
    for (const entry of fs.readdirSync(p)) {
      const child = path.join(p, entry);
      const stat = fs.statSync(child);
      if (stat.isDirectory()) {
        if (skipDirNames.has(entry)) continue;
        if (skipDirPaths.has(path.resolve(child))) continue;
        visitDir(child);
      } else {
        visitFile(child);
      }
    }
  };
  for (const root of rootPaths) {
    const stat = fs.statSync(root);
    if (stat.isDirectory()) visitDir(root);
    else visitFile(root);
  }
  return found.sort();
}

function lintPaths(rootPaths) {
  const filePaths = findGedcomFiles(rootPaths);
  const fileEntries = filePaths.map((filePath) => ({
    filePath,
    text: fs.readFileSync(filePath, 'utf8'),
  }));
  return { filePaths, results: lintCorpus(fileEntries) };
}

function formatReport(results) {
  const lines = [];
  let totalErrors = 0;
  for (const [filePath, { errors }] of results) {
    if (errors.length === 0) {
      lines.push(`  PASS  ${filePath}`);
    } else {
      lines.push(`  FAIL  ${filePath} (${errors.length} error(s))`);
      for (const err of errors) {
        lines.push(`          line ${err.line} [${err.rule}] ${err.message}`);
      }
      totalErrors += errors.length;
    }
  }
  return { text: lines.join('\n'), totalErrors };
}

function main(argv) {
  const targets = argv.length > 0 ? argv : ['.'];
  const { filePaths, results } = lintPaths(targets);

  if (filePaths.length === 0) {
    console.log(`No .ged files found under: ${targets.join(', ')}`);
    return 0;
  }

  const { text, totalErrors } = formatReport(results);
  console.log(`GEDCOM ${GEDCOM_VERSION} lint — ${filePaths.length} file(s):`);
  console.log(text);

  if (totalErrors > 0) {
    console.log(`\n${totalErrors} error(s) across ${filePaths.length} file(s).`);
    return 1;
  }
  console.log(`\nAll ${filePaths.length} file(s) passed.`);
  return 0;
}

module.exports = {
  RULES,
  VALID_TAG_SET,
  parseGedcom,
  lintCorpus,
  lintPaths,
  findGedcomFiles,
  splitPlaceComponents,
};

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
