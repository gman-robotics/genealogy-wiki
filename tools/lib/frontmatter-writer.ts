/*
 * The only place in this repository that writes to `individuals/*.md` /
 * `sources/*.md` (or any other book's equivalent Markdown tree). Every W7
 * verb tool (attach-evidence, correct-field, resolve-identity) goes through
 * this module, per this wave's "writes go through the tools" lock — there
 * is deliberately no other write path.
 *
 * Reuses `scripts/markdown-tree.js`'s `parseFrontmatter` (the same
 * hand-rolled YAML-frontmatter reader wave W3/W4/W6 already share) for
 * *reading* — this module adds the write half that markdown-tree.js
 * intentionally does not have (see that file's own header comment on why
 * it stays read-only for wave W6's sake). Nothing under `server/` ever
 * imports from here, and this file never imports from `server/`.
 */

import fs from 'node:fs';
import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const markdownTree = require(path.join(__dirname, '..', '..', 'scripts', 'markdown-tree.js'));

export type FieldType = 'string' | 'enum' | 'date' | 'boolean' | 'list';

export interface ParsedMarkdownFile {
  filePath: string;
  raw: string;
  data: Record<string, unknown>;
  body: string;
}

export function readMarkdownFile(filePath: string): ParsedMarkdownFile {
  const raw = fs.readFileSync(filePath, 'utf8');
  const { data, body } = markdownTree.parseFrontmatter(raw, filePath);
  return { filePath, raw, data, body };
}

export function asList(value: unknown): string[] {
  return markdownTree.asList(value) as string[];
}

export function isLivingTrue(value: unknown): boolean {
  return markdownTree.isLivingTrue(value) as boolean;
}

// Matches the exact shape `scripts/markdown-tree.js`'s `parseFrontmatter`
// requires: a leading `---` fence, a YAML block, a closing `---` fence,
// then the body. Captures the two fences verbatim (group 1 / group 3) so
// rewrites can splice a modified YAML block or body back in without
// reformatting anything this module isn't deliberately changing.
const FRONTMATTER_RE = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n?)([\s\S]*)$/;

function splitFrontmatter(raw: string, filePath: string): { open: string; yaml: string; close: string; body: string } {
  const m = FRONTMATTER_RE.exec(raw);
  if (!m) {
    throw new Error(`${filePath}: missing YAML frontmatter (expected a leading "---" ... "---" block).`);
  }
  const [, open, yaml, close, body] = m;
  return { open, yaml, close, body };
}

