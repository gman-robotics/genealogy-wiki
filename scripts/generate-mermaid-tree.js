#!/usr/bin/env node
'use strict';

/*
 * Markdown tree -> Mermaid flowchart diagram — wave W4 (issue #5), under the
 * confirmed wave order in issue #6 (W1 -> W2 -> W3 -> W4 -> W5): "Static
 * HTML + Mermaid **in-repo** for the tree."
 *
 * Reads individuals/*.md (agent/schema.md, the same source of truth wave
 * W3's exporter uses) and renders a Mermaid `flowchart` diagram following
 * the node/edge/style conventions already documented in
 * agent/generate-mermaid-tree.md (the existing agent skill for producing
 * these diagrams). Reuses scripts/export-gedcom.js's `loadIndividuals` markdown
 * loader rather than re-parsing the same frontmatter with a second
 * hand-rolled YAML parser.
 *
 * Three output formats, none with a local server, API keys, or in-page
 * chat/model — but only two of the three are actually offline-safe
 * (should-fix, PR #11 review: this header previously claimed all three
 * were "offline-safe", which the `html` format is not):
 *   - `mmd`  — raw Mermaid flowchart source text. Fully offline; no network
 *              of any kind.
 *   - `md`   — that same source wrapped in a fenced ```mermaid block inside
 *              a Markdown file, which GitHub renders natively. Fully
 *              offline as a file; GitHub's own rendering happens server/
 *              client-side once uploaded, same as any other Markdown.
 *   - `html` — a static HTML page that loads the Mermaid *library* from a
 *              CDN `<script type="module">` import (per Mermaid's own
 *              documented CDN usage) purely to draw the SVG in the browser.
 *              This is a rendering library, not a model or an API — no key,
 *              no account required — but it is NOT offline-safe: without
 *              network access to `cdn.jsdelivr.net` the page opens fine but
 *              never draws the diagram (raw flowchart text is visible
 *              instead). Vendoring a pinned copy of the library under
 *              tree/diagrams/ would make this offline-safe too; that has
 *              not been done (see tree/diagrams/README.md and the
 *              MERMAID_CDN_ESM constant below).
 *
 * Deliberately NOT here (out of this wave's locked scope, issue #6's W4
 * note): no chat box, no in-page LLM, no local server with keys. "Message
 * the project agent" is documented in README.md as a one-line pointer to a
 * later channel, not a widget on this page.
 *
 * Never invents a person or a relationship: an empty individuals/ dir (or
 * one that doesn't exist) renders a minimal, comment-only flowchart with
 * zero nodes — see buildMermaidFlowchart's empty-input branch.
 */

const fs = require('fs');
const path = require('path');
const { loadIndividuals, idSortKey } = require('./export-gedcom.js');

const ROOT = path.join(__dirname, '..');
// Floating major-version pin: a future 11.x release could change rendering
// (or break it) while npm test still passes, since the test suite only
// string-matches the HTML source rather than actually rendering it. This is
// also the one network dependency that makes the `html` format not
// offline-safe — see the file header comment above.
const MERMAID_CDN_ESM = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';

// ---------------------------------------------------------------------------
// Label / text sanitizing — Mermaid node labels are wrapped in double
// quotes below, so strip characters that would break out of that quoting or
// otherwise corrupt the flowchart grammar; this only affects the diagram's
// cosmetic text, never the underlying Markdown data.
//
// MUST-FIX (PR #11 review): this used to only strip CR/LF and double
// quotes. `wrapAsHtml` HTML-escapes `title`/`description`, but the
// flowchart body itself — where this function's output (`indi.name`,
// author-controlled Markdown frontmatter) lands — was interpolated into
// `<pre class="mermaid">` completely raw. A name of
// `</pre><script>evil()</script>` closed the `<pre>` tag early and
// produced a live `<script>` element in the generated HTML. Escaping
// `&`/`<`/`>` to entities here closes that hole for all three output
// formats at the one place untrusted text enters a label, without
// escaping this generator's *own* trusted flowchart syntax (`-->`,
// `-.->`, the `<br/>` this same generator inserts for multi-line labels in
// buildLabel, etc.) — an earlier attempt at this fix HTML-escaped the
// entire rendered flowchart body inside wrapAsHtml instead, which
// corrupted every edge's own `-->`/`-.->` arrows into `--&gt;`/`-.-&gt;`.
// HTML-entity-encoding special characters inside a label is also Mermaid's
// own documented mechanism for literal `<`/`>`/`&` in node text, so a
// name containing them still renders as plain text, not dropped.
// ---------------------------------------------------------------------------

