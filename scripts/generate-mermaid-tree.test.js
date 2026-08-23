#!/usr/bin/env node
'use strict';

/*
 * Proves scripts/generate-mermaid-tree.js (wave W4, issue #5) against:
 *
 *   1. The wave W1/W2/W3 Thistledown fixture tree (tree/fixtures/
 *      thistledown-markdown/individuals/): the generated .mmd/.md/.html
 *      diagrams must be byte-identical to the committed
 *      tree/diagrams/thistledown.* files (so they can't silently drift from
 *      what's on disk).
 *   2. This repository's real individuals/ tree, the same way, against the
 *      committed tree/diagrams/wiki-tree.* files.
 *   3. An empty (or missing) individuals/ dir: the diagram must be a
 *      minimal, comment-only flowchart with zero nodes — no invented
 *      people, ever (same guarantee wave W3's exporter makes for GEDCOM).
 *   4. A living: true individual never shows a birth/death year in its
 *      node label (agent/conventions.md "Living Persons").
 *   5. Dangling parents:/children:/spouses: references are skipped with a
 *      warning, not a crash.
 *   6. The generated HTML never embeds a chat box / model call / API key —
 *      only the Mermaid rendering library, loaded from a CDN, per issue
 *      #6's W4 lock.
 *   7. A person name containing script-breaking markup (e.g.
 *      `</pre><script>evil()</script>`) never appears unescaped in the
 *      generated HTML — the exact probe from the PR #11 review that found
 *      `wrapAsHtml` interpolating the Mermaid body raw.
 *   8. A one-sided parents:/children: pair (declared on only one end) is
 *      still unioned into an edge but also produces a disagreement
 *      warning, matching export-gedcom.js's behavior — the PR #11 review's
 *      "warn on disagreement" comment was previously false.
 *   9. A non-`living` individual with a recent birth year and no `death:`
 *      produces a "double-check living:" warning (still shows the year),
 *      mirroring export-gedcom.js's warnIfPossiblyLiving.
 *
 * Run via `npm test` (alongside scripts/lint-fixtures.test.js and
 * scripts/export-gedcom.test.js), and so by .github/workflows/gedcom-lint.yml
 * on every push/PR.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const {
  buildMermaidFlowchart,
  wrapAsHtml,
  wrapAsMarkdown,
  renderFromDir,
} = require('./generate-mermaid-tree');

const ROOT = path.join(__dirname, '..');
const THISTLEDOWN_INDIVIDUALS_DIR = path.join(
  ROOT,
  'tree',
  'fixtures',
  'thistledown-markdown',
  'individuals'
);
const DIAGRAMS_DIR = path.join(ROOT, 'tree', 'diagrams');

const THISTLEDOWN_TITLE = 'Thistledown Fixture Tree (synthetic, wave W3 proof data)';
const THISTLEDOWN_DESCRIPTION =
  'Synthetic fixture people (Cornelius, Wilhelmina, and Rosalind Thistledown — ' +
  '`I9001`-`I9003`), reused verbatim from the wave W1/W2/W3 fixtures ' +
  '(`tree/fixtures/thistledown-markdown/`). Not real people; do not treat as genealogical data.';
const WIKI_TITLE = 'Genealogy Wiki — Family Tree';
const WIKI_DESCRIPTION =
  "Rendered from this repository's own `individuals/` Markdown tree. " +
  'Currently a single placeholder individual (`I0001`, no recorded relationships) — ' +
  'the diagram will grow automatically as real, sourced people are added.';

function assertMatchesCommittedFile(label, generatedText, committedPath) {
  assert.ok(
    fs.existsSync(committedPath),
    `expected committed diagram ${committedPath} to exist — regenerate with ` +
      '`npm run tree:diagrams` and commit it'
  );
  const committedText = fs.readFileSync(committedPath, 'utf8');
  assert.strictEqual(
    generatedText,
    committedText,
    `${label}: re-running the generator no longer matches the committed ` +
      `${path.relative(ROOT, committedPath)}. Regenerate with \`npm run tree:diagrams\` and commit it.`
  );
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-tree-test-'));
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

  console.log('Mermaid tree diagram generation proof (scripts/generate-mermaid-tree.js, wave W4):\n');

  check('Thistledown fixture tree renders byte-identical .mmd/.md/.html to tree/diagrams/thistledown.*', () => {
    const opts = { title: THISTLEDOWN_TITLE, description: THISTLEDOWN_DESCRIPTION };
    for (const format of ['mmd', 'md', 'html']) {
      const { output, warnings } = renderFromDir(THISTLEDOWN_INDIVIDUALS_DIR, format, opts);
      assert.deepStrictEqual(warnings, [], `expected no warnings for format ${format}, got: ${JSON.stringify(warnings)}`);
      assertMatchesCommittedFile(
        `thistledown ${format}`,
        output,
        path.join(DIAGRAMS_DIR, `thistledown.${format}`)
      );
    }
  });

  check("real individuals/ tree renders byte-identical .mmd/.md/.html to tree/diagrams/wiki-tree.*", () => {
    const opts = { title: WIKI_TITLE, description: WIKI_DESCRIPTION };
    for (const format of ['mmd', 'md', 'html']) {
      const { output, warnings } = renderFromDir(path.join(ROOT, 'individuals'), format, opts);
      assert.deepStrictEqual(warnings, [], `expected no warnings for format ${format}, got: ${JSON.stringify(warnings)}`);
      assertMatchesCommittedFile(`wiki-tree ${format}`, output, path.join(DIAGRAMS_DIR, `wiki-tree.${format}`));
    }
  });

  check('thistledown diagram reproduces the parent/child + spouse structure (Cornelius+Wilhelmina -> Rosalind)', () => {
    const text = fs.readFileSync(path.join(DIAGRAMS_DIR, 'thistledown.mmd'), 'utf8');
    assert.ok(text.includes('I9001["Cornelius Thistledown<br/>1801-1867 ?"]'), 'expected Cornelius node with birth-death label');
    assert.ok(text.includes('I9001 --> I9003'), 'expected Cornelius -> Rosalind edge');
    assert.ok(text.includes('I9002 --> I9003'), 'expected Wilhelmina -> Rosalind edge');
    assert.ok(text.includes('I9001 -.-> I9002'), 'expected a dashed spouse edge between Cornelius and Wilhelmina');
    assert.ok(!text.includes('I9002 -.-> I9001'), 'expected the spouse edge to be deduplicated, not emitted both directions');
  });

  check('the generated HTML never embeds a chat widget, model call, or API key (issue #6 W4 lock)', () => {
    const html = fs.readFileSync(path.join(DIAGRAMS_DIR, 'thistledown.html'), 'utf8');
    const lower = html.toLowerCase();
    // Structural/network markers of an actual in-page chat widget or model
    // call — not the word "chat" itself, which the page's own plain-text
    // disclaimer ("this page has no chat box...") legitimately contains.
    for (const forbidden of [
      '<input',
      '<textarea',
      '<form',
      'fetch(',
      'xmlhttprequest',
      'websocket',
      'eventsource',
      'api_key',
      'apikey',
      'api-key',
      'authorization:',
      'bearer ',
      'openai',
      'anthropic',
      'localhost',
      '127.0.0.1',
    ]) {
      assert.ok(!lower.includes(forbidden), `expected the generated HTML to never contain "${forbidden}"`);
    }
    assert.ok(html.includes('cdn.jsdelivr.net'), 'expected the Mermaid rendering library to load from the documented CDN');
    assert.ok(html.includes('<pre class="mermaid">'), 'expected a <pre class="mermaid"> block for Mermaid to render');
    assert.ok(
      html.includes('no chat box') && html.includes('does not call any'),
      'expected the plain-text disclaimer that this page has no chat box / model call'
    );
    // Tightened per the PR #11 review ("HTML lock test is a string-scan"):
    // a string-scan alone would still pass if a probe injected a *second*
    // <script>/<pre> pair. Count structural tags instead of only checking
    // for forbidden substrings — there must be exactly the one <script>
    // (the Mermaid module import) and exactly one <pre> (the diagram
    // block) this template itself emits.
    assert.strictEqual(
      (html.match(/<script/gi) || []).length,
      1,
      'expected exactly one <script> tag (the Mermaid module import) — a second would mean something else got injected'
    );
    assert.strictEqual(
      (html.match(/<pre/gi) || []).length,
      1,
      'expected exactly one <pre> block (the diagram) — a second would mean the pre was closed early'
    );
  });

  check(
    'MUST-FIX (PR #11 review): a person name with script-breaking markup never appears unescaped in the generated HTML',
    () => {
      // Exact probe from the review: a name of `</pre><script>evil()</script>`
      // used to close the `<pre class="mermaid">` block early and produce a
      // live <script> tag, because wrapAsHtml escaped title/description but
      // interpolated the Mermaid body (where indi.name lands) raw.
      const maliciousName = '</pre><script>evil()</script>';
      const { text, warnings } = buildMermaidFlowchart([
        { id: 'I0001', name: maliciousName, gender: 'F', parents: [], children: [], spouses: [], confidence: '', living: false },
      ]);
      assert.deepStrictEqual(warnings, []);
      const html = wrapAsHtml(text, { title: 'Probe Tree' });

      assert.ok(
        !html.includes('</pre><script>evil()</script>'),
        'expected the malicious name to never appear as a live, unescaped tag sequence in the HTML'
      );
      assert.ok(
        html.includes('&lt;/pre&gt;&lt;script&gt;evil()&lt;/script&gt;'),
        'expected the malicious name to appear HTML-escaped (as visible text), not stripped or silently dropped'
      );
      // Structural proof, not just a substring check: there must still be
      // exactly one real <pre> and one real <script> tag in the whole
      // document (the diagram block and the Mermaid module import) — a
      // second of either would mean the probe broke out of the template.
      assert.strictEqual(
        (html.match(/<script/gi) || []).length,
        1,
        'expected the probe to not add a second <script> tag'
      );
      assert.strictEqual(
        (html.match(/<pre/gi) || []).length,
        1,
        'expected the probe to not add a second <pre> tag (i.e. the original was never closed early)'
      );
    }
  );

  check('an empty individuals/ dir renders a minimal, comment-only flowchart — no invented people', () => {
    withTempDir((dir) => {
      const individualsDir = path.join(dir, 'individuals');
      fs.mkdirSync(individualsDir);
      const { text, warnings } = buildMermaidFlowchart([]);
      assert.deepStrictEqual(warnings, []);
      assert.ok(text.startsWith('flowchart TD\n'), 'expected the diagram to still open with a valid flowchart header');
      assert.ok(!/\["/.test(text), 'expected zero node definitions for an empty tree');
      assert.ok(!/-->/.test(text), 'expected zero edges for an empty tree');

      const { output: mmdOutput } = renderFromDir(individualsDir, 'mmd', {});
      assert.strictEqual(mmdOutput, text, 'expected renderFromDir on a real empty dir to match the in-memory empty result');
    });
  });

  check('an individuals/ dir that does not exist on disk renders the same minimal empty flowchart', () => {
    withTempDir((dir) => {
      const { output, warnings } = renderFromDir(path.join(dir, 'no-such-dir'), 'mmd', {});
      assert.deepStrictEqual(warnings, []);
      assert.ok(!/\["/.test(output), 'expected zero node definitions when the directory does not exist');
    });
  });

  check('a living: true individual never shows a birth/death year in its node label', () => {
    // Synthetic, in-memory record only — never written to individuals/*.md,
    // matching export-gedcom.test.js's own "no living people in this wave"
    // scope; this only proves the label-redaction code path.
    const { text, warnings } = buildMermaidFlowchart([
      {
        id: 'I9999',
        name: 'Synthetic Living TestPerson',
        gender: 'F',
        birth: '1990-01-01',
        death: null,
        parents: [],
        spouses: [],
        children: [],
        confidence: 'low',
        living: true,
      },
    ]);
    assert.deepStrictEqual(warnings, []);
    assert.ok(!text.includes('1990'), 'expected the birth year to never appear in the diagram label');
    assert.ok(text.includes('Living'), 'expected the "Living" label placeholder instead');
  });

  check('a one-sided parents:/children: pair is unioned into an edge AND produces a disagreement warning', () => {
    // Children-only probe from the PR #11 review: I0001 declares I0002 as a
    // child, but I0002's own parents: [] does not list I0001 back.
    const { text, warnings } = buildMermaidFlowchart([
      { id: 'I0001', name: 'Parent', gender: 'M', parents: [], children: ['I0002'], spouses: [], confidence: '', living: false },
      { id: 'I0002', name: 'Child', gender: 'F', parents: [], children: [], spouses: [], confidence: '', living: false },
    ]);
    assert.ok(text.includes('I0001 --> I0002'), 'expected the one-sided edge to still be honored (union, not a drop)');
    assert.ok(
      warnings.some((w) => w.includes('I0001') && w.includes('I0002') && w.includes("does not list")),
      `expected a disagreement warning about the one-sided children:/parents: pair, got: ${JSON.stringify(warnings)}`
    );
  });

  check('a non-living individual with a recent birth and no death: warns to double-check living:, but still shows the year', () => {
    const currentYear = new Date().getFullYear();
    const { text, warnings } = buildMermaidFlowchart([
      {
        id: 'I0001',
        name: 'Possibly Still Alive',
        gender: 'F',
        birth: `${currentYear - 40}-01-01`,
        death: null,
        parents: [],
        spouses: [],
        children: [],
        confidence: '',
        living: false,
      },
    ]);
    assert.ok(text.includes(String(currentYear - 40)), 'expected the birth year to still be shown (privacy is opt-in)');
    assert.ok(
      warnings.some((w) => w.includes('I0001') && w.toLowerCase().includes('living')),
      `expected a "double-check living:" warning, got: ${JSON.stringify(warnings)}`
    );
  });

  check('a living: true or long-dead individual never triggers the possibly-living warning', () => {
    const currentYear = new Date().getFullYear();
    const { warnings } = buildMermaidFlowchart([
      { id: 'I0001', name: 'Actually Living', gender: 'F', birth: `${currentYear - 40}-01-01`, death: null, parents: [], spouses: [], children: [], confidence: '', living: true },
      { id: 'I0002', name: 'Long Dead', gender: 'M', birth: '1850', death: '1920', parents: [], spouses: [], children: [], confidence: '', living: false },
      { id: 'I0003', name: 'No Birth On Record', gender: 'M', birth: null, death: null, parents: [], spouses: [], children: [], confidence: '', living: false },
    ]);
    assert.deepStrictEqual(warnings, [], `expected no possibly-living warnings, got: ${JSON.stringify(warnings)}`);
  });

  check('a dangling parents:/children:/spouses: reference is skipped with a warning, not a crash', () => {
    const { text, warnings } = buildMermaidFlowchart([
      {
        id: 'I0001',
        name: 'Solo Person',
        gender: 'M',
        parents: ['I0404'],
        children: ['I0405'],
        spouses: ['I0406'],
        confidence: '',
        living: false,
      },
    ]);
    assert.ok(warnings.some((w) => w.includes('I0404')), 'expected a warning about the dangling parent ref');
    assert.ok(warnings.some((w) => w.includes('I0405')), 'expected a warning about the dangling child ref');
    assert.ok(warnings.some((w) => w.includes('I0406')), 'expected a warning about the dangling spouse ref');
    assert.ok(!text.includes('-->'), 'expected no edges for references that were never loaded');
    assert.ok(!text.includes('-.->'), 'expected no spouse edge for a reference that was never loaded');
  });

  check('an individual listing itself as its own parent/child/spouse is skipped with a warning, not a self-loop', () => {
    const { text, warnings } = buildMermaidFlowchart([
      {
        id: 'I0001',
        name: 'Self Referencer',
        gender: 'M',
        parents: ['I0001'],
        children: ['I0001'],
        spouses: ['I0001'],
        confidence: '',
        living: false,
      },
    ]);
    assert.strictEqual(warnings.length, 3, `expected exactly 3 self-reference warnings, got: ${JSON.stringify(warnings)}`);
    assert.ok(!text.includes('I0001 --> I0001'), 'expected no self-loop edge');
    assert.ok(!text.includes('I0001 -.-> I0001'), 'expected no self-loop spouse edge');
  });

  check('a spouse pair only needs to be declared on one side to render exactly one dashed edge', () => {
    const { text, warnings } = buildMermaidFlowchart([
      { id: 'I0001', name: 'A', gender: 'M', parents: [], children: [], spouses: ['I0002'], confidence: '', living: false },
      { id: 'I0002', name: 'B', gender: 'F', parents: [], children: [], spouses: [], confidence: '', living: false },
    ]);
    assert.deepStrictEqual(warnings, []);
    assert.ok(text.includes('I0001 -.-> I0002'), 'expected the one declared spouse edge to render');
    assert.strictEqual((text.match(/-\.->/g) || []).length, 1, 'expected exactly one dashed spouse edge, not a duplicate');
  });

  check('gender-based classDef styling assigns male/female/living classes, never both a gender and living class', () => {
    const { text, warnings } = buildMermaidFlowchart([
      { id: 'I0001', name: 'Male Person', gender: 'M', parents: [], children: [], spouses: [], confidence: '', living: false },
      { id: 'I0002', name: 'Female Person', gender: 'F', parents: [], children: [], spouses: [], confidence: '', living: false },
      { id: 'I0003', name: 'Living Person', gender: 'F', parents: [], children: [], spouses: [], confidence: '', living: true },
    ]);
    assert.deepStrictEqual(warnings, []);
    assert.ok(text.includes('class I0001 male'), 'expected I0001 assigned the male classDef');
    assert.ok(text.includes('class I0002 female'), 'expected I0002 assigned the female classDef');
    assert.ok(text.includes('class I0003 living'), 'expected I0003 assigned the living classDef, not female');
    assert.ok(!/class [^\n]*I0003[^\n]* female/.test(text), 'expected I0003 to never also get the female classDef');
  });

  check('wrapAsMarkdown produces a GitHub-renderable fenced ```mermaid block', () => {
    const { text } = buildMermaidFlowchart([
      { id: 'I0001', name: 'A', gender: 'M', parents: [], children: [], spouses: [], confidence: '', living: false },
    ]);
    const md = wrapAsMarkdown(text, { title: 'Test Tree' });
    assert.ok(md.startsWith('# Test Tree\n'), 'expected an H1 title');
    assert.ok(md.includes('```mermaid\n'), 'expected a fenced mermaid code block GitHub can render');
    assert.ok(md.trimEnd().endsWith('```'), 'expected the fence to be closed');
  });

  check('wrapAsHtml escapes an untrusted title/description rather than injecting raw HTML', () => {
    const { text } = buildMermaidFlowchart([
      { id: 'I0001', name: 'A', gender: 'M', parents: [], children: [], spouses: [], confidence: '', living: false },
    ]);
    const html = wrapAsHtml(text, { title: '<script>evil()</script>', description: '<img onerror=evil()>' });
    assert.ok(!html.includes('<script>evil()</script>'), 'expected the title to be HTML-escaped');
    assert.ok(!html.includes('<img onerror=evil()>'), 'expected the description to be HTML-escaped');
    assert.ok(html.includes('&lt;script&gt;'), 'expected the escaped title to still be visible as text');
  });

  console.log('');
  if (failures > 0) {
    console.error(`${failures} mermaid-diagram expectation(s) failed.`);
    return 1;
  }
  console.log('All mermaid-diagram expectations passed.');
  return 0;
}

process.exitCode = run();
