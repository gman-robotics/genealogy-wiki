#!/usr/bin/env node
'use strict';

/*
 * Regenerates scripts/gedcom-v7-tags.json from FamilySearch's published,
 * machine-readable GEDCOM structure registry, so the allowlist
 * lint-gedcom.js's invented-tag check relies on is reproducible from its
 * own cited source rather than a hand-maintained list that can silently
 * drift from the spec.
 *
 * Source (see gedcom-v7-tags.json's own "source" field): every `type:
 * structure` YAML file under
 *   https://github.com/FamilySearch/GEDCOM/tree/<tag>/extracted-files/tags
 * Each file's `standard tag` field is one line tag. Several structures
 * (e.g. HUSB/WIFE, CENS/EVEN/FACT/RESI/NCHI/TITL) reuse the same tag string
 * in different superstructure contexts (INDI vs FAM) — the output is
 * deduplicated.
 *
 * Requires network access (this is a maintenance script, not part of
 * `npm test` / `npm run lint:gedcom` / CI — those only read the committed
 * JSON). Uses only Node core modules, consistent with this repo's
 * zero-runtime-dependency policy.
 *
 * Usage:
 *   node scripts/gen-gedcom-tags.js [gedcomVersionTag]
 *   # e.g. node scripts/gen-gedcom-tags.js v7.0.18
 *   # defaults to the version currently pinned in gedcom-v7-tags.json
 *
 * Always diff the regenerated file before committing — this script does
 * not commit or overwrite anything on its own initiative beyond writing
 * gedcom-v7-tags.json, and any tag list change should be reviewed like any
 * other spec-grounding update.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const REPO = 'FamilySearch/GEDCOM';
const TAGS_JSON_PATH = path.join(__dirname, 'gedcom-v7-tags.json');

function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    https.get(
      url,
      { headers: { 'User-Agent': 'genealogy-wiki-gedcom-tag-regen-script' } },
      (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`GET ${url} -> HTTP ${res.statusCode}`));
          res.resume();
          return;
        }
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(new Error(`GET ${url} -> invalid JSON: ${err.message}`));
          }
        });
      }
    ).on('error', reject);
  });
}

function httpsGetText(url) {
  return new Promise((resolve, reject) => {
    https.get(
      url,
      { headers: { 'User-Agent': 'genealogy-wiki-gedcom-tag-regen-script' } },
      (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`GET ${url} -> HTTP ${res.statusCode}`));
          res.resume();
          return;
        }
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve(body));
      }
    ).on('error', reject);
  });
}

// Extracts the `standard tag: '...'`/`standard tag: "..."`/`standard tag: ...`
// value from a structure's extracted YAML without pulling in a YAML parser
// dependency — the field is always a single scalar line in these files.
function extractStandardTag(yamlText) {
  const m = /^standard tag:\s*(.+?)\s*$/m.exec(yamlText);
  if (!m) return null;
  return m[1].replace(/^['"]|['"]$/g, '');
}

async function main(argv) {
  const existing = JSON.parse(fs.readFileSync(TAGS_JSON_PATH, 'utf8'));
  const versionTag = argv[0] || `v${existing.version}`;

  const listUrl = `https://api.github.com/repos/${REPO}/contents/extracted-files/tags?ref=${versionTag}`;
  console.log(`Fetching tag file list: ${listUrl}`);
  const entries = await httpsGetJson(listUrl);

  const files = entries.filter((e) => e.type === 'file');
  console.log(`Found ${files.length} structure files under extracted-files/tags/${versionTag}.`);

  const tagSet = new Set();
  for (const file of files) {
    const text = await httpsGetText(file.download_url);
    if (!/^type:\s*structure\s*$/m.test(text)) continue;
    const tag = extractStandardTag(text);
    if (tag) tagSet.add(tag);
  }

  const tags = Array.from(tagSet).sort();
  const output = {
    ...existing,
    version: versionTag.replace(/^v/, ''),
    tags,
  };

  fs.writeFileSync(TAGS_JSON_PATH, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`Wrote ${tags.length} tags to ${path.relative(process.cwd(), TAGS_JSON_PATH)}.`);
  console.log('Diff and review before committing.');
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.stack || err.message);
    process.exitCode = 1;
  });
}

module.exports = { extractStandardTag };