function sanitizeLabelText(value) {
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, "'")
    .trim();
}

// Label-only year extraction (cosmetic; not a GEDCOM date payload). Accepts
// the two structured forms agent/schema.md documents (ISO date, year-only)
// and, as a last resort for free text like "circa 1850", the first 4-digit
// run — this never invents a year that isn't already present in the data.
function yearOf(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = String(raw).trim();
  const iso = /^(\d{4})-\d{2}-\d{2}$/.exec(value);
  if (iso) return iso[1];
  const yearOnly = /^\d{3,4}$/.exec(value);
  if (yearOnly) return value;
  const anyYear = /(\d{4})/.exec(value);
  return anyYear ? anyYear[1] : null;
}

// Defense-in-depth *warning* (never a silent redaction), mirroring
// export-gedcom.js's warnIfPossiblyLiving: an individual not marked
// `living: true` but with a birth year recent enough that they could
// plausibly still be alive, and no `death:` recorded, previously rendered
// its birth year in the diagram with zero signal that a human should
// double-check `living:` (flagged in the PR #11 review — the exporter
// already warns on this exact shape, the diagram generator silently did
// not). Privacy stays opt-in via `living:` per agent/conventions.md
// "Living Persons" — this still shows the year, it just stops being silent
// about it.
const POSSIBLY_LIVING_MAX_AGE_YEARS = 110;

function warnIfPossiblyLiving(indi, warn) {
  if (indi.living) return; // already redacted to "Living" in the label
  if (indi.death) return;
  const birthYear = yearOf(indi.birth);
  if (birthYear === null) return;
  const currentYear = new Date().getFullYear();
  const impliedAge = currentYear - parseInt(birthYear, 10);
  if (impliedAge >= 0 && impliedAge < POSSIBLY_LIVING_MAX_AGE_YEARS) {
    warn(
      `Individual ${indi.id} is not marked living: true and has no death: recorded, but its birth ` +
        `(${indi.birth}) would make it only ~${impliedAge} year(s) old today — double-check whether ` +
        'living: true and privacy redaction should apply (agent/conventions.md "Living Persons") before ' +
        'treating this diagram as final. The birth year is still shown since privacy here is opt-in ' +
        '(same warn-but-still-render behavior as scripts/export-gedcom.js\'s warnIfPossiblyLiving).'
    );
  }
}

// Per agent/generate-mermaid-tree.md "Build node labels": `{name}<br/>
// {birth_year}-{death_year}`; living people show "Living" instead of dates
// (agent/conventions.md "Living Persons": never expose private modern
// details, prefer "Living" over an exact birth year); an optional short
// confidence marker (`.` high, `?` low/speculative) per the skill's "Style
// Guidelines".
//
// Should-fix (PR #11 review, "living names still print"): the convention
// only redacts modern private *details* — birth/death dates, addresses,
// phone numbers — for `living: true` people; it never asks for the
// person's *name* to be withheld (agent/conventions.md "Living Persons"
// lists dates/addresses/phone numbers, not names). This generator follows
// that literally: the name always prints, even for living people, only
// the date portion is replaced with "Living". If the project later wants
// names redacted too for a shared/public tree, that is a house-convention
// change to make in agent/conventions.md first, not a silent addition
// here.
function buildLabel(indi) {
  const namePart = sanitizeLabelText(indi.name || indi.fullname || indi.id);
  let datePart = '';
  if (indi.living) {
    datePart = 'Living';
  } else {
    const birthYear = yearOf(indi.birth);
    const deathYear = yearOf(indi.death);
    if (birthYear && deathYear) datePart = `${birthYear}-${deathYear}`;
    else if (birthYear) datePart = `b. ${birthYear}`;
    else if (deathYear) datePart = `d. ${deathYear}`;
  }
  let marker = '';
  if (indi.confidence === 'high') marker = ' \u2022'; // "high" bullet
  else if (indi.confidence === 'low' || indi.confidence === 'speculative') marker = ' ?';

  const lines = [namePart + (datePart ? '' : marker)];
  if (datePart) lines.push(datePart + marker);
  return lines.join('<br/>');
}

