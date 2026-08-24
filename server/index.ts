/*
 * Wave-W6 read-only web window (issue #12, parent lock issue #6 — "this
 * issue is the GO"). A small Bun/TypeScript HTTP server that reads
 * individuals/*.md + sources/*.md (via server/loader.ts, which reuses wave
 * W3's export-gedcom.js parser) at request time and renders a browsable,
 * read-only view — no hand-edited HTML, no regenerating static pages by
 * hand the way wave W4's diagrams are regenerated.
 *
 * Hard scope locks from the ticket (see also server/README.md):
 *   - Read-only: only GET/HEAD are served; every other method gets 405.
 *     Nothing in this file (or loader.ts / render.ts) ever calls a
 *     filesystem write/append/delete function.
 *   - No fact-table edits, no attach/correct/merge verbs anywhere.
 *   - No FamilySearch/Ancestry/Find a Grave outbound links (enforced in
 *     render.ts's isDisallowedExternalHost, applied to every rendered URL).
 *   - No private repo: only this public template's own individuals/+sources/
 *     and the Thistledown fixtures are browsable (server/loader.ts's BOOKS).
 *   - No living people's private details: living: true individuals never
 *     render birth/death dates or places (render.ts).
 *   - No in-page model, chat, or API keys: render.ts never emits a
 *     <script> tag, and this server has zero runtime dependencies beyond
 *     Bun's own standard library plus this repo's existing export-gedcom.js.
 *   - Binds to localhost only by default — this is a *local* read-only
 *     window, not a public deployment.
 */

import fs from 'node:fs';
import {
  BOOKS,
  findBook,
  loadIndividuals,
  loadSources,
  loadIndividualsWithBody,
  loadSourcesWithBody,
} from './loader';
import * as render from './render';

const PORT = Number(process.env.PORT ?? 4000);
const HOSTNAME = process.env.HOST ?? '127.0.0.1';

interface RenderResult {
  status: number;
  contentType: string;
  body: string;
  extraHeaders?: Record<string, string>;
}

function ok(body: string, contentType = 'text/html; charset=utf-8'): RenderResult {
  return { status: 200, contentType, body };
}

function notFound(): RenderResult {
  return { status: 404, contentType: 'text/html; charset=utf-8', body: render.notFoundPage() };
}

function methodNotAllowed(): RenderResult {
  return {
    status: 405,
    contentType: 'text/html; charset=utf-8',
    body: render.methodNotAllowedPage(),
    extraHeaders: { allow: 'GET, HEAD' },
  };
}

function readExistingFile(filePath: string | undefined): string | null {
  if (!filePath || !fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

/**
 * Pure routing + rendering, split out from the Bun.serve wiring below so
 * it can be exercised directly in tests without opening a real socket.
 * GET and HEAD share this; the caller decides whether to include the body.
 */
export function route(pathname: string): RenderResult {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return ok(render.homePage(BOOKS));
  }

  const book = findBook(segments[0]);
  if (!book) return notFound();

  if (segments.length === 1) {
    const individualCount = loadIndividuals(book.individualsDir).length;
    const sourceCount = loadSources(book.sourcesDir).length;
    const diagramLinks: { md?: string } = {};
    if (book.diagram && fs.existsSync(book.diagram.md)) {
      diagramLinks.md = `/${book.slug}/diagram.md`;
    }
    return ok(render.bookOverviewPage(book, individualCount, sourceCount, diagramLinks));
  }

  if (segments.length === 2 && segments[1] === 'individuals') {
    return ok(render.individualsListPage(book, loadIndividuals(book.individualsDir)));
  }

  if (segments.length === 2 && segments[1] === 'sources') {
    return ok(render.sourcesListPage(book, loadSources(book.sourcesDir)));
  }

  // Read-only pass-through of the already-generated wave-W4 static diagram
  // Markdown file (tree/diagrams/*.md): this never (re)generates it, it
  // only serves bytes that already exist on disk, same "regenerate with
  // npm run tree:diagrams, don't hand-edit" ownership as before.
  //
  // Deliberately no `/:book/diagram.html` route: that sibling file embeds a
  // `<script type="module">` CDN import for Mermaid (tree/diagrams/*.html),
  // and this window's hard scope lock is "zero <script> tags anywhere" —
  // proxying that file through this server would make that claim false on
  // a route this wave added (flagged in the PR #13 review). The `.html`
  // file is still directly reachable from the repo / `file://`, same as
  // before wave W6 existed; this window simply does not add an HTTP path
  // to it.
  if (segments.length === 2 && segments[1] === 'diagram.md') {
    const text = readExistingFile(book.diagram?.md);
    return text === null ? notFound() : ok(text, 'text/markdown; charset=utf-8');
  }

  if (segments.length === 3 && segments[1] === 'individuals') {
    const indi = loadIndividualsWithBody(book.individualsDir).find((i) => i.id === segments[2]);
    return indi ? ok(render.individualDetailPage(book, indi)) : notFound();
  }

  if (segments.length === 3 && segments[1] === 'sources') {
    const source = loadSourcesWithBody(book.sourcesDir).find((s) => s.id === segments[2]);
    return source ? ok(render.sourceDetailPage(book, source)) : notFound();
  }

  return notFound();
}

export function handleRequest(req: Request): Response {
  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const result = methodNotAllowed();
    return new Response(result.body, {
      status: result.status,
      headers: { 'content-type': result.contentType, ...result.extraHeaders },
    });
  }

  const url = new URL(req.url);
  const result = route(url.pathname);
  return new Response(method === 'HEAD' ? null : result.body, {
    status: result.status,
    headers: { 'content-type': result.contentType, ...result.extraHeaders },
  });
}

if (import.meta.main) {
  const server = Bun.serve({ hostname: HOSTNAME, port: PORT, fetch: handleRequest });
  console.log(
    `Read-only genealogy wiki window listening on http://${server.hostname}:${server.port} ` +
      '(GET/HEAD only; no writes; issue #6 stays open — see server/README.md).'
  );
}
