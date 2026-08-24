/*
 * Markdown loader for the wave-W6 read-only web window (issue #12, parent
 * lock issue #6 — "this issue is the GO"). Deliberately reuses
 * `scripts/markdown-tree.js`'s exported `parseFrontmatter` /
 * `normalizeIndividual` / `normalizeSource` / `idSortKey` — the exact same
 * YAML-frontmatter parser and field normalization (including the `living:`
 * privacy coercion via `isLivingTrue`, baked into `normalizeIndividual`)
 * that wave W3's exporter and wave W4's diagram generator already reuse —
 * rather than hand-rolling a second Markdown/YAML parser for this wave.
 * Only the trivial "list *.md files in a directory, sorted" glue is
 * repeated here (`readMarkdownDir` in markdown-tree.js is not exported),
 * and only because this wave additionally needs the raw Markdown `body`
 * text (to browse the narrative, not just the frontmatter) which
 * `loadIndividuals`/`loadSources` intentionally do not return.
 *
 * Deliberately requires the read-only markdown-tree module below, NOT the
 * wave-W3 GEDCOM-exporter CLI module — the latter also contains a `main()`
 * that writes a file to disk (gated behind `require.main === module`, but
 * still present in the file this process would otherwise `require`). The
 * read-only module contains no write/append/delete call anywhere at all,
 * closing that "read-only process requires a write-capable module" smell
 * at the source instead of relying on the guard (flagged in the PR #13
 * review). See markdown-tree.js's own header comment for the full story.
 *
 * Read-only: every function here only calls `fs.readFileSync` / `fs.readdirSync`
 * / `fs.existsSync`. Nothing in this file (or anything it imports) ever
 * writes, appends, or deletes a file — see server/README.md and
 * server/index.test.ts's `assertNoFilesystemWrites` proof.
 */

import fs from 'node:fs';
import path from 'node:path';

// markdown-tree.js is a plain CommonJS module (no TypeScript types published
// for it, and this repo's zero-runtime-deps policy means no @types package
// either) — `require` it directly rather than writing a parallel .d.ts that
// could silently drift from the real exports.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const markdownTree = require(path.join(__dirname, '..', 'scripts', 'markdown-tree.js'));

export const ROOT = path.join(__dirname, '..');

export interface Individual {
  id: string;
  name: string;
  fullname: string;
  surname: string;
  gender: string;
  birth: string | null;
  birth_place: string;
  death: string | null;
  death_place: string;
  parents: string[];
  spouses: string[];
  children: string[];
  confidence: string;
  research_status: string;
  sources: string[];
  living: boolean;
}

export interface Source {
  id: string;
  title: string;
  type: string;
  date: string | null;
  place: string;
  repository: string;
  url: string;
  quality: string;
  confidence: string;
  people: string[];
}

export interface IndividualWithBody extends Individual {
  body: string;
  filePath: string;
}

export interface SourceWithBody extends Source {
  body: string;
  filePath: string;
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort();
}

/**
 * Same data wave W3's exporter and wave W4's diagram generator already
 * consume — re-exported here unchanged so callers that only need the
 * normalized frontmatter (no body text) can use the exact same function
 * wave W3/W4 use, instead of a page-local reimplementation.
 */
export function loadIndividuals(dir: string): Individual[] {
  return markdownTree.loadIndividuals(dir);
}

export function loadSources(dir: string): Source[] {
  return markdownTree.loadSources(dir);
}

export function idSortKey(id: string): number {
  return markdownTree.idSortKey(id);
}

/**
 * Like `loadIndividuals`, but also carries the raw Markdown body (the
 * "## Summary" / "## Life Events" / ... narrative) so the read-only window
 * can display more than the frontmatter table. Reuses `parseFrontmatter` +
 * `normalizeIndividual` (both exported by markdown-tree.js) verbatim.
 */
export function loadIndividualsWithBody(dir: string): IndividualWithBody[] {
  return listMarkdownFiles(dir)
    .map((f) => {
      const filePath = path.join(dir, f);
      const text = fs.readFileSync(filePath, 'utf8');
      const { data, body } = markdownTree.parseFrontmatter(text, filePath);
      const individual = markdownTree.normalizeIndividual(data, filePath) as Individual;
      return { ...individual, body, filePath };
    })
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

export function loadSourcesWithBody(dir: string): SourceWithBody[] {
  return listMarkdownFiles(dir)
    .map((f) => {
      const filePath = path.join(dir, f);
      const text = fs.readFileSync(filePath, 'utf8');
      const { data, body } = markdownTree.parseFrontmatter(text, filePath);
      const source = markdownTree.normalizeSource(data, filePath) as Source;
      return { ...source, body, filePath };
    })
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

export interface BookConfig {
  slug: string;
  title: string;
  individualsDir: string;
  sourcesDir: string;
  description: string;
  /**
   * Existing wave-W4 static diagram Markdown file (already-generated, never
   * regenerated here). Deliberately `md` only, not `html`: the generated
   * `.html` sibling embeds a `<script type="module">` that imports Mermaid
   * from a CDN (`tree/diagrams/*.html`), which contradicts this window's
   * "zero <script> tags anywhere" lock — see server/index.ts's `route` and
   * server/README.md. That file is still reachable directly from the repo
   * (or `file://` locally, per tree/diagrams/README.md); this window just
   * does not proxy it.
   */
  diagram?: { md: string };
}

// Same two Markdown trees wave W4's generate-tree-diagrams.js already
// renders (tree/diagrams/README.md) — this window browses the same
// "book"(s), it does not invent a third dataset. Per issue #12's ticket
// text ("Thistledown / existing fictional fixtures only"), Thistledown is
// listed first; the repo's own individuals/+sources/ tree (currently just
// the I0001 placeholder — see individuals/I0001-example-person.md) is the
// public template's own data, not the later private family repo (W5).
export const BOOKS: BookConfig[] = [
  {
    slug: 'thistledown',
    title: 'Thistledown (wave W1–W3 fixture tree)',
    individualsDir: path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'individuals'),
    sourcesDir: path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'sources'),
    description:
      'Synthetic fixture people (Cornelius, Wilhelmina, and Rosalind Thistledown — ' +
      'I9001-I9003), reused verbatim from the wave W1/W2/W3 fixtures. Not real people.',
    diagram: {
      md: path.join(ROOT, 'tree', 'diagrams', 'thistledown.md'),
    },
  },
  {
    slug: 'wiki',
    title: "This template's own individuals/ + sources/",
    individualsDir: path.join(ROOT, 'individuals'),
    sourcesDir: path.join(ROOT, 'sources'),
    description:
      "This repository's real individuals/ + sources/ Markdown tree — currently just the " +
      'I0001 placeholder. The private family book is a later, separate repository (wave W5).',
    diagram: {
      md: path.join(ROOT, 'tree', 'diagrams', 'wiki-tree.md'),
    },
  },
];

export function findBook(slug: string): BookConfig | undefined {
  return BOOKS.find((b) => b.slug === slug);
}