// ---------------------------------------------------------------------------
// Edge collection — mirrors export-gedcom.js's "union both ends, warn on
// disagreement, skip dangling references" convention
// (agent/conventions.md "Relationships") rather than trusting only one side
// of a parents:/children: or spouses: pair. The disagreement warning below
// (mirroring export-gedcom.js's collectParentChildEdges) was added because
// an earlier revision of this file unioned both ends but never actually
// warned when they disagreed — the comment claimed parity with the
// exporter that a `children:`-only probe (parent declares a child, the
// child's own `parents:` doesn't list them back) disproved (flagged in the
// PR #11 review).
// ---------------------------------------------------------------------------

function collectParentChildPairs(individuals, byId, warn) {
  const pairs = new Set(); // "parentId>childId"
  for (const indi of individuals) {
    for (const parentId of indi.parents) {
      if (!byId.has(parentId)) {
        warn(
          `Individual ${indi.id} lists parent "${parentId}" in its parents: [] frontmatter, but no ` +
            `individuals/${parentId}-*.md file was loaded; skipping that edge in the diagram.`
        );
        continue;
      }
      if (parentId === indi.id) {
        warn(`Individual ${indi.id} lists itself as its own parent; skipping that self-edge.`);
        continue;
      }
      pairs.add(`${parentId}>${indi.id}`);
    }
    for (const childId of indi.children) {
      if (!byId.has(childId)) {
        warn(
          `Individual ${indi.id} lists child "${childId}" in its children: [] frontmatter, but no ` +
            `individuals/${childId}-*.md file was loaded; skipping that edge in the diagram.`
        );
        continue;
      }
      if (childId === indi.id) {
        warn(`Individual ${indi.id} lists itself as its own child; skipping that self-edge.`);
        continue;
      }
      pairs.add(`${indi.id}>${childId}`);
    }
  }

  // Disagreement warnings — same shape as export-gedcom.js's
  // collectParentChildEdges: the edge above is still honored either way
  // (union, not a drop), but a one-sided parents:/children: pair is
  // Markdown drift that a human should fix, not silence.
  for (const indi of individuals) {
    for (const childId of indi.children) {
      if (childId === indi.id) continue; // already warned above as a self-edge
      const child = byId.get(childId);
      if (!child) continue; // already warned above as a dangling reference
      if (!child.parents.includes(indi.id)) {
        warn(
          `Individual ${indi.id} lists child "${childId}" in its children: [] frontmatter, but ` +
            `${childId}'s parents: [] frontmatter does not list ${indi.id} back (agent/conventions.md ` +
            `"Relationships" requires updating both lists); honoring the children: link anyway rather ` +
            `than silently dropping it — please fix ${childId}'s parents: [] to match.`
        );
      }
    }
    for (const parentId of indi.parents) {
      if (parentId === indi.id) continue; // already warned above as a self-edge
      const parent = byId.get(parentId);
      if (!parent) continue; // already warned above as a dangling reference
      if (!parent.children.includes(indi.id)) {
        warn(
          `Individual ${indi.id} lists parent "${parentId}" in its parents: [] frontmatter, but ` +
            `${parentId}'s children: [] frontmatter does not list ${indi.id} back (agent/conventions.md ` +
            `"Relationships" requires updating both lists); honoring the parents: link anyway rather ` +
            `than silently dropping it — please fix ${parentId}'s children: [] to match.`
        );
      }
    }
  }

  return pairs;
}

