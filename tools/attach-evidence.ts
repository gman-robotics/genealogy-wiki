/*
 * Verb 1 of wave W7 (issue #14): attach evidence.
 *
 * Input: a source (a local file path or a URL) plus the citation fields
 * `agent/schema.md`'s `sources/*.md` frontmatter requires, and an
 * optional person id + proposed field/value. The tool — never the
 * caller directly — writes the citation:
 *   - Creates a brand-new `sources/Sxxxx-*.md` file (never overwrites an
 *     existing source id).
 *   - If `--source-file` is given, the file's *content is never copied
 *     into the repository* — only its basename, byte length, and a
 *     SHA-256 hash are recorded, so citing a document can never become
 *     "paste a chunk of a copyrighted work" (agent/standards/gps.md's
 *     explicit Evidence Explained / Genealogy Standards constraint,
 *     issue #6). If `--source-url` is given, it must resolve to a plain
 *     `http(s)` URL and must not be a FamilySearch/Ancestry/Find a Grave
 *     host (this wave's "no sync" lock).
 *   - If a person id is given, cites the new source on that person
 *     (`sources:` frontmatter + a "## Sources & Evidence" body line) —
 *     refusing if the person does not exist or is `living: true`.
 *   - If a conclusion (`--conclusion-field`/`--conclusion-value`) is
 *     given, it is either **applied** (written directly to that
 *     person's frontmatter field) or **proposed** (left as a dated,
 *     unapplied note under "## Research Notes", never silently
 *     discarded — BCG GPS element 4) depending on a deterministic rule:
 *     apply only when the source is `primary` quality with `high`/
 *     `medium` confidence AND the field is currently empty; otherwise
 *     (secondary/tertiary/derivative, low/speculative confidence, an
 *     existing conflicting value, or an explicit `--propose` override)
 *     it is proposed, not applied. The user never types a fact value
 *     straight into a person's frontmatter through this tool — every
 *     write is mediated by this apply/propose decision and always cites
 *     the source that justified it.
 *
 * All-or-nothing, refused before any write happens, when:
 *   - `--type`/`--quality`/`--confidence` is not one of `agent/schema.md`'s
 *     declared enum values (a typo'd or invented token is never written
 *     into a new source file).
 *   - `--conclusion-field` is `living` (protected — see
 *     `lib/individual-fields.ts`), immutable (`id`), unknown, or is a
 *     real, known individual field that is simply *absent* from this
 *     specific person's frontmatter block (an optional
 *     `agent/schema.md` field, like `occupation`, that this file never
 *     declared) — this last case is checked before the new source file
 *     is created, so an absent optional field can never leave behind a
 *     citation that then silently fails to apply or propose its
 *     conclusion.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  findFilesById,
  readMarkdownFile,
  updateFrontmatterField,
  appendToBodySection,
  asList,
  isLivingTrue,
} from './lib/frontmatter-writer';
import {
  INDIVIDUAL_FIELD_TYPES,
  IMMUTABLE_INDIVIDUAL_FIELDS,
  PROTECTED_INDIVIDUAL_FIELDS,
} from './lib/individual-fields';
import { isDisallowedExternalHost, parseAbsoluteHttpUrl } from './lib/disallowed-hosts';
import { nextIdInDir } from './lib/ids';
import { todayIso } from './lib/dates';
import { ToolRefusalError } from './lib/errors';

export type SourceType =
  | 'census'
  | 'vital'
  | 'church'
  | 'newspaper'
  | 'probate'
  | 'military'
  | 'immigration'
  | 'book'
  | 'dna'
  | 'other';
export type SourceQuality = 'primary' | 'secondary' | 'tertiary' | 'derivative';
export type ConfidenceTier = 'high' | 'medium' | 'low' | 'speculative';

// Runtime membership checks for the three enum-shaped inputs, matching
// agent/schema.md's source frontmatter comment columns exactly.
// `tools/cli.ts` only has TypeScript's compile-time `as SourceType` etc.
// on its raw `--type`/`--quality`/`--confidence` argv strings, which is
// erased at runtime — without this check, a typo'd or garbage CLI flag
// (e.g. `--quality extremely-sure`) would be written verbatim into a new
// `sources/*.md` file. Checked here (the shared library function both the
// CLI and every test call), not only in `cli.ts`, so no caller can bypass
// it.
export const VALID_SOURCE_TYPES: readonly SourceType[] = [
  'census',
  'vital',
  'church',
  'newspaper',
  'probate',
  'military',
  'immigration',
  'book',
  'dna',
  'other',
];
export const VALID_SOURCE_QUALITIES: readonly SourceQuality[] = ['primary', 'secondary', 'tertiary', 'derivative'];
export const VALID_CONFIDENCE_TIERS: readonly ConfidenceTier[] = ['high', 'medium', 'low', 'speculative'];

export interface AttachEvidenceInput {
  individualsDir: string;
  sourcesDir: string;
  personId?: string;
  title: string;
  type: SourceType;
  quality: SourceQuality;
  confidence: ConfidenceTier;
  date?: string;
  place?: string;
  repository?: string;
  sourceUrl?: string;
  sourceFile?: string;
  conclusionField?: string;
  conclusionValue?: string;
  forcePropose?: boolean;
}

export interface ConclusionResult {
  field: string;
  value: string;
  applied: boolean;
  proposed: boolean;
  reason: string;
}

export interface AttachEvidenceResult {
  sourceId: string;
  sourceFilePath: string;
  personId?: string;
  personFilePath?: string;
  conclusion?: ConclusionResult;
}

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'source';
}

function findIndividualFile(dir: string, personId: string): string {
  const matches = findFilesById(dir, personId);
  if (matches.length === 0) {
    throw new ToolRefusalError(`no individual with id "${personId}" found under ${dir}.`);
  }
  if (matches.length > 1) {
    throw new ToolRefusalError(`ambiguous: ${matches.length} files claim id "${personId}" under ${dir}.`);
  }
  return matches[0];
}

interface SourceRef {
  url: string;
  repository: string;
  citationNote: string;
}

function describeSourceRef(input: AttachEvidenceInput): SourceRef {
  if (input.sourceUrl && input.sourceFile) {
    throw new ToolRefusalError('provide either --source-url or --source-file, not both.');
  }
  if (input.sourceUrl) {
    const parsed = parseAbsoluteHttpUrl(input.sourceUrl);
    if (!parsed) {
      throw new ToolRefusalError(`--source-url "${input.sourceUrl}" is not a valid http(s) URL.`);
    }
    if (isDisallowedExternalHost(input.sourceUrl)) {
      throw new ToolRefusalError(
        `refusing to attach evidence from "${parsed.hostname}": FamilySearch/Ancestry/Find a Grave sync is ` +
          'locked out of this wave (issue #14).'
      );
    }
    return {
      url: input.sourceUrl,
      repository: input.repository || '',
      citationNote:
        `Cited from ${input.sourceUrl} (BCG GPS element 2 — complete, accurate citation; see ` +
        'agent/standards/gps.md). No page text is copied into this file.',
    };
  }
  if (input.sourceFile) {
    const resolved = path.resolve(input.sourceFile);
    if (!fs.existsSync(resolved)) {
      throw new ToolRefusalError(`--source-file "${input.sourceFile}" does not exist.`);
    }
    const bytes = fs.readFileSync(resolved);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    return {
      url: '',
      repository: input.repository || `Local file: ${path.basename(resolved)}`,
      citationNote:
        `Cited from local file "${path.basename(resolved)}" (${bytes.length} bytes, sha256:${sha256}). ` +
        'Referenced by name and hash only — this tool never copies a source file\'s content into the ' +
        'repository, so citing a document can never become pasting Evidence Explained or another ' +
        'copyrighted work (agent/standards/gps.md, issue #6).',
    };
  }
  throw new ToolRefusalError('attach-evidence requires either --source-url or --source-file.');
}

function conclusionEligibleToApply(quality: SourceQuality, confidence: ConfidenceTier, existing: unknown): boolean {
  const strongSource = quality === 'primary' && (confidence === 'high' || confidence === 'medium');
  const existingStr = existing === null || existing === undefined ? '' : String(existing);
  return strongSource && existingStr === '';
}

export function attachEvidence(input: AttachEvidenceInput): AttachEvidenceResult {
  if (!input.title || !input.title.trim()) {
    throw new ToolRefusalError('attach-evidence requires --title.');
  }
  if (!VALID_SOURCE_TYPES.includes(input.type)) {
    throw new ToolRefusalError(
      `--type "${input.type}" is not one of agent/schema.md's source types (${VALID_SOURCE_TYPES.join(', ')}).`
    );
  }
  if (!VALID_SOURCE_QUALITIES.includes(input.quality)) {
    throw new ToolRefusalError(
      `--quality "${input.quality}" is not one of agent/schema.md's source qualities (${VALID_SOURCE_QUALITIES.join(', ')}).`
    );
  }
  if (!VALID_CONFIDENCE_TIERS.includes(input.confidence)) {
    throw new ToolRefusalError(
      `--confidence "${input.confidence}" is not one of agent/schema.md's confidence tiers (${VALID_CONFIDENCE_TIERS.join(', ')}).`
    );
  }
  const ref = describeSourceRef(input);

  let personFilePath: string | undefined;
  let personData: Record<string, unknown> | undefined;
  if (input.personId) {
    personFilePath = findIndividualFile(input.individualsDir, input.personId);
    const { data } = readMarkdownFile(personFilePath);
    if (isLivingTrue(data.living)) {
      throw new ToolRefusalError(
        `refusing to attach evidence to "${input.personId}": marked living: true (agent/conventions.md "Living Persons").`
      );
    }
    personData = data;
  }

  if (input.conclusionField) {
    if (!personFilePath || !personData) {
      throw new ToolRefusalError('a --conclusion-field requires --person (a conclusion must be about someone).');
    }
    if (IMMUTABLE_INDIVIDUAL_FIELDS.has(input.conclusionField)) {
      throw new ToolRefusalError(`refusing a conclusion for immutable field "${input.conclusionField}".`);
    }
    if (PROTECTED_INDIVIDUAL_FIELDS.has(input.conclusionField)) {
      throw new ToolRefusalError(
        `refusing a conclusion for "${input.conclusionField}" — living-status is a protected flag, not a ` +
          'proposable/applicable fact, from this verb (agent/conventions.md "Living Persons").'
      );
    }
    if (!INDIVIDUAL_FIELD_TYPES[input.conclusionField]) {
      throw new ToolRefusalError(`refusing a conclusion for unknown field "${input.conclusionField}".`);
    }
    if (input.conclusionValue === undefined) {
      throw new ToolRefusalError('--conclusion-field requires --conclusion-value.');
    }
    // The field must already be a declared key in *this* file's
    // frontmatter block — `agent/schema.md`'s "Optional but Recommended"
    // fields (occupation, baptism, ...) are not present on every
    // individual, and `frontmatter-writer.ts`'s `replaceFrontmatterFieldInYaml`
    // only ever replaces an existing `key: ...` line, never adds one. Refusing
    // here, before the source file (or any person-file write) happens,
    // is what makes an absent optional field an all-or-nothing refusal
    // instead of a partial write: a new source citing nothing, or a
    // person's `sources:` gaining an entry for a conclusion that then
    // silently never got applied or proposed.
    if (!(input.conclusionField in personData)) {
      throw new ToolRefusalError(
        `refusing a conclusion for "${input.conclusionField}" on "${input.personId}": that field is not present ` +
          `in this file's frontmatter block (it is one of agent/schema.md's optional fields, and this ` +
          'individual\'s file does not declare it) — add the field to the file first, then retry. Nothing was ' +
          'written.'
      );
    }
  }

  const sourceId = nextIdInDir(input.sourcesDir, 'S');
  const slug = slugify(input.title);
  const sourceFilePath = path.join(input.sourcesDir, `${sourceId}-${slug}.md`);
  const today = todayIso();
  const peopleList = input.personId ? [input.personId] : [];

  const frontmatter = [
    '---',
    `id: ${sourceId}`,
    `title: "${input.title.replace(/"/g, '\\"')}"`,
    `type: ${input.type}`,
    `date: ${input.date || ''}`,
    `place: "${(input.place || '').replace(/"/g, '\\"')}"`,
    `repository: "${ref.repository.replace(/"/g, '\\"')}"`,
    `url: "${ref.url.replace(/"/g, '\\"')}"`,
    `quality: ${input.quality}`,
    `confidence: ${input.confidence}`,
    `people: [${peopleList.join(', ')}]`,
    `created: ${today}`,
    `updated: ${today}`,
    '---',
    '',
  ].join('\n');

  const body = [
    `# ${input.title} (${sourceId})`,
    '',
    '## Citation',
    '',
    ref.citationNote,
    '',
    '## Key Facts Extracted',
    '',
    input.conclusionField
      ? `- Proposed fact: ${input.conclusionField} = ${input.conclusionValue} (see the cited individual's ` +
        'Research Notes for whether this was applied or only proposed).'
      : '- (none recorded by this tool)',
    '',
    '## Analysis & Limitations',
    '',
    `- Attached via tools/attach-evidence.ts on ${today}. Cite-only per BCG GPS — no Evidence Explained (or ` +
      'other copyrighted) text is ever pasted into this repository (agent/standards/gps.md, issue #6).',
    '',
  ].join('\n');

  fs.writeFileSync(sourceFilePath, frontmatter + body);

  let conclusion: ConclusionResult | undefined;

  if (personFilePath) {
    const before = readMarkdownFile(personFilePath);
    const existingSources = asList(before.data.sources);
    if (!existingSources.includes(sourceId)) {
      updateFrontmatterField(personFilePath, 'sources', 'list', [...existingSources, sourceId]);
    }
    appendToBodySection(personFilePath, 'Sources & Evidence', `- [[${sourceId}]] — ${input.title}`);

    if (input.conclusionField && input.conclusionValue !== undefined) {
      const fieldType = INDIVIDUAL_FIELD_TYPES[input.conclusionField];
      const existingValue = readMarkdownFile(personFilePath).data[input.conclusionField];
      const eligible = !input.forcePropose && conclusionEligibleToApply(input.quality, input.confidence, existingValue);

      if (eligible) {
        const parsedValue =
          fieldType === 'list'
            ? input.conclusionValue
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : fieldType === 'boolean'
              ? input.conclusionValue === 'true'
              : input.conclusionValue;
        updateFrontmatterField(personFilePath, input.conclusionField, fieldType, parsedValue);
        appendToBodySection(
          personFilePath,
          'Research Notes',
          `- APPLIED ${today}: ${input.conclusionField} = ${input.conclusionValue}, from [[${sourceId}]] ` +
            `(${input.quality}/${input.confidence}) via tools/attach-evidence.ts.`
        );
        conclusion = {
          field: input.conclusionField,
          value: input.conclusionValue,
          applied: true,
          proposed: false,
          reason: 'primary-quality source with high/medium confidence, and the field was previously empty',
        };
      } else {
        const existingStr = existingValue === null || existingValue === undefined ? '(empty)' : String(existingValue);
        appendToBodySection(
          personFilePath,
          'Research Notes',
          `- PROPOSED ${today} (not applied): ${input.conclusionField} = ${input.conclusionValue}, from ` +
            `[[${sourceId}]] (${input.quality}/${input.confidence}). Current value: ${existingStr}. Requires ` +
            'explicit confirmation via the correct-field tool before this is applied (BCG GPS element 4 — ' +
            'resolve conflicting evidence explicitly, never silently; agent/standards/gps.md).'
        );
        conclusion = {
          field: input.conclusionField,
          value: input.conclusionValue,
          applied: false,
          proposed: true,
          reason: input.forcePropose
            ? '--propose forced by caller'
            : `evidence not strong enough to auto-apply (quality=${input.quality}, confidence=${input.confidence}, ` +
              `existing value="${existingStr}")`,
        };
      }
    }

    updateFrontmatterField(personFilePath, 'updated', 'date', today);
  }

  return {
    sourceId,
    sourceFilePath,
    personId: input.personId,
    personFilePath,
    conclusion,
  };
}