function needsQuoting(value: string): boolean {
  if (value === '') return true;
  return /[:#,\[\]{}"]/.test(value) || /^\s|\s$/.test(value);
}

/**
 * Renders a single frontmatter value per `agent/schema.md`'s existing
 * conventions: free-text/string fields are always double-quoted (matching
 * every `name:`/`birth_place:`/`repository:` example in schema.md and the
 * Thistledown fixtures), enum-like tokens (`gender`, `confidence`,
 * `research_status`, `type`, `quality`) and dates are bare/unquoted, lists
 * are a single inline `[a, b]` line (never the block `- item` form, even
 * if the field was originally written that way — see
 * `replaceFrontmatterField` below), and booleans are the bare `true`/
 * `false` token.
 */
export function serializeFieldValue(type: FieldType, value: unknown): string {
  switch (type) {
    case 'list': {
      const items = Array.isArray(value) ? value.map(String) : asList(value);
      return `[${items.join(', ')}]`;
    }
    case 'boolean':
      return value ? 'true' : 'false';
    case 'date': {
      const str = value === null || value === undefined ? '' : String(value);
      return needsQuoting(str) && str !== '' ? `"${str.replace(/"/g, '\\"')}"` : str;
    }
    case 'enum': {
      const str = value === null || value === undefined ? '' : String(value);
      return str;
    }
    case 'string':
    default: {
      const str = value === null || value === undefined ? '' : String(value);
      return `"${str.replace(/"/g, '\\"')}"`;
    }
  }
}

/**
 * Replaces exactly one `key: ...` line inside a YAML frontmatter block
 * (given as an array of its raw lines), consuming any indented `- item`
 * block-list continuation lines that belonged to it (the same shape
 * `scripts/markdown-tree.js`'s parser accepts on read). Throws if the key
 * is not present at all — this module never *adds* a field that wasn't
 * already declared in `agent/schema.md`'s frontmatter, only corrects one
 * that exists.
 */
export function replaceFrontmatterFieldInYaml(yamlLines: string[], field: string, newLineValue: string): string[] {
  const out: string[] = [];
  let found = false;
  for (let i = 0; i < yamlLines.length; i++) {
    const line = yamlLines[i];
    if (found) {
      out.push(line);
      continue;
    }
    const m = /^([A-Za-z0-9_]+):\s?(.*)$/.exec(line);
    if (!m || m[1] !== field) {
      out.push(line);
      continue;
    }
    found = true;
    out.push(`${field}: ${newLineValue}`);
    if (m[2].trim() === '') {
      let j = i + 1;
      while (j < yamlLines.length && /^\s+-\s?/.test(yamlLines[j])) j++;
      i = j - 1;
    }
  }
  if (!found) {
    throw new Error(`field "${field}" was not found in this file's frontmatter block.`);
  }
  return out;
}

export interface FieldUpdateResult {
  filePath: string;
  field: string;
  previousValue: unknown;
}

/**
 * Reads `filePath`, replaces its `field:` frontmatter line with
 * `newValue` (serialized per `fieldType`), and writes the file back in
 * one pass. Returns the pre-write value of `field` so callers (e.g.
 * correct-field's CAS check) can report exactly what changed.
 */
export function updateFrontmatterField(
  filePath: string,
  field: string,
  fieldType: FieldType,
  newValue: unknown
): FieldUpdateResult {
  const { raw, data } = readMarkdownFile(filePath);
  const previousValue = data[field];
  const { open, yaml, close, body } = splitFrontmatter(raw, filePath);
  const newLines = replaceFrontmatterFieldInYaml(yaml.split(/\r?\n/), field, serializeFieldValue(fieldType, newValue));
  fs.writeFileSync(filePath, `${open}${newLines.join('\n')}${close}${body}`);
  return { filePath, field, previousValue };
}

/**
 * Appends one Markdown bullet line to the named `## Section` in a file's
 * body (creating the section at the end of the body if it does not exist
 * yet), preserving every other section untouched. Used to record a new
 * source citation under "## Sources & Evidence" or a proposed/applied/
 * merged conclusion under "## Research Notes" (`agent/schema.md`'s
 * documented individual body sections) without disturbing the frontmatter
 * or any other prose.
 */
export function appendToBodySection(filePath: string, sectionHeading: string, lineToAppend: string): void {
  const raw = fs.readFileSync(filePath, 'utf8');
  const { open, yaml, close, body } = splitFrontmatter(raw, filePath);

  const headingRe = new RegExp(`^## ${sectionHeading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm');
  const headingMatch = headingRe.exec(body);

  let newBody: string;
  if (headingMatch) {
    const insertAt = (headingMatch.index ?? 0) + headingMatch[0].length;
    const rest = body.slice(insertAt);
    const nextHeadingMatch = /\n##[ \t]/.exec(rest);
    const sectionEnd = nextHeadingMatch ? insertAt + (nextHeadingMatch.index ?? 0) : body.length;
    const before = body.slice(0, sectionEnd);
    const after = body.slice(sectionEnd);
    const sep = before.endsWith('\n') ? '' : '\n';
    newBody = `${before}${sep}${lineToAppend}\n${after}`;
  } else {
    const sep = body.endsWith('\n') ? '' : '\n';
    newBody = `${body}${sep}\n## ${sectionHeading}\n\n${lineToAppend}\n`;
  }

  fs.writeFileSync(filePath, `${open}${yaml}${close}${newBody}`);
}

/**
 * Lists the `*.md` files in `dir` whose frontmatter `id:` equals `id`.
 * Zero matches means "no such person/source"; more than one means the
 * book has a duplicate id on disk, which every W7 tool treats as an
 * ambiguity to refuse rather than a "pick the first one" guess.
 */
export function findFilesById(dir: string, id: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .filter((f) => readMarkdownFile(path.join(dir, f)).data.id === id)
    .map((f) => path.join(dir, f))
    .sort();
}