function collectSpousePairs(individuals, byId, warn) {
  const pairs = new Set(); // "lowerId|higherId", deduplicated regardless of which side declared it
  for (const indi of individuals) {
    for (const spouseId of indi.spouses) {
      if (!byId.has(spouseId)) {
        warn(
          `Individual ${indi.id} lists spouse "${spouseId}" in its spouses: [] frontmatter, but no ` +
            `individuals/${spouseId}-*.md file was loaded; skipping that edge in the diagram.`
        );
        continue;
      }
      if (spouseId === indi.id) {
        warn(`Individual ${indi.id} lists itself as its own spouse; skipping that self-edge.`);
        continue;
      }
      const pair = [indi.id, spouseId].sort((a, b) => idSortKey(a) - idSortKey(b));
      pairs.add(pair.join('|'));
    }
  }
  return pairs;
}

// ---------------------------------------------------------------------------
// Mermaid flowchart rendering
// ---------------------------------------------------------------------------

function buildMermaidFlowchart(individuals, { direction = 'TD' } = {}) {
  const warnings = [];
  const warn = (msg) => warnings.push(msg);

  const sorted = individuals.slice().sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
  const byId = new Map(sorted.map((i) => [i.id, i]));

  const lines = [`flowchart ${direction}`];

  if (sorted.length === 0) {
    lines.push('    %% No individuals found in the source Markdown tree — nothing to render.');
    return { text: lines.join('\n') + '\n', warnings };
  }

  lines.push('    %% Nodes');
  for (const indi of sorted) {
    warnIfPossiblyLiving(indi, warn);
    lines.push(`    ${indi.id}["${buildLabel(indi)}"]`);
  }

  const parentChildPairs = collectParentChildPairs(sorted, byId, warn);
  if (parentChildPairs.size > 0) {
    lines.push('');
    lines.push('    %% Parent -> child');
    for (const pair of Array.from(parentChildPairs).sort()) {
      const [parentId, childId] = pair.split('>');
      lines.push(`    ${parentId} --> ${childId}`);
    }
  }

  const spousePairs = collectSpousePairs(sorted, byId, warn);
  if (spousePairs.size > 0) {
    lines.push('');
    lines.push('    %% Spouses');
    for (const pair of Array.from(spousePairs).sort()) {
      const [a, b] = pair.split('|');
      lines.push(`    ${a} -.-> ${b}`);
    }
  }

  const maleIds = sorted.filter((i) => !i.living && i.gender === 'M').map((i) => i.id);
  const femaleIds = sorted.filter((i) => !i.living && i.gender === 'F').map((i) => i.id);
  const livingIds = sorted.filter((i) => i.living).map((i) => i.id);

  if (maleIds.length || femaleIds.length || livingIds.length) {
    lines.push('');
    lines.push('    %% Styling (agent/generate-mermaid-tree.md "Style Guidelines")');
    lines.push('    classDef male fill:#d6eaf8,stroke:#2980b9');
    lines.push('    classDef female fill:#f5eef8,stroke:#8e44ad');
    lines.push('    classDef living fill:#e8f8f5,stroke:#1abc9c');
    if (maleIds.length) lines.push(`    class ${maleIds.join(',')} male`);
    if (femaleIds.length) lines.push(`    class ${femaleIds.join(',')} female`);
    if (livingIds.length) lines.push(`    class ${livingIds.join(',')} living`);
  }

  return { text: lines.join('\n') + '\n', warnings };
}

