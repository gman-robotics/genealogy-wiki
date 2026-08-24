'use strict';

/*
 * Read-only Markdown-tree core, split out of scripts/export-gedcom.js (wave
 * W3) so that anything which only needs to *read* `individuals/*.md` +
 * `sources/*.md` — most notably wave W6's read-only web window
 * (server/loader.ts) — never has to `require()` a module that also has a
 * filesystem-write code path (export-gedcom.js's CLI `main()` writes a
 * `.ged` file to disk), even though that `main()` is itself gated behind
 * `require.main === module` and was never actually reachable from the
 * server. Requiring a write-capable file from a read-only process was
 * flagged as a "Dependency Rule smell" in the PR #13 review; this module
 * removes the smell at the source instead of arguing the guard is safe.
 *
 * export-gedcom.js now requires this module for the exact same functions
 * (`parseFrontmatter`, `normalizeIndividual`, `normalizeSource`,
 * `loadIndividuals`, `loadSources`, `idSortKey`) and re-exports them
 * unchanged, so every existing caller (scripts/export-gedcom.test.js,
 * scripts/generate-mermaid-tree.js) keeps working with zero behavior
 * change. Only `fs.readFileSync` / `fs.readdirSync` / `fs.existsSync` are
 * called anywhere in this file — no write, append, delete, or rename call
 * of any kind.
 */

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Minimal YAML-frontmatter parsing (flat `key: value` / `key: [a, b]` only —
// exactly what agent/schema.md's frontmatter uses). Kept hand-rolled rather
// than pulling in a YAML dependency, matching this repo's zero-runtime-deps
// policy.
// ---------------------------------------------------------------------------

function stripQuotes(value) {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

function parseScalarOrList(raw) {
  const value = raw.trim();
  if (value === '') return null;
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    if (inner === '') return [];
    return inner
      .split(',')
      .map((s) => stripQuotes(s.trim()))
      .filter((s) => s.length > 0);
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  return stripQuotes(value);
}

function parseFrontmatter(text, sourceLabel) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) {
    throw new Error(
      `${sourceLabel}: missing YAML frontmatter (expected a leading "---" ... "---" block per agent/schema.md).`
    );
  }
  const [, yamlBlock, body] = m;
  const data = {};
  const rawLines = yamlBlock.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    const lm = /^([A-Za-z0-9_]+):\s?(.*)$/.exec(rawLine);
    if (!lm) continue;
    const [, key, rest] = lm;
    if (rest.trim() === '') {
      // agent/schema.md's own examples only show inline `[a, b]` lists, but
      // plain YAML block lists (`key:` followed by indented `- item` lines)
      // are equally legal and were previously silently parsed as an empty
      // list by parseScalarOrList('') — a data-consistent parents:/children:
      // block list produced zero FAM links with zero warnings (flagged in
      // PR #10 review). Look ahead for that shape before falling back to
      // parseScalarOrList's scalar/inline-list/empty handling.
      const items = [];
      let j = i + 1;
      while (j < rawLines.length) {
        const itemMatch = /^\s+-\s?(.*)$/.exec(rawLines[j]);
        if (!itemMatch) break;
        const itemValue = stripQuotes(itemMatch[1].trim());
        if (itemValue.length > 0) items.push(itemValue);
        j++;
      }
      if (items.length > 0) {
        data[key] = items;
        i = j - 1;
        continue;
      }
    }
    data[key] = parseScalarOrList(rest);
  }
  return { data, body };
}

// ---------------------------------------------------------------------------
// Loading individuals/*.md and sources/*.md
// ---------------------------------------------------------------------------

function idSortKey(id) {
  const digits = String(id || '').replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function asList(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

// agent/schema.md documents `living: false` / `living: true` as a plain
// YAML boolean, but the hand-rolled `parseScalarOrList` only coerces the
// literal strings "true"/"false" to booleans (see below) — any other
// spelling (e.g. `living: yes`) was left as the raw string "yes", which
// `data.living === true` then treated as not-living, silently leaking
// BIRT/DEAT for what was meant to be a privacy-redacted person (flagged in
// PR #10 review). This still requires an explicit living-ish value — it
// does not infer privacy from birth year or any other heuristic, per
// agent/conventions.md "Living Persons" (privacy is opt-in via `living:`).
function isLivingTrue(value) {
  if (value === true) return true;
  if (typeof value === 'string') return /^(true|yes|y|1)$/i.test(value.trim());
  return false;
}

function normalizeIndividual(data, sourceLabel) {
  if (!data.id) {
    throw new Error(`${sourceLabel}: individual frontmatter is missing required "id" field.`);
  }
  return {
    id: data.id,
    name: data.name || '',
    fullname: data.fullname || '',
    surname: data.surname || '',
    gender: data.gender || '',
    birth: data.birth || null,
    birth_place: data.birth_place || '',
    death: data.death || null,
    death_place: data.death_place || '',
    parents: asList(data.parents),
    spouses: asList(data.spouses),
    children: asList(data.children),
    confidence: data.confidence || '',
    research_status: data.research_status || '',
    sources: asList(data.sources),
    living: isLivingTrue(data.living),
  };
}

function normalizeSource(data, sourceLabel) {
  if (!data.id) {
    throw new Error(`${sourceLabel}: source frontmatter is missing required "id" field.`);
  }
  return {
    id: data.id,
    title: data.title || '',
    type: data.type || '',
    date: data.date || null,
    place: data.place || '',
    repository: data.repository || '',
    url: data.url || '',
    quality: data.quality || '',
    confidence: data.confidence || '',
    people: asList(data.people),
  };
}

function readMarkdownDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort()
    .map((f) => {
      const filePath = path.join(dir, f);
      const text = fs.readFileSync(filePath, 'utf8');
      const { data } = parseFrontmatter(text, filePath);
      return { data, filePath };
    });
}

function loadIndividuals(dir) {
  return readMarkdownDir(dir)
    .map(({ data, filePath }) => normalizeIndividual(data, filePath))
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

function loadSources(dir) {
  return readMarkdownDir(dir)
    .map(({ data, filePath }) => normalizeSource(data, filePath))
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

module.exports = {
  parseFrontmatter,
  idSortKey,
  asList,
  isLivingTrue,
  normalizeIndividual,
  normalizeSource,
  readMarkdownDir,
  loadIndividuals,
  loadSources,
};
