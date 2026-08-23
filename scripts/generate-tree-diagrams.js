#!/usr/bin/env node
'use strict';

/*
 * Regenerates every committed wave-W4 diagram under tree/diagrams/ from
 * scripts/generate-mermaid-tree.js, for both:
 *   - This repository's real individuals/ tree      -> tree/diagrams/wiki-tree.*
 *   - The wave W1/W2/W3 Thistledown fixture tree     -> tree/diagrams/thistledown.*
 *     (tree/fixtures/thistledown-markdown/individuals/, the same synthetic
 *     Cornelius/Wilhelmina/Rosalind Thistledown people wave W3's exporter
 *     already proves against — see tree/fixtures/README.md).
 *
 * Run via `npm run tree:diagrams` after any change to individuals/ (or the
 * Thistledown fixtures), then commit the refreshed tree/diagrams/* files —
 * same "regenerate, don't hand-edit" pattern as `npm run export:gedcom`
 * (tree/export-notes.md).
 */

const fs = require('fs');
const path = require('path');
const { renderFromDir } = require('./generate-mermaid-tree.js');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'tree', 'diagrams');

const TARGETS = [
  {
    individualsDir: path.join(ROOT, 'individuals'),
    outBase: path.join(OUT_DIR, 'wiki-tree'),
    title: 'Genealogy Wiki — Family Tree',
    description:
      "Rendered from this repository's own `individuals/` Markdown tree. " +
      'Currently a single placeholder individual (`I0001`, no recorded relationships) — ' +
      'the diagram will grow automatically as real, sourced people are added.',
  },
  {
    individualsDir: path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'individuals'),
    outBase: path.join(OUT_DIR, 'thistledown'),
    title: 'Thistledown Fixture Tree (synthetic, wave W3 proof data)',
    description:
      'Synthetic fixture people (Cornelius, Wilhelmina, and Rosalind Thistledown — ' +
      '`I9001`-`I9003`), reused verbatim from the wave W1/W2/W3 fixtures ' +
      '(`tree/fixtures/thistledown-markdown/`). Not real people; do not treat as genealogical data.',
  },
];

function writeIfChanged(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
  console.log(`Wrote ${path.relative(process.cwd(), filePath)}`);
}

function main() {
  let warned = false;
  for (const target of TARGETS) {
    for (const format of ['mmd', 'md', 'html']) {
      const ext = format;
      const { output, warnings } = renderFromDir(target.individualsDir, format, target);
      for (const w of warnings) {
        console.warn(`WARN: ${w}`);
        warned = true;
      }
      writeIfChanged(`${target.outBase}.${ext}`, output);
    }
  }
  return warned ? 0 : 0; // warnings are informational, not fatal, per export-gedcom.js's own convention
}

process.exitCode = main();