// ---------------------------------------------------------------------------
// Output wrappers
// ---------------------------------------------------------------------------

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Renders the small amount of Markdown this generator's own `description`
// strings use (backtick code spans only) as HTML — escapes first, then
// re-wraps `` `...` `` spans in <code>, so a literal `<`/`>` inside a code
// span still can't inject markup.
function markdownCodeSpansToHtml(escapedText) {
  return escapedText.replace(/`([^`]+)`/g, (_, inner) => `<code>${inner}</code>`);
}

function wrapAsHtml(mermaidText, { title = 'Family Tree', description = '' } = {}) {
  const descHtml = description
    ? `\n      <p class="note">${markdownCodeSpansToHtml(escapeHtml(description))}</p>`
    : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #1a1a1a; background: #fff; }
      h1 { font-size: 1.35rem; margin-bottom: 0.5rem; }
      p.note { color: #555; max-width: 70ch; line-height: 1.5; }
      pre.mermaid { background: #fafafa; padding: 1rem; border-radius: 8px; overflow: auto; }
      code { background: #f0f0f0; padding: 0.1em 0.3em; border-radius: 4px; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <p class="note">
      Static diagram generated from this repository's Markdown tree
      (<code>agent/schema.md</code>) by
      <code>scripts/generate-mermaid-tree.js</code>. Open this file directly
      in a browser (double-click, or <code>file://</code>) — no local
      server, no build step, no API keys. Rendering the diagram still needs
      network access once: the Mermaid rendering <em>library</em> loads
      from a CDN purely to draw the flowchart text below as an SVG (without
      it, this page still opens, it just shows the raw flowchart text
      instead of the diagram). This page has no chat box, no in-page
      model, and does not call any LLM.
    </p>${descHtml}
    <pre class="mermaid">
${mermaidText.trimEnd()}
    </pre>
    <script type="module">
      import mermaid from '${MERMAID_CDN_ESM}';
      mermaid.initialize({ startOnLoad: true, theme: 'default' });
    </script>
  </body>
</html>
`;
}

function wrapAsMarkdown(mermaidText, { title = 'Family Tree', description = '' } = {}) {
  const lines = [`# ${title}`, ''];
  if (description) {
    lines.push(description);
    lines.push('');
  }
  lines.push('```mermaid');
  lines.push(mermaidText.trimEnd());
  lines.push('```');
  lines.push('');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    individualsDir: path.join(ROOT, 'individuals'),
    format: 'mmd', // mmd | html | md
    out: null,
    title: 'Family Tree',
    description: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--individuals-dir') args.individualsDir = argv[++i];
    else if (a === '--format') args.format = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--title') args.title = argv[++i];
    else if (a === '--description') args.description = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!['mmd', 'html', 'md'].includes(args.format)) {
    throw new Error(`Unknown --format "${args.format}" (expected one of: mmd, html, md).`);
  }
  return args;
}

function renderFromDir(individualsDir, format, opts) {
  const individuals = loadIndividuals(individualsDir);
  const { text: mermaidText, warnings } = buildMermaidFlowchart(individuals);
  let output;
  if (format === 'html') output = wrapAsHtml(mermaidText, opts);
  else if (format === 'md') output = wrapAsMarkdown(mermaidText, opts);
  else output = mermaidText;
  return { output, warnings };
}

function main(argv) {
  const args = parseArgs(argv);
  const { output, warnings } = renderFromDir(args.individualsDir, args.format, args);

  for (const w of warnings) console.warn(`WARN: ${w}`);

  if (args.out) {
    const outPath = path.resolve(args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, output);
    console.log(`Wrote ${args.format} diagram to ${path.relative(process.cwd(), outPath)}`);
  } else {
    process.stdout.write(output);
  }
  return 0;
}

module.exports = {
  MERMAID_CDN_ESM,
  buildLabel,
  buildMermaidFlowchart,
  wrapAsHtml,
  wrapAsMarkdown,
  renderFromDir,
};

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err.stack || err.message);
    process.exitCode = 1;
  }
}
