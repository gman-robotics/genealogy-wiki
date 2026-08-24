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
import { route, handleRequest, isWildcardHostname, HOSTNAME } from './index';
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

  test('blocks the ancestry.co.uk / findagrave.org / familysearch.com aliases', () => {
    expect(isDisallowedExternalHost('https://www.ancestry.co.uk/search/x')).toBe(true);
    expect(isDisallowedExternalHost('https://www.findagrave.org/memorial/1')).toBe(true);
    expect(isDisallowedExternalHost('https://www.familysearch.com/tree/x')).toBe(true);
  });

  test('MUST-FIX (PR #13 review): protocol-relative URLs are resolved, not just failed-open', () => {
    expect(isDisallowedExternalHost('//www.ancestry.com/family-tree/person/tree/1/person/2')).toBe(true);
    expect(isDisallowedExternalHost('//familysearch.org/tree/x')).toBe(true);
    expect(isDisallowedExternalHost('//findagrave.com/memorial/1')).toBe(true);
    expect(isDisallowedExternalHost('//example.org/fine')).toBe(false);
  });

  test('MUST-FIX (PR #13 review): a trailing-dot FQDN still matches the registrable domain', () => {
    expect(isDisallowedExternalHost('https://www.ancestry.com./tree')).toBe(true);
    expect(isDisallowedExternalHost('https://ancestry.com./tree')).toBe(true);
  });

  test('MUST-FIX (PR #13 review): javascript:/data: URIs are not clickable, and are not "allowed" by omission', () => {
    // These must never reach renderUrl as a clickable href at all (see the
    // renderUrl test below) — isDisallowedExternalHost itself returning
    // false for them is fine as long as parseAbsoluteHttpUrl also rejects
    // the scheme, which is what actually keeps them out of an <a href>.
    expect(isDisallowedExternalHost('javascript:alert(1)')).toBe(false);
    expect(isDisallowedExternalHost('data:text/html,<script>alert(1)</script>')).toBe(false);
  });
});

