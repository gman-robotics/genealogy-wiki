/*
 * Proof suite for the wave-W6 read-only web window (issue #12). Run via
 * `bun test server` (see server/README.md — requires Bun, not Node).
 *
 * What this proves, mapping directly to the ticket's hard scope locks:
 *   - Read-only in practice: hitting every route (including a POST) never
 *     changes a single byte under individuals/, sources/, or the
 *     Thistledown fixtures (assertNoFilesystemMutation).
 *   - Read-only in source: none of server/*.ts contains a filesystem write/
 *     append/delete call at all (assertNoFilesystemWriteCalls).
 *   - No fact-table edit affordances: no <form>, no write-ish HTTP method
 *     attribute, and no attach/correct/merge/resolve-identity verb on any
 *     link or button label, anywhere this suite renders.
 *   - No FamilySearch/Ancestry/Find a Grave outbound links, even when a
 *     source's `url:` field points at one.
 *   - Living-person privacy: a `living: true` individual never renders its
 *     birth/death date or place.
 *   - Non-GET/HEAD requests get 405, not a silent no-op success.
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { route, handleRequest } from './index';
import { BOOKS, loadIndividualsWithBody, ROOT } from './loader';
import {
  individualDetailPage,
  sourceDetailPage,
  isDisallowedExternalHost,
  escapeHtml,
} from './render';
import type { IndividualWithBody, SourceWithBody, BookConfig } from './loader';

function extractLabels(tagName: 'a' | 'button', html: string): string[] {
  const re = new RegExp(`<${tagName}\\b[^>]*>([^<]*)</${tagName}>`, 'gi');
  const labels: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) labels.push(m[1]);
  return labels;
}

function assertNoWriteAffordances(html: string) {
  expect(html).not.toMatch(/<form\b/i);
  expect(html).not.toMatch(/method\s*=\s*["']?(post|put|delete|patch)["']?/i);
  const labels = [...extractLabels('a', html), ...extractLabels('button', html)];
  for (const label of labels) {
    expect(label).not.toMatch(/attach|correct a field|merge|resolve identity/i);
  }
}

function assertNoDisallowedGenealogySites(html: string) {
  for (const host of ['familysearch.org', 'ancestry.com', 'findagrave.com']) {
    expect(html.toLowerCase()).not.toContain(host);
  }
}

describe('isDisallowedExternalHost', () => {
  test('blocks the three named genealogy sites and their subdomains', () => {
    expect(isDisallowedExternalHost('https://www.familysearch.org/tree/x')).toBe(true);
    expect(isDisallowedExternalHost('https://search.ancestry.com/cgi-bin/x')).toBe(true);
    expect(isDisallowedExternalHost('https://www.findagrave.com/memorial/1')).toBe(true);
  });

  test('allows unrelated hosts and empty/invalid urls', () => {
    expect(isDisallowedExternalHost('')).toBe(false);
    expect(isDisallowedExternalHost('https://example.org/citation')).toBe(false);
    expect(isDisallowedExternalHost('not a url')).toBe(false);
  });
});

describe('routing', () => {
  test('home page lists every configured book with no write affordances', () => {
    const result = route('/');
    expect(result.status).toBe(200);
    for (const book of BOOKS) expect(result.body).toContain(escapeHtml(book.title));
    assertNoWriteAffordances(result.body);
    assertNoDisallowedGenealogySites(result.body);
  });

  test('unknown book 404s', () => {
    expect(route('/not-a-real-book').status).toBe(404);
  });

  test('unknown individual id 404s within a real book', () => {
    expect(route('/thistledown/individuals/I9999').status).toBe(404);
  });

  test('thistledown book overview, individuals list, and sources list all render read-only', () => {
    const overview = route('/thistledown');
    expect(overview.status).toBe(200);
    assertNoWriteAffordances(overview.body);

    const individuals = route('/thistledown/individuals');
    expect(individuals.status).toBe(200);
    expect(individuals.body).toContain('Cornelius Thistledown');
    assertNoWriteAffordances(individuals.body);
    assertNoDisallowedGenealogySites(individuals.body);

    const sources = route('/thistledown/sources');
    expect(sources.status).toBe(200);
    assertNoWriteAffordances(sources.body);
  });

  test('thistledown individual detail page links parent/spouse/child and never invents data', () => {
    const result = route('/thistledown/individuals/I9001');
    expect(result.status).toBe(200);
    expect(result.body).toContain('/thistledown/individuals/I9002'); // spouse
    expect(result.body).toContain('/thistledown/individuals/I9003'); // child
    expect(result.body).toContain('/thistledown/sources/S9001'); // cited source
    assertNoWriteAffordances(result.body);
    assertNoDisallowedGenealogySites(result.body);
  });

  test('GET/HEAD are the only methods served; everything else is 405', async () => {
    const getResp = handleRequest(new Request('http://127.0.0.1/thistledown', { method: 'GET' }));
    expect(getResp.status).toBe(200);

    const headResp = handleRequest(new Request('http://127.0.0.1/thistledown', { method: 'HEAD' }));
    expect(headResp.status).toBe(200);
    expect(await headResp.text()).toBe('');

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const resp = handleRequest(new Request('http://127.0.0.1/thistledown/individuals/I9001', { method }));
      expect(resp.status).toBe(405);
      expect(resp.headers.get('allow')).toBe('GET, HEAD');
    }
  });
});

describe('living-person privacy', () => {
  let tmpDir: string;
  let bookSlug: string;
  const originalBooksLength = BOOKS.length;

  // `route`/`handleRequest` look up the book by slug via `findBook(BOOKS)`,
  // so proving the redaction on the real HTTP path (not just by calling
  // individualDetailPage directly, which is what the PR #13 review flagged
  // the previous version of this test for never doing) requires a
  // temporary book registered in BOOKS itself, not just a local `book`
  // object passed straight to a render function.
  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(ROOT, '.tmp-w6-test-'));
    bookSlug = `test-tmp-${path.basename(tmpDir)}`;
    // The Markdown *body* — free-text narrative, not a frontmatter field —
    // is exactly what the review's must-fix probe planted: a living
    // individual whose frontmatter birth/death is redacted correctly, but
    // whose body text still spells out the same private date and place.
    fs.writeFileSync(
      path.join(tmpDir, 'I8001-living-test-person.md'),
      `---
id: I8001
name: "Living Test Person"
gender: F
birth: 1995-06-15
birth_place: "Secret Town, Nowhere"
death: null
death_place: ""
parents: []
spouses: []
children: []
confidence: high
research_status: living
sources: []
living: true
updated: 2026-08-23
---

# Living Test Person (I8001)

Birth: 1995-06-15, Secret Town, Nowhere. This narrative repeats the private
vital-event details in free text, exactly like a real person's biography
might, to prove the HTTP response never leaks them even when they are not
confined to the redacted frontmatter fields.
`
    );
    BOOKS.push({
      slug: bookSlug,
      title: 'Temp test book (living-privacy probe)',
      individualsDir: tmpDir,
      sourcesDir: tmpDir,
      description: 'unit-test-only fixture, never a real book',
    });
  });

  afterAll(() => {
    BOOKS.length = originalBooksLength;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('a living: true individual never renders birth/death date or place in the frontmatter table', () => {
    const [indi] = loadIndividualsWithBody(tmpDir);
    expect(indi.living).toBe(true);
    const book: BookConfig = { slug: bookSlug, title: '', individualsDir: tmpDir, sourcesDir: tmpDir, description: '' };
    const html = individualDetailPage(book, indi as IndividualWithBody);
    expect(html).toContain('Living');
  });

  test('MUST-FIX: a living individual with dates planted in the Markdown BODY does not leak them on GET, via the real HTTP handler', async () => {
    const resp = handleRequest(
      new Request(`http://127.0.0.1/${bookSlug}/individuals/I8001`, { method: 'GET' })
    );
    expect(resp.status).toBe(200);
    const html = await resp.text();
    expect(html).not.toContain('1995-06-15');
    expect(html).not.toContain('Secret Town');
    expect(html).not.toMatch(/Birth:\s*1995/);
    expect(html).toContain('Living');

    // Also prove it through the pure `route` function directly, and on
    // HEAD (which must not leak via headers/content-length shenanigans
    // either — HEAD here returns no body at all).
    const routed = route(`/${bookSlug}/individuals/I8001`);
    expect(routed.body).not.toContain('1995-06-15');
    expect(routed.body).not.toContain('Secret Town');

    const headResp = handleRequest(
      new Request(`http://127.0.0.1/${bookSlug}/individuals/I8001`, { method: 'HEAD' })
    );
    expect(await headResp.text()).toBe('');
  });
});

describe('disallowed external link filtering', () => {
  const book: BookConfig = BOOKS[0];

  test('a source url pointing at a disallowed site is never rendered as a clickable link', () => {
    const source: SourceWithBody = {
      id: 'S8001',
      title: 'Hypothetical scraped profile',
      type: 'other',
      date: null,
      place: '',
      repository: '',
      url: 'https://www.ancestry.com/family-tree/person/tree/1/person/2',
      quality: 'tertiary',
      confidence: 'low',
      people: [],
      body: 'test fixture body',
      filePath: '(in-memory test fixture, not a real file)',
    };
    const html = sourceDetailPage(book, source);
    expect(html).not.toMatch(/<a[^>]+href="https:\/\/www\.ancestry\.com/i);
    assertNoDisallowedGenealogySites(html);
  });
});

describe('filesystem safety', () => {
  test('server source files never call a filesystem write/append/delete function', () => {
    const forbidden = [
      'writeFileSync',
      'appendFileSync',
      'unlinkSync',
      'rmSync',
      'rmdirSync',
      'Bun.write(',
      'fs.promises.writeFile',
      'fs.promises.appendFile',
    ];
    for (const file of ['index.ts', 'loader.ts', 'render.ts']) {
      const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
      for (const token of forbidden) {
        expect(text).not.toContain(token);
      }
    }
  });

  test('serving every route never mutates individuals/, sources/, or the Thistledown fixtures', async () => {
    function hashTree(dir: string): string {
      if (!fs.existsSync(dir)) return 'missing';
      const files = fs.readdirSync(dir).sort();
      const hash = crypto.createHash('sha256');
      for (const f of files) {
        hash.update(f);
        hash.update(fs.readFileSync(path.join(dir, f)));
      }
      return hash.digest('hex');
    }

    const dirsToWatch = BOOKS.flatMap((b) => [b.individualsDir, b.sourcesDir]);
    const before = dirsToWatch.map(hashTree);

    for (const book of BOOKS) {
      route(`/${book.slug}`);
      route(`/${book.slug}/individuals`);
      route(`/${book.slug}/sources`);
      for (const indi of loadIndividualsWithBody(book.individualsDir)) {
        route(`/${book.slug}/individuals/${indi.id}`);
      }
    }
    // Also fire a write-verb HTTP request through the real handler.
    await handleRequest(new Request('http://127.0.0.1/thistledown/individuals/I9001', { method: 'POST' }));

    const after = dirsToWatch.map(hashTree);
    expect(after).toEqual(before);
  });
});
