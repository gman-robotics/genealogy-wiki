#!/usr/bin/env bun
/*
 * Single CLI entrypoint for wave W7's three verb tools (issue #14). Not a
 * web form — this is the "CLI or a small TS/Bun module invoked from
 * tests" the ticket asks for; there is no HTTP route anywhere in this
 * repository that calls into `tools/`, and wave W6's read-only server
 * (`server/`) is untouched by this wave.
 *
 * Usage:
 *   bun run tools/cli.ts attach-evidence   --title "..." --type church \
 *     --quality primary --confidence high (--source-url URL | --source-file PATH) \
 *     [--person I9002] [--date ...] [--place ...] [--repository ...] \
 *     [--conclusion-field birth --conclusion-value 1803-05-01] [--propose]
 *
 *   bun run tools/cli.ts correct-field     --person I9003 --field death_place \
 *     --old "Farview, Fiction County, Elsewhere" --new "Newview, Fiction County, Elsewhere"
 *
 *   bun run tools/cli.ts resolve-identity  --id-a I9001 --id-b I9002 [--pick I9001]
 *
 * All three default to operating on the Thistledown fixture book
 * (`tree/fixtures/thistledown-markdown/`) — this wave's ticket scopes the
 * tools to "Thistledown / fictional only" — override with
 * `--individuals-dir`/`--sources-dir` for anything else (e.g. tests use a
 * throwaway tmp copy so `bun test tools` never mutates the committed
 * fixtures).
 */

import path from 'node:path';
import { attachEvidence, type SourceType, type SourceQuality, type ConfidenceTier } from './attach-evidence';
import { correctField } from './correct-field';
import { resolveIdentity } from './resolve-identity';
import { ToolRefusalError } from './lib/errors';

const ROOT = path.join(__dirname, '..');
const DEFAULT_INDIVIDUALS_DIR = path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'individuals');
const DEFAULT_SOURCES_DIR = path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'sources');

function parseFlags(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = 'true';
    }
  }
  return out;
}

function printUsageAndExit(): never {
  console.error(
    'Usage: bun run tools/cli.ts <attach-evidence|correct-field|resolve-identity> [--flags...]\n' +
      'See tools/README.md for the full flag list of each verb.'
  );
  process.exit(1);
}

function run(): number {
  const [command, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  const individualsDir = flags['individuals-dir'] || DEFAULT_INDIVIDUALS_DIR;
  const sourcesDir = flags['sources-dir'] || DEFAULT_SOURCES_DIR;

  if (command === 'attach-evidence') {
    const result = attachEvidence({
      individualsDir,
      sourcesDir,
      personId: flags['person'],
      title: flags['title'] || '',
      type: (flags['type'] || 'other') as SourceType,
      quality: (flags['quality'] || 'tertiary') as SourceQuality,
      confidence: (flags['confidence'] || 'low') as ConfidenceTier,
      date: flags['date'],
      place: flags['place'],
      repository: flags['repository'],
      sourceUrl: flags['source-url'],
      sourceFile: flags['source-file'],
      conclusionField: flags['conclusion-field'],
      conclusionValue: flags['conclusion-value'],
      forcePropose: flags['propose'] === 'true',
    });
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }

  if (command === 'correct-field') {
    const result = correctField({
      individualsDir,
      personId: flags['person'] || '',
      field: flags['field'] || '',
      oldValue: flags['old'] ?? '',
      newValue: flags['new'] ?? '',
    });
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }

  if (command === 'resolve-identity') {
    const result = resolveIdentity({
      individualsDir,
      idA: flags['id-a'] || '',
      idB: flags['id-b'] || '',
      pick: flags['pick'],
    });
    console.log(JSON.stringify(result, null, 2));
    // A distinct, non-zero-but-not-error exit code for "ask": nothing
    // failed, but nothing was written either, and a decision is still
    // required — a caller/script that only checks `=== 0` never mistakes
    // this for a completed merge.
    return result.status === 'ask' ? 2 : 0;
  }

  return printUsageAndExit();
}

if (import.meta.main) {
  try {
    process.exit(run());
  } catch (err) {
    if (err instanceof ToolRefusalError) {
      console.error(`REFUSED: ${err.message}`);
      process.exit(1);
    }
    console.error(err instanceof Error ? err.stack || err.message : String(err));
    process.exit(1);
  }
}