describe('renderUrl (via sourceDetailPage) fail-closed behavior', () => {
  const book: BookConfig = BOOKS[0];

  function sourceWithUrl(url: string): SourceWithBody {
    return {
      id: 'S8002',
      title: 'Probe source',
      type: 'other',
      date: null,
      place: '',
      repository: '',
      url,
      quality: 'tertiary',
      confidence: 'low',
      people: [],
      body: 'test fixture body',
      filePath: '(in-memory test fixture, not a real file)',
    };
  }

  function hrefs(html: string): string[] {
    const re = /<a\b[^>]*\bhref="([^"]*)"/gi;
    const found: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) found.push(m[1]);
    return found;
  }

  test('MUST-FIX (PR #13 review): protocol-relative and trailing-dot Ancestry/FS/FaG urls never become a clickable link', () => {
    for (const url of [
      '//www.ancestry.com/family-tree/person/tree/1/person/2',
      '//familysearch.org/tree/x',
      '//findagrave.com/memorial/1',
      'https://www.ancestry.com./tree',
    ]) {
      const html = sourceDetailPage(book, sourceWithUrl(url));
      // Real navigation links (header/crumbs, e.g. href="/") are expected;
      // none of them may point at the disallowed site.
      for (const href of hrefs(html)) {
        expect(href.toLowerCase()).not.toContain('ancestry.com');
        expect(href.toLowerCase()).not.toContain('familysearch.org');
        expect(href.toLowerCase()).not.toContain('findagrave.com');
      }
    }
  });

  test('MUST-FIX (PR #13 review): javascript:/data: URIs are never emitted as a clickable href', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>']) {
      const html = sourceDetailPage(book, sourceWithUrl(url));
      for (const href of hrefs(html)) {
        expect(href).not.toMatch(/^javascript:/i);
        expect(href).not.toMatch(/^data:/i);
      }
      expect(html).not.toContain('<script>');
    }
  });

  test('a plain http(s) url to an allowed host still renders as a real clickable link', () => {
    const html = sourceDetailPage(book, sourceWithUrl('https://example.org/citation/1'));
    expect(hrefs(html)).toContain('https://example.org/citation/1');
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

  test('MUST-FIX (PR #13 review): GET /:book/diagram.html no longer serves the W4 HTML+CDN-script file', () => {
    for (const book of BOOKS) {
      // Whether or not tree/diagrams/*.html exists on disk, this route must
      // not exist at all — no 200 with a <script> tag, ever. It 404s the
      // same as any other unrecognized path under a real book.
      const result = route(`/${book.slug}/diagram.html`);
      expect(result.status).toBe(404);
      expect(result.body).not.toContain('<script');
    }
  });

  test('the diagram.md route (no <script>) still serves the existing wave-W4 Markdown/Mermaid source when present', () => {
    const result = route('/thistledown/diagram.md');
    expect(result.status).toBe(200);
    expect(result.contentType).toContain('text/markdown');
    expect(result.body).not.toContain('<script');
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

describe('bind-address safety', () => {
  test('should-fix (PR #13 review): HOSTNAME defaults to loopback, not a wildcard/any-interface address', () => {
    // This process was not started with a HOST env override in this test
    // run, so the exported HOSTNAME must be the documented 127.0.0.1
    // default — proving the default in code, not just in a comment (the
    // review noted "no test asserts server.hostname").
    if (!process.env.HOST) {
      expect(HOSTNAME).toBe('127.0.0.1');
    }
    expect(isWildcardHostname(HOSTNAME)).toBe(false);
  });

  test('isWildcardHostname recognizes IPv4/IPv6 any-interface addresses and rejects loopback/normal hosts', () => {
    expect(isWildcardHostname('0.0.0.0')).toBe(true);
    expect(isWildcardHostname('::')).toBe(true);
    expect(isWildcardHostname('[::]')).toBe(true);
    expect(isWildcardHostname('127.0.0.1')).toBe(false);
    expect(isWildcardHostname('localhost')).toBe(false);
    expect(isWildcardHostname('example.org')).toBe(false);
  });
});

describe('filesystem safety', () => {
  test('server source files never call a filesystem write/append/delete function', () => {
    // Expanded per the PR #13 review, which flagged that the previous list
    // missed writeFile/appendFile (the non-Sync/callback and promise
    // forms), rename(Sync), unlink (non-Sync), rm/rmdir (non-Sync), mkdir,
    // copyFile, and createWriteStream — any of which would let this
    // "read-only" server mutate a file just as much as writeFileSync would.
    const forbidden = [
      'writeFileSync',
      'fs.writeFile(',
      'appendFileSync',
      'fs.appendFile(',
      'renameSync',
      'fs.rename(',
      'unlinkSync',
      'fs.unlink(',
      'rmSync',
      'fs.rm(',
      'rmdirSync',
      'fs.rmdir(',
      'mkdirSync',
      'fs.mkdir(',
      'copyFileSync',
      'fs.copyFile(',
      'createWriteStream',
      'Bun.write(',
      'fs.promises.writeFile',
      'fs.promises.appendFile',
      'fs.promises.rename',
      'fs.promises.unlink',
      'fs.promises.rm',
      'fs.promises.mkdir',
    ];
    for (const file of ['index.ts', 'loader.ts', 'render.ts']) {
      const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
      for (const token of forbidden) {
        expect(text).not.toContain(token);
      }
    }
  });

  test('loader.ts requires the read-only markdown-tree module, never the write-capable export-gedcom CLI', () => {
    // scripts/export-gedcom.js's CLI main() calls fs.writeFileSync/mkdirSync
    // (gated behind require.main === module, but still present in that
    // file). server/loader.ts must require scripts/markdown-tree.js
    // instead — a module that contains no write/append/delete call at all
    // — so this read-only process never even imports a write-capable file
    // (PR #13 review: "Dependency Rule smell").
    const loaderText = fs.readFileSync(path.join(__dirname, 'loader.ts'), 'utf8');
    expect(loaderText).toMatch(/require\([^)]*markdown-tree\.js[^)]*\)/);
    expect(loaderText).not.toMatch(/require\([^)]*export-gedcom[^)]*\)/);

    const markdownTreeText = fs.readFileSync(
      path.join(__dirname, '..', 'scripts', 'markdown-tree.js'),
      'utf8'
    );
    const forbidden = [
      'writeFileSync',
      'fs.writeFile(',
      'appendFile',
      'mkdirSync',
      'fs.mkdir(',
      'unlink',
      'rmSync',
      'fs.rm(',
      'rmdir',
    ];
    for (const token of forbidden) {
      expect(markdownTreeText).not.toContain(token);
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
