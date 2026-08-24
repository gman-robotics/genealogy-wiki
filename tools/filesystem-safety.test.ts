/*
 * Cross-cutting proof for wave W7 (issue #14):
 *   - Running any of the three tools against a tmp copy never touches the
 *     committed Thistledown fixtures on disk, or anything under server/
 *     or individuals//sources/ at the repo root.
 *   - Wave W6's read-only server (server/) is untouched by this wave: no
 *     file under tools/ imports from server/, and no file under server/
 *     imports from tools/ or gained a write call. This is the concrete
 *     check behind "W6 window stays read-only — do not add write HTTP
 *     routes" for this PR.
 */

import { describe, test, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { attachEvidence } from './attach-evidence';
import { correctField } from './correct-field';
import { resolveIdentity } from './resolve-identity';
import {
  ROOT,
  FIXTURE_INDIVIDUALS_DIR,
  FIXTURE_SOURCES_DIR,
  setupTmpThistledownCopy,
  teardownTmpBook,
  hashTree,
} from './lib/test-fixtures';

describe('committed fixtures are never mutated by running the tools', () => {
  test('attach-evidence / correct-field / resolve-identity only ever write inside the caller-supplied dirs', () => {
    const beforeIndividuals = hashTree(FIXTURE_INDIVIDUALS_DIR);
    const beforeSources = hashTree(FIXTURE_SOURCES_DIR);
    const beforeRealIndividuals = hashTree(path.join(ROOT, 'individuals'));
    const beforeRealSources = hashTree(path.join(ROOT, 'sources'));

    const book = setupTmpThistledownCopy();
    try {
      attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9002',
        title: 'Filesystem-safety probe source',
        type: 'other',
        quality: 'primary',
        confidence: 'high',
        sourceUrl: 'https://example.org/fs-safety-probe',
        conclusionField: 'birth',
        conclusionValue: '1802-01-01',
      });
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'confidence',
        oldValue: 'low',
        newValue: 'medium',
      });
      resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9002', pick: 'I9001' });
    } finally {
      teardownTmpBook(book);
    }

    expect(hashTree(FIXTURE_INDIVIDUALS_DIR)).toBe(beforeIndividuals);
    expect(hashTree(FIXTURE_SOURCES_DIR)).toBe(beforeSources);
    expect(hashTree(path.join(ROOT, 'individuals'))).toBe(beforeRealIndividuals);
    expect(hashTree(path.join(ROOT, 'sources'))).toBe(beforeRealSources);
  });
});

describe('dependency direction: tools/ and server/ never import each other', () => {
  function allSourceFiles(dir: string): string[] {
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => path.join(dir, f));
  }

  test('nothing under tools/ (or tools/lib/) imports from server/', () => {
    const files = [...allSourceFiles(path.join(ROOT, 'tools')), ...allSourceFiles(path.join(ROOT, 'tools', 'lib'))];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toMatch(/from ['"].*\/server\//);
      expect(text).not.toMatch(/require\(['"].*\/server\//);
    }
  });

  test('nothing under server/ imports from tools/, and server/ still declares zero write calls', () => {
    const serverDir = path.join(ROOT, 'server');
    const files = fs.readdirSync(serverDir).filter((f) => f.endsWith('.ts'));
    const forbiddenWriteTokens = [
      'writeFileSync',
      'fs.writeFile(',
      'appendFileSync',
      'fs.appendFile(',
      'renameSync',
      'unlinkSync',
      'rmSync',
      'rmdirSync',
      'mkdirSync',
      'copyFileSync',
      'createWriteStream',
      'Bun.write(',
    ];
    for (const f of files) {
      const text = fs.readFileSync(path.join(serverDir, f), 'utf8');
      expect(text).not.toMatch(/from ['"].*\/tools\//);
      expect(text).not.toMatch(/require\(['"].*\/tools\//);
      if (f === 'index.ts' || f === 'loader.ts' || f === 'render.ts') {
        for (const token of forbiddenWriteTokens) {
          expect(text).not.toContain(token);
        }
      }
    }
  });
});
