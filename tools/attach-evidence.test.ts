/*
 * Proof suite for verb 1 (attach evidence) of wave W7 (issue #14).
 * Run via `bun test tools` (see tools/README.md — requires Bun, same as
 * wave W6's `bun test server`).
 */

import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { attachEvidence } from './attach-evidence';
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
  const file = fs
    .readdirSync(book.individualsDir)
    .find((f) => f.startsWith(`${id}-`));
  if (!file) throw new Error(`fixture file for ${id} not found`);
  return fs.readFileSync(path.join(book.individualsDir, file), 'utf8');
}

describe('attachEvidence', () => {
  test('cites a brand-new source (from a URL) against a person', () => {
    const result = attachEvidence({
      individualsDir: book.individualsDir,
      sourcesDir: book.sourcesDir,
      personId: 'I9002',
      title: 'Fixture marriage register scan',
      type: 'church',
      quality: 'secondary',
      confidence: 'medium',
      sourceUrl: 'https://example.org/fixture-scan-1',
    });

    // S9001 is the only source on disk; S9002 is reserved (see
    // agent/standards/fixtures/README.md) even though no file uses it, so
    // the next id must skip straight to S9003.
    expect(result.sourceId).toBe('S9003');
    expect(fs.existsSync(result.sourceFilePath)).toBe(true);

    const sourceText = fs.readFileSync(result.sourceFilePath, 'utf8');
    expect(sourceText).toContain('id: S9003');
    expect(sourceText).toContain('people: [I9002]');
    expect(sourceText).toContain('https://example.org/fixture-scan-1');

    const personText = readIndividual('I9002');
    expect(personText).toContain('sources: [S9001, S9003]');
    expect(personText).toContain('- [[S9003]] — Fixture marriage register scan');
  });

  test('creates a source with no person cited when --person is omitted', () => {
    const result = attachEvidence({
      individualsDir: book.individualsDir,
      sourcesDir: book.sourcesDir,
      title: 'Unattached fixture source',
      type: 'other',
      quality: 'tertiary',
      confidence: 'low',
      sourceUrl: 'https://example.org/fixture-unattached',
    });
    expect(result.personId).toBeUndefined();
    const sourceText = fs.readFileSync(result.sourceFilePath, 'utf8');
    expect(sourceText).toContain('people: []');
  });

  for (const url of [
    'https://www.ancestry.com/family-tree/person/tree/1',
    'https://www.familysearch.org/tree/x',
    'https://www.findagrave.com/memorial/1',
    '//www.ancestry.co.uk/search/x',
    // PR #15 review (should-fix #1): the old six-host list matched
    // server/render.ts's link-safety needs, not "Ancestry the company" —
    // these all wrote a real citation before ANCESTRY_LABEL_HOST_RE.
    'https://www.ancestry.ca/family-tree/1',
    'https://www.ancestry.com.au/search',
    'https://www.ancestry.de/stammbaum',
    'https://www.ancestrylibrary.com/search',
    'https://www.ancestrylibraryedition.co.uk/search',
    'https://www.fold3.com/record/1',
    'https://www.ancestry.com./tree/x', // trailing-dot bypass
    '//www.ancestry.com.au/search/x', // protocol-relative + multi-part TLD
  ]) {
    test(`refuses a FamilySearch/Ancestry/Find a Grave source URL (${url})`, () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          title: 'Should never be written',
          type: 'other',
          quality: 'tertiary',
          confidence: 'low',
          sourceUrl: url,
        })
      ).toThrow(ToolRefusalError);
      // Refusal must be all-or-nothing: no half-written source file left behind.
      expect(fs.readdirSync(book.sourcesDir).length).toBe(1);
    });
  }

  test('does not falsely block a host that merely contains the substring "ancestry"', () => {
    const result = attachEvidence({
      individualsDir: book.individualsDir,
      sourcesDir: book.sourcesDir,
      title: 'Unrelated host that is not Ancestry',
      type: 'other',
      quality: 'tertiary',
      confidence: 'low',
      sourceUrl: 'https://www.notancestry.com/x',
    });
    expect(fs.existsSync(result.sourceFilePath)).toBe(true);
  });

  test('cites a local source file by name + hash, never pasting its content', () => {
    const transcriptPath = path.join(book.tmpDir, 'transcript.txt');
    const secretText = 'FICTIONAL-TRANSCRIPT-TEXT-should-never-appear-verbatim-in-markdown';
    fs.writeFileSync(transcriptPath, secretText);

    const result = attachEvidence({
      individualsDir: book.individualsDir,
      sourcesDir: book.sourcesDir,
      title: 'Fixture transcript citation',
      type: 'other',
      quality: 'secondary',
      confidence: 'low',
      sourceFile: transcriptPath,
    });

    const sourceText = fs.readFileSync(result.sourceFilePath, 'utf8');
    expect(sourceText).not.toContain(secretText);
    expect(sourceText).toContain('transcript.txt');
    expect(sourceText).toContain('sha256:');
  });

  test('refuses when --source-file does not exist', () => {
    expect(() =>
      attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        title: 'x',
        type: 'other',
        quality: 'tertiary',
        confidence: 'low',
        sourceFile: path.join(book.tmpDir, 'does-not-exist.txt'),
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses when neither --source-url nor --source-file is given', () => {
    expect(() =>
      attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        title: 'x',
        type: 'other',
        quality: 'tertiary',
        confidence: 'low',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses to attach evidence to an unknown person id', () => {
    expect(() =>
      attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9999',
        title: 'x',
        type: 'other',
        quality: 'tertiary',
        confidence: 'low',
        sourceUrl: 'https://example.org/x',
      })
    ).toThrow(ToolRefusalError);
  });

  test('refuses to attach evidence to a living person', () => {
    fs.writeFileSync(
      path.join(book.individualsDir, 'I8001-living-fixture.md'),
      [
        '---',
        'id: I8001',
        'name: "Living Fixture"',
        'gender: F',
        'birth: 1999-01-01',
        'birth_place: ""',
        'death: ',
        'death_place: ""',
        'parents: []',
        'spouses: []',
        'children: []',
        'confidence: high',
        'research_status: living',
        'sources: []',
        'living: true',
        'updated: 2026-08-23',
        '---',
        '',
        '# Living Fixture (I8001)',
        '',
      ].join('\n')
    );

    expect(() =>
      attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I8001',
        title: 'x',
        type: 'other',
        quality: 'tertiary',
        confidence: 'low',
        sourceUrl: 'https://example.org/x',
      })
    ).toThrow(ToolRefusalError);
    expect(fs.readdirSync(book.sourcesDir).length).toBe(1);
  });

  describe('apply vs. propose conclusions', () => {
    test('applies a conclusion automatically for a primary/high-confidence source onto a previously empty field', () => {
      // I9002 (Wilhelmina) has an empty birth in the fixture.
      const result = attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9002',
        title: 'Fixture birth register entry',
        type: 'church',
        quality: 'primary',
        confidence: 'high',
        sourceUrl: 'https://example.org/fixture-birth-1',
        conclusionField: 'birth',
        conclusionValue: '1803-05-01',
      });

      expect(result.conclusion?.applied).toBe(true);
      expect(result.conclusion?.proposed).toBe(false);
      const personText = readIndividual('I9002');
      expect(personText).toContain('birth: 1803-05-01');
      expect(personText).toContain('APPLIED');
    });

    test('proposes (never silently applies) a conclusion from a low-confidence secondary source', () => {
      const result = attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9001',
        title: 'Fixture family-tradition note',
        type: 'other',
        quality: 'secondary',
        confidence: 'low',
        sourceUrl: 'https://example.org/fixture-tradition-1',
        conclusionField: 'birth_place',
        conclusionValue: 'Somewhere Else, Elsewhere',
      });

      expect(result.conclusion?.applied).toBe(false);
      expect(result.conclusion?.proposed).toBe(true);
      const personText = readIndividual('I9001');
      expect(personText).toContain('PROPOSED');
      // Original value must be untouched.
      expect(personText).toContain('birth_place: "Rivertown, Fiction County, Elsewhere"');
      expect(personText).not.toContain('birth_place: "Somewhere Else, Elsewhere"');
    });

    test('proposes even a strong source when the field already has a conflicting value', () => {
      const result = attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9001',
        title: 'Fixture conflicting primary source',
        type: 'church',
        quality: 'primary',
        confidence: 'high',
        sourceUrl: 'https://example.org/fixture-conflict-1',
        conclusionField: 'birth_place',
        conclusionValue: 'Somewhere Else, Elsewhere',
      });
      expect(result.conclusion?.applied).toBe(false);
      expect(result.conclusion?.proposed).toBe(true);
      const personText = readIndividual('I9001');
      expect(personText).toContain('birth_place: "Rivertown, Fiction County, Elsewhere"');
    });

    test('--propose forces a proposal even for an otherwise-eligible source', () => {
      const result = attachEvidence({
        individualsDir: book.individualsDir,
        sourcesDir: book.sourcesDir,
        personId: 'I9002',
        title: 'Fixture birth register entry (forced propose)',
        type: 'church',
        quality: 'primary',
        confidence: 'high',
        sourceUrl: 'https://example.org/fixture-birth-2',
        conclusionField: 'birth',
        conclusionValue: '1803-05-01',
        forcePropose: true,
      });
      expect(result.conclusion?.applied).toBe(false);
      expect(result.conclusion?.proposed).toBe(true);
      const personText = readIndividual('I9002');
      expect(personText).not.toContain('birth: 1803-05-01');
    });

    test('refuses a conclusion field with no --person given', () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          title: 'x',
          type: 'other',
          quality: 'primary',
          confidence: 'high',
          sourceUrl: 'https://example.org/x',
          conclusionField: 'birth',
          conclusionValue: '1800-01-01',
        })
      ).toThrow(ToolRefusalError);
    });

    test('refuses a conclusion for an unknown or immutable field', () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          personId: 'I9001',
          title: 'x',
          type: 'other',
          quality: 'primary',
          confidence: 'high',
          sourceUrl: 'https://example.org/x',
          conclusionField: 'id',
          conclusionValue: 'I0000',
        })
      ).toThrow(ToolRefusalError);
    });

    test('refuses a conclusion for the protected "living" field — not a proposable/applicable fact', () => {
      const before = readIndividual('I9001');
      const sourcesBefore = fs.readdirSync(book.sourcesDir).length;
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          personId: 'I9001',
          title: 'x',
          type: 'other',
          quality: 'primary',
          confidence: 'high',
          sourceUrl: 'https://example.org/x',
          conclusionField: 'living',
          conclusionValue: 'true',
        })
      ).toThrow(ToolRefusalError);
      // All-or-nothing: no leftover source, no touched person file.
      expect(fs.readdirSync(book.sourcesDir).length).toBe(sourcesBefore);
      expect(readIndividual('I9001')).toBe(before);
    });

    // PR #15 review (should-fix #2): --conclusion-field occupation on I9003
    // (a real, known individual field that this fixture's frontmatter block
    // simply never declares) used to create the new source file and cite it
    // on the person *before* throwing a generic Error from
    // replaceFrontmatterFieldInYaml — a partial write, not a refusal.
    test('refuses a conclusion for a real field absent from this person\'s frontmatter, before any write happens', () => {
      const personBefore = readIndividual('I9003');
      const sourcesBefore = fs.readdirSync(book.sourcesDir);
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          personId: 'I9003',
          title: 'Should never be written — occupation is absent from I9003',
          type: 'other',
          quality: 'primary',
          confidence: 'high',
          sourceUrl: 'https://example.org/fixture-occupation-1',
          conclusionField: 'occupation',
          conclusionValue: 'Cooper',
        })
      ).toThrow(ToolRefusalError);
      // No new source file, no sources: delta, no partial mutation at all.
      expect(fs.readdirSync(book.sourcesDir)).toEqual(sourcesBefore);
      expect(readIndividual('I9003')).toBe(personBefore);
    });
  });

  describe('enum validation (--type/--quality/--confidence)', () => {
    test('refuses an invented --type not in agent/schema.md', () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          title: 'x',
          type: 'not-a-real-type' as unknown as Parameters<typeof attachEvidence>[0]['type'],
          quality: 'tertiary',
          confidence: 'low',
          sourceUrl: 'https://example.org/x',
        })
      ).toThrow(ToolRefusalError);
      expect(fs.readdirSync(book.sourcesDir).length).toBe(1);
    });

    test('refuses an invented --quality not in agent/schema.md', () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          title: 'x',
          type: 'other',
          quality: 'extremely-sure' as unknown as Parameters<typeof attachEvidence>[0]['quality'],
          confidence: 'low',
          sourceUrl: 'https://example.org/x',
        })
      ).toThrow(ToolRefusalError);
      expect(fs.readdirSync(book.sourcesDir).length).toBe(1);
    });

    test('refuses an invented --confidence not in agent/schema.md', () => {
      expect(() =>
        attachEvidence({
          individualsDir: book.individualsDir,
          sourcesDir: book.sourcesDir,
          title: 'x',
          type: 'other',
          quality: 'tertiary',
          confidence: 'super-duper-sure' as unknown as Parameters<typeof attachEvidence>[0]['confidence'],
          sourceUrl: 'https://example.org/x',
        })
      ).toThrow(ToolRefusalError);
      expect(fs.readdirSync(book.sourcesDir).length).toBe(1);
    });
  });
});
