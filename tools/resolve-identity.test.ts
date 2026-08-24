/*
 * Proof suite for verb 3 (resolve identity) of wave W7 (issue #14).
 * Run via `bun test tools`.
 */

import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { resolveIdentity } from './resolve-identity';
import { ToolRefusalError } from './lib/errors';
import { setupTmpThistledownCopy, teardownTmpBook, hashTree, type TmpBook } from './lib/test-fixtures';

let book: TmpBook;

beforeEach(() => {
  book = setupTmpThistledownCopy();
});

afterEach(() => {
  teardownTmpBook(book);
});

function readIndividual(id: string): string {
  const file = fs.readdirSync(book.individualsDir).find((f) => f.startsWith(`${id}-`));
  if (!file) throw new Error(`fixture file for ${id} not found`);
  return fs.readFileSync(path.join(book.individualsDir, file), 'utf8');
}

describe('resolveIdentity', () => {
  test('without an explicit pick, returns "ask" and writes nothing at all', () => {
    const before = hashTree(book.individualsDir);
    const result = resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9002' });
    expect(result.status).toBe('ask');
    if (result.status === 'ask') {
      expect(result.comparison.idA).toBe('I9001');
      expect(result.comparison.idB).toBe('I9002');
      expect(result.comparison.fields.name.a).toBe('Cornelius Thistledown');
      expect(result.comparison.fields.name.b).toBe('Wilhelmina Thistledown');
    }
    expect(hashTree(book.individualsDir)).toBe(before);
  });

  test('refuses a pick that is neither of the two ids (no silent merge)', () => {
    const before = hashTree(book.individualsDir);
    expect(() =>
      resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9002', pick: 'I9003' })
    ).toThrow(ToolRefusalError);
    expect(hashTree(book.individualsDir)).toBe(before);
  });

  test('refuses when idA and idB are the same id', () => {
    expect(() =>
      resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9001' })
    ).toThrow(ToolRefusalError);
  });

  test('merges when an explicit pick is one of the two ids, keeping both files on disk', () => {
    const result = resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9002', pick: 'I9001' });
    expect(result.status).toBe('merged');
    if (result.status !== 'merged') throw new Error('expected merged result');

    expect(result.winnerId).toBe('I9001');
    expect(result.loserId).toBe('I9002');
    expect(fs.existsSync(result.winnerFilePath)).toBe(true);
    expect(fs.existsSync(result.loserFilePath)).toBe(true); // never deleted

    // Both I9001 and I9002 cite S9001 in the fixture, so the merged set is
    // just S9001 (deduped), not a duplicate.
    expect(result.mergedSources).toEqual(['S9001']);

    const winnerText = readIndividual('I9001');
    expect(winnerText).toContain('RESOLVED IDENTITY');
    expect(winnerText).toContain('absorbed [[I9002]]');

    const loserText = readIndividual('I9002');
    expect(loserText).toContain('RESOLVED IDENTITY');
    expect(loserText).toContain('merged into [[I9001]]');
    // Loser's own frontmatter id/data is untouched, only updated: bumps and a note is appended.
    expect(loserText).toContain('id: I9002');
  });

  test('unions sources from the loser onto the winner when they differ', () => {
    // Give I9003 (Rosalind) a second, distinct source before merging her
    // into I9001 (who currently only has S9001).
    const rosalindFile = fs
      .readdirSync(book.individualsDir)
      .find((f) => f.startsWith('I9003-'))!;
    const rosalindPath = path.join(book.individualsDir, rosalindFile);
    const original = fs.readFileSync(rosalindPath, 'utf8');
    fs.writeFileSync(rosalindPath, original.replace('sources: [S9001]', 'sources: [S9001, S9099]'));

    const result = resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I9003', pick: 'I9001' });
    if (result.status !== 'merged') throw new Error('expected merged result');
    expect(result.mergedSources.sort()).toEqual(['S9001', 'S9099']);

    const winnerText = readIndividual('I9001');
    expect(winnerText).toContain('sources: [S9001, S9099]');
  });

  test('refuses to resolve identity when either individual is living: true', () => {
    fs.writeFileSync(
      path.join(book.individualsDir, 'I8001-living-fixture.md'),
      '---\nid: I8001\nname: "Living Fixture"\ngender: F\nbirth: 1999-01-01\nbirth_place: ""\ndeath: \ndeath_place: ""\nparents: []\nspouses: []\nchildren: []\nconfidence: high\nresearch_status: living\nsources: []\nliving: true\nupdated: 2026-08-23\n---\n\n# Living Fixture (I8001)\n'
    );
    expect(() =>
      resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I8001', pick: 'I9001' })
    ).toThrow(ToolRefusalError);
  });

  test('refuses when one of the two ids does not exist', () => {
    expect(() =>
      resolveIdentity({ individualsDir: book.individualsDir, idA: 'I9001', idB: 'I0000' })
    ).toThrow(ToolRefusalError);
  });
});
