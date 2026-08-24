/*
 * Proof suite for verb 2 (correct a field) of wave W7 (issue #14).
 * Run via `bun test tools`.
 */

import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { correctField } from './correct-field';
import { ToolRefusalError } from './lib/errors';
import { setupTmpThistledownCopy, teardownTmpBook, type TmpBook } from './lib/test-fixtures';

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

describe('correctField', () => {
  test('corrects a scalar field when the stated old value matches the current one exactly', () => {
    const result = correctField({
      individualsDir: book.individualsDir,
      personId: 'I9003',
      field: 'death_place',
      oldValue: 'Farview, Fiction County, Elsewhere',
      newValue: 'Newview, Fiction County, Elsewhere',
    });
    expect(result.previousValue).toBe('Farview, Fiction County, Elsewhere');
    expect(result.newValue).toBe('Newview, Fiction County, Elsewhere');

    const text = readIndividual('I9003');
    expect(text).toContain('death_place: "Newview, Fiction County, Elsewhere"');
    // Only the frontmatter field itself changes; the free-text "## Life
    // Events" narrative below it (which also happens to mention the old
    // place name in prose) is untouched — this tool never rewrites body
    // text on a plain field correction.
    expect(text).not.toContain('death_place: "Farview, Fiction County, Elsewhere"');
  });

  test('bumps the updated: date alongside the corrected field', () => {
    correctField({
      individualsDir: book.individualsDir,
      personId: 'I9001',
      field: 'confidence',
      oldValue: 'low',
      newValue: 'medium',
    });
    const text = readIndividual('I9001');
    expect(text).toContain('confidence: medium');
    const today = new Date().toISOString().slice(0, 10);
    expect(text).toContain(`updated: ${today}`);
  });

  test('corrects a list field, replacing the whole list', () => {
    const result = correctField({
      individualsDir: book.individualsDir,
      personId: 'I9001',
      field: 'tags',
      oldValue: 'fixture,w3-export-proof',
      newValue: 'fixture,w3-export-proof,w7-tool-proof',
    });
    expect(result.newValue).toEqual(['fixture', 'w3-export-proof', 'w7-tool-proof']);
    const text = readIndividual('I9001');
    expect(text).toContain('tags: [fixture, w3-export-proof, w7-tool-proof]');
  });

  test('refuses ambiguous correction: current value does not match the stated old value', () => {
    const before = readIndividual('I9003');
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9003',
        field: 'death_place',
        oldValue: 'Some Wrong Old Value',
        newValue: 'Whatever New Value',
      })
    ).toThrow(ToolRefusalError);
    // Nothing was written on a refusal.
    expect(readIndividual('I9003')).toBe(before);
  });

  test('refuses to correct the immutable id field', () => {
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'id',
        oldValue: 'I9001',
        newValue: 'I9999',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses to correct an unknown/invented field', () => {
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'favorite_color',
        oldValue: '',
        newValue: 'blue',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses when the person id does not exist', () => {
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I0000',
        field: 'confidence',
        oldValue: 'low',
        newValue: 'high',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses when the id is ambiguous (more than one file on disk claims it)', () => {
    // Plant a second file that also declares id: I9001.
    fs.writeFileSync(
      path.join(book.individualsDir, 'I9001-duplicate.md'),
      '---\nid: I9001\nname: "Duplicate"\ngender: M\nbirth: \nbirth_place: ""\ndeath: \ndeath_place: ""\nparents: []\nspouses: []\nchildren: []\nconfidence: low\nresearch_status: needs-sources\nsources: []\nliving: false\nupdated: 2026-08-23\n---\n\n# Duplicate\n'
    );
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'confidence',
        oldValue: 'low',
        newValue: 'high',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses to correct a field on a living person', () => {
    fs.writeFileSync(
      path.join(book.individualsDir, 'I8001-living-fixture.md'),
      '---\nid: I8001\nname: "Living Fixture"\ngender: F\nbirth: 1999-01-01\nbirth_place: ""\ndeath: \ndeath_place: ""\nparents: []\nspouses: []\nchildren: []\nconfidence: high\nresearch_status: living\nsources: []\nliving: true\nupdated: 2026-08-23\n---\n\n# Living Fixture (I8001)\n'
    );
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I8001',
        field: 'confidence',
        oldValue: 'high',
        newValue: 'low',
      })
    ).toThrow(ToolRefusalError);
  });

  // "Blair probe" (PR #15 review, must-fix #1): correct-field previously
  // only refused writing `living` when the person was *already* living —
  // it happily wrote `living: true` onto a deceased fixture, then refused
  // to undo it (the "already living" refusal fired on the very next call,
  // trapping the record). `living` is now refused as a target field
  // outright, in both directions, regardless of the person's current
  // status or the stated old value — see `PROTECTED_INDIVIDUAL_FIELDS` in
  // `lib/individual-fields.ts`.
  test('Blair probe, direction 1: refuses to correct "living" from false to true on a non-living person', () => {
    const before = readIndividual('I9001');
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'living',
        oldValue: 'false',
        newValue: 'true',
      })
    ).toThrow(ToolRefusalError);
    expect(readIndividual('I9001')).toBe(before);
  });

  test('Blair probe, direction 2: refuses to correct "living" from true back to false — both directions refuse', () => {
    const livingFixturePath = path.join(book.individualsDir, 'I8002-living-fixture.md');
    fs.writeFileSync(
      livingFixturePath,
      '---\nid: I8002\nname: "Living Fixture Two"\ngender: F\nbirth: 1999-01-01\nbirth_place: ""\ndeath: \ndeath_place: ""\nparents: []\nspouses: []\nchildren: []\nconfidence: high\nresearch_status: living\nsources: []\nliving: true\nupdated: 2026-08-23\n---\n\n# Living Fixture Two (I8002)\n'
    );
    const before = fs.readFileSync(livingFixturePath, 'utf8');
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I8002',
        field: 'living',
        oldValue: 'true',
        newValue: 'false',
      })
    ).toThrow(ToolRefusalError);
    expect(fs.readFileSync(livingFixturePath, 'utf8')).toBe(before);
  });

  test('refuses to correct an enum field to an invented value not in agent/schema.md', () => {
    const before = readIndividual('I9001');
    expect(() =>
      correctField({
        individualsDir: book.individualsDir,
        personId: 'I9001',
        field: 'confidence',
        oldValue: 'low',
        newValue: 'extremely-sure',
      })
    ).toThrow(ToolRefusalError);
    expect(readIndividual('I9001')).toBe(before);
  });
});
