/*
 * Verb 3 of wave W7 (issue #14): resolve identity.
 *
 * Input: two individual ids that might be the same real person. Without
 * an explicit `pick`, this tool writes nothing at all and returns an
 * `{ status: 'ask' }` side-by-side comparison of both records — "ask
 * which" is the default, not a merge. A merge only happens when the
 * caller passes `pick` equal to exactly one of the two ids (an explicit
 * human/agent decision, never inferred); passing neither id, or omitting
 * it, refuses rather than guessing — this is the "no silent merge" lock.
 *
 * The merge itself is deliberately conservative and non-destructive:
 *   - The losing id's `sources:` are unioned onto the winner (deduped);
 *     nothing else in the winner's frontmatter is touched, and no new
 *     schema field is invented to record "merged_into" (agent/schema.md
 *     is not extended by this wave).
 *   - Neither file is ever deleted (this repo's rule: never delete
 *     without explicit instruction) — the loser's file stays on disk,
 *     with a dated Research Notes line pointing at the winner as
 *     authoritative, and the winner gets the matching note pointing at
 *     what it absorbed.
 */

import { findFilesById, readMarkdownFile, updateFrontmatterField, appendToBodySection, asList, isLivingTrue } from './lib/frontmatter-writer';
import { todayIso } from './lib/dates';
import { ToolRefusalError } from './lib/errors';

export interface ResolveIdentityInput {
  individualsDir: string;
  idA: string;
  idB: string;
  pick?: string;
}

export interface IdentityComparison {
  idA: string;
  idB: string;
  fields: Record<string, { a: unknown; b: unknown }>;
}

export interface ResolveIdentityAskResult {
  status: 'ask';
  comparison: IdentityComparison;
}

export interface ResolveIdentityMergedResult {
  status: 'merged';
  winnerId: string;
  loserId: string;
  winnerFilePath: string;
  loserFilePath: string;
  mergedSources: string[];
}

export type ResolveIdentityResult = ResolveIdentityAskResult | ResolveIdentityMergedResult;

const COMPARISON_FIELDS = [
  'name',
  'birth',
  'birth_place',
  'death',
  'death_place',
  'confidence',
  'research_status',
  'sources',
];

function findOneIndividualFile(dir: string, id: string): string {
  const matches = findFilesById(dir, id);
  if (matches.length === 0) {
    throw new ToolRefusalError(`no individual with id "${id}" found under ${dir}.`);
  }
  if (matches.length > 1) {
    throw new ToolRefusalError(`ambiguous: ${matches.length} files claim id "${id}" under ${dir}.`);
  }
  return matches[0];
}

export function resolveIdentity(input: ResolveIdentityInput): ResolveIdentityResult {
  const { individualsDir, idA, idB, pick } = input;

  if (idA === idB) {
    throw new ToolRefusalError('idA and idB must be two different individual ids.');
  }

  const filePathA = findOneIndividualFile(individualsDir, idA);
  const filePathB = findOneIndividualFile(individualsDir, idB);
  const { data: dataA } = readMarkdownFile(filePathA);
  const { data: dataB } = readMarkdownFile(filePathB);

  if (isLivingTrue(dataA.living) || isLivingTrue(dataB.living)) {
    throw new ToolRefusalError(
      'refusing to resolve identity involving a living: true individual (agent/conventions.md "Living Persons").'
    );
  }

  if (!pick) {
    const fields: IdentityComparison['fields'] = {};
    for (const f of COMPARISON_FIELDS) fields[f] = { a: dataA[f], b: dataB[f] };
    return { status: 'ask', comparison: { idA, idB, fields } };
  }

  if (pick !== idA && pick !== idB) {
    throw new ToolRefusalError(
      `refusing silent merge: --pick "${pick}" must be exactly one of "${idA}" or "${idB}" — an explicit pick ` +
        'is required, this tool never infers a winner.'
    );
  }

  const winnerId = pick;
  const loserId = pick === idA ? idB : idA;
  const winnerFilePath = pick === idA ? filePathA : filePathB;
  const loserFilePath = pick === idA ? filePathB : filePathA;
  const winnerData = pick === idA ? dataA : dataB;
  const loserData = pick === idA ? dataB : dataA;

  const winnerSources = asList(winnerData.sources);
  const loserSources = asList(loserData.sources);
  const mergedSources = Array.from(new Set([...winnerSources, ...loserSources]));
  const today = todayIso();

  if (mergedSources.length !== winnerSources.length) {
    updateFrontmatterField(winnerFilePath, 'sources', 'list', mergedSources);
  }
  updateFrontmatterField(winnerFilePath, 'updated', 'date', today);
  appendToBodySection(
    winnerFilePath,
    'Research Notes',
    `- RESOLVED IDENTITY ${today}: absorbed [[${loserId}]] into this record via tools/resolve-identity.ts ` +
      `(explicit pick=${winnerId}; no silent merge). Sources carried over from ${loserId}: ` +
      `${loserSources.length ? loserSources.join(', ') : '(none)'}.`
  );

  updateFrontmatterField(loserFilePath, 'updated', 'date', today);
  appendToBodySection(
    loserFilePath,
    'Research Notes',
    `- RESOLVED IDENTITY ${today}: merged into [[${winnerId}]] via tools/resolve-identity.ts (explicit ` +
      `pick=${winnerId}). This record is kept on disk (never deleted without explicit instruction) — treat ` +
      `[[${winnerId}]] as the authoritative record going forward.`
  );

  return { status: 'merged', winnerId, loserId, winnerFilePath, loserFilePath, mergedSources };
}
