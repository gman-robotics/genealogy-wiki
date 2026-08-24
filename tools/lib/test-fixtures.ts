/*
 * Shared test-only helper: copies the wave W1-W3 Thistledown Markdown
 * fixtures (tree/fixtures/thistledown-markdown/) into a throwaway tmp
 * directory so every W7 tool test can prove real writes happen without
 * ever mutating the committed fixtures `bun test tools` runs against.
 * Not itself a `*.test.ts` file, so bun's test runner does not try to
 * execute it directly.
 */

import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.join(__dirname, '..', '..');
export const FIXTURE_INDIVIDUALS_DIR = path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'individuals');
export const FIXTURE_SOURCES_DIR = path.join(ROOT, 'tree', 'fixtures', 'thistledown-markdown', 'sources');

export interface TmpBook {
  tmpDir: string;
  individualsDir: string;
  sourcesDir: string;
}

export function setupTmpThistledownCopy(): TmpBook {
  const tmpDir = fs.mkdtempSync(path.join(ROOT, '.tmp-w7-test-'));
  const individualsDir = path.join(tmpDir, 'individuals');
  const sourcesDir = path.join(tmpDir, 'sources');
  fs.cpSync(FIXTURE_INDIVIDUALS_DIR, individualsDir, { recursive: true });
  fs.cpSync(FIXTURE_SOURCES_DIR, sourcesDir, { recursive: true });
  return { tmpDir, individualsDir, sourcesDir };
}

export function teardownTmpBook(book: TmpBook): void {
  fs.rmSync(book.tmpDir, { recursive: true, force: true });
}

export function hashTree(dir: string): string {
  const crypto = require('node:crypto');
  if (!fs.existsSync(dir)) return 'missing';
  const files = fs.readdirSync(dir).sort();
  const hash = crypto.createHash('sha256');
  for (const f of files) {
    hash.update(f);
    hash.update(fs.readFileSync(path.join(dir, f)));
  }
  return hash.digest('hex');
}
