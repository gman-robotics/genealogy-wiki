/*
 * HTML rendering for the wave-W6 read-only web window (issue #12).
 *
 * Hard scope locks from the ticket, enforced here:
 *   - No fact-table edit affordances: no <form>, no method="post"/"put"/
 *     "delete" anywhere in this file, no "attach" / "correct" / "merge"
 *     verbs on any link or button label.
 *   - No FamilySearch / Ancestry / Find a Grave outbound links — see
 *     `isDisallowedExternalHost` below, applied to every `url:` field
 *     before it is ever turned into an <a href>.
 *   - No living-person private details: the frontmatter birth/death
 *     date/place cells are withheld directly in individualDetailPage /
 *     individualsListPage (matching the same "Living" convention wave
 *     W3/W4 already use), AND the entire free-text Markdown `body` is
 *     withheld too (`bodySectionFor`) — the body is unstructured prose, so
 *     there is no reliable way to redact just the dates out of it.
 *   - No in-page model, chat, or API keys: this file never emits a
 *     <script> tag at all.
 */

import type { Individual, IndividualWithBody, Source, SourceWithBody, BookConfig } from './loader';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Defense in depth against the ticket's explicit "No FamilySearch/Ancestry/
// FindAGrave" rule: even though no committed source currently sets `url:`
// to one of these, a future source file could, and this window must never
// turn that into a clickable outbound link. Matches on the registrable
// domain (and any subdomain of it), not a substring, so e.g.
// "notancestry.com" is not falsely blocked and "sub.ancestry.com" is caught.
// Includes the common ccTLD/alt-TLD aliases flagged in the PR #13 review
// (ancestry.co.uk, findagrave.org, familysearch.com), not just the ".com"/
// ".org" spellings each site is best known by.
const DISALLOWED_EXTERNAL_HOSTS = [
  'familysearch.org',
  'familysearch.com',
  'ancestry.com',
  'ancestry.co.uk',
  'findagrave.com',
  'findagrave.org',
];

// `new URL(rawUrl)` throws on a protocol-relative URL ("//host/path"), and
// the PR #13 review found that the previous code treated that thrown error
// as "not blocked" — the exact same fail-open bug applied to a trailing-dot
// FQDN (`https://www.ancestry.com./x` parses fine, but its hostname is
// `www.ancestry.com.`, which never equalled or ended with `.ancestry.com`).
// This resolves protocol-relative URLs against an https base (this window
// is only ever served over http(s), never `file://`, so that is the correct
// resolution a browser would perform) and strips trailing dots before the
// denylist comparison, so both bypasses are closed at the parsing step
// rather than patched ad hoc at the comparison step.
function parseAbsoluteHttpUrl(rawUrl: string): URL | null {
  if (!rawUrl) return null;
  const candidate = rawUrl.trim();
  const normalized = candidate.startsWith('//') ? `https:${candidate}` : candidate;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }
  // `javascript:`/`data:`/`vbscript:` etc. parse as valid URLs with an empty
  // hostname, so they were never caught by the denylist check at all and
  // fell straight through to renderUrl as a "safe, not on the list" link —
  // restricting this window to only ever resolving http(s) URLs closes that
  // hole regardless of what's on DISALLOWED_EXTERNAL_HOSTS.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url;
}

function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.+$/, '');
}

export function isDisallowedExternalHost(rawUrl: string): boolean {
  const url = parseAbsoluteHttpUrl(rawUrl);
  if (!url) return false;
  const hostname = normalizeHostname(url.hostname);
  return DISALLOWED_EXTERNAL_HOSTS.some(
    (blocked) => hostname === blocked || hostname.endsWith(`.${blocked}`)
  );
}

function pageShell(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 72rem; padding: 0 1rem; color: #1a1a1a; background: #fff; }
      header.site { border-bottom: 2px solid #eee; margin-bottom: 1.5rem; padding-bottom: 0.75rem; }
      header.site h1 { margin: 0 0 0.25rem; font-size: 1.4rem; }
      .banner { background: #fff8e1; border: 1px solid #e6d38a; border-radius: 6px; padding: 0.6rem 0.9rem; font-size: 0.9rem; margin-bottom: 1.25rem; color: #6b5a1e; }
      nav.crumbs { font-size: 0.9rem; margin-bottom: 1rem; color: #555; }
      nav.crumbs a { color: #2980b9; }
      table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
      th, td { border: 1px solid #ddd; padding: 0.45rem 0.6rem; text-align: left; vertical-align: top; font-size: 0.95rem; }
      th { background: #fafafa; }
      dl.fields { display: grid; grid-template-columns: 12rem 1fr; gap: 0.35rem 1rem; margin: 1rem 0; }
      dl.fields dt { font-weight: 600; color: #444; }
      dl.fields dd { margin: 0; }
      .living-note { color: #1abc9c; font-style: italic; }
      pre.body-text { background: #fafafa; border-radius: 8px; padding: 1rem; overflow: auto; white-space: pre-wrap; line-height: 1.5; }
      footer.site { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #eee; font-size: 0.85rem; color: #777; }
      a { color: #2980b9; }
    </style>
  </head>
  <body>
    <header class="site">
      <h1><a href="/">Genealogy Wiki — Read-only window</a></h1>
      <div class="banner">
        This is a read-only browser over this repository's Markdown files. There is no editing,
        no attach/correct/merge action, no sign-in, and no outbound link to FamilySearch, Ancestry,
        or Find a Grave anywhere on this page. There is no chat box or in-page model here either —
        to ask the project's agent a question, use its normal (separate) channel.
      </div>
    </header>
    ${bodyHtml}
    <footer class="site">
      Generated at request time from Markdown under this repository (wave W6, issue
      <a href="https://github.com/gman-robotics/genealogy-wiki/issues/12">#12</a>). The Markdown files
      remain the single source of truth; this page never writes to them.
    </footer>
  </body>
</html>
`;
}

function crumbs(parts: Array<{ href: string; label: string }>): string {
  const items = parts.map((p, i) =>
    i === parts.length - 1
      ? `<span>${escapeHtml(p.label)}</span>`
      : `<a href="${escapeHtml(p.href)}">${escapeHtml(p.label)}</a>`
  );
  return `<nav class="crumbs">${items.join(' &raquo; ')}</nav>`;
}

// Turns the Markdown body's `[[I0001]]` / `[[S0001]]` wikilinks
// (agent/schema.md's documented convention) into real links to this same
// book's individual/source pages, so prose ("Spouse(s): [[I9002]] ...")
// is itself a way to browse the tree, not just the frontmatter table.
// Operates on already-HTML-escaped text; the wikilink token itself
// contains no characters `escapeHtml` would have touched, so this is safe
// to run as a second pass without risking a double-escape or an injection
// through the ID capture group (bounded to the exact schema ID grammar).
export function linkifyWikilinksAndText(rawBody: string, book: BookConfig): string {
  const escaped = escapeHtml(rawBody);
  return escaped.replace(/\[\[(I\d{4,}|S\d{4,})\]\]/g, (match, id: string) => {
    const kind = id[0] === 'I' ? 'individuals' : 'sources';
    return `<a href="/${book.slug}/${kind}/${id}">${match}</a>`;
  });
}

function idLinks(ids: string[], book: BookConfig, kind: 'individuals' | 'sources'): string {
  if (!ids || ids.length === 0) return '<em>none</em>';
  return ids
    .map((id) => `<a href="/${book.slug}/${kind}/${escapeHtml(id)}">${escapeHtml(id)}</a>`)
    .join(', ');
}

function renderUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (isDisallowedExternalHost(rawUrl)) {
    return `<em>(external link to a disallowed site omitted — this window never links to FamilySearch, Ancestry, or Find a Grave)</em>`;
  }
  const url = parseAbsoluteHttpUrl(rawUrl);
  if (!url) {
    // Anything that isn't a resolvable http(s) URL — plain citation text,
    // a relative path, `javascript:`/`data:`/other schemes, or an
    // unparseable protocol-relative host — is only ever printed as escaped
    // text, never emitted as an `href`. This is the fail-closed default the
    // old code's line-44 comment claimed but did not implement.
    return escapeHtml(rawUrl);
  }
  return `<a href="${escapeHtml(url.toString())}" rel="noopener noreferrer">${escapeHtml(rawUrl)}</a>`;
}

export function homePage(books: BookConfig[]): string {
  const rows = books
    .map(
      (b) => `<tr>
        <td><a href="/${b.slug}">${escapeHtml(b.title)}</a></td>
        <td>${escapeHtml(b.description)}</td>
      </tr>`
    )
    .join('\n');
  return pageShell(
    'Genealogy Wiki — Read-only window',
    `<p>Browse the Markdown tree(s) in this repository. Reads only — nothing here can write a file.</p>
     <table>
       <thead><tr><th>Book</th><th>Description</th></tr></thead>
       <tbody>${rows}</tbody>
     </table>`
  );
}

export function bookOverviewPage(
  book: BookConfig,
  individualCount: number,
  sourceCount: number,
  diagramLinks: { md?: string }
): string {
  // No HTML-diagram link here: the wave-W4 `.html` diagram embeds a Mermaid
  // CDN `<script>`, which this window's "zero <script> tags anywhere" lock
  // forbids serving through an HTTP route it owns (server/index.ts). The
  // Markdown/Mermaid source (no script) is still linked below; the `.html`
  // rendering remains reachable directly from the repo (tree/diagrams/),
  // just not proxied here.
  const diagramHtml = diagramLinks.md
    ? `<p>Static wave-W4 tree diagram (already generated, not regenerated by this page):
         <a href="${escapeHtml(diagramLinks.md)}">Markdown/Mermaid</a> —
         the rendered-SVG <code>.html</code> version lives alongside it under
         <code>tree/diagrams/</code> in the repo; open it directly (not served by this
         window, since it embeds a Mermaid CDN script — see server/README.md).
       </p>`
    : '';
  return pageShell(
    book.title,
    `${crumbs([{ href: '/', label: 'Books' }, { href: `/${book.slug}`, label: book.title }])}
     <p>${escapeHtml(book.description)}</p>
     ${diagramHtml}
     <ul>
       <li><a href="/${book.slug}/individuals">Individuals (${individualCount})</a></li>
       <li><a href="/${book.slug}/sources">Sources (${sourceCount})</a></li>
     </ul>`
  );
}

export function individualsListPage(book: BookConfig, individuals: Individual[]): string {
  const rows = individuals
    .map((i) => {
      const dates = i.living ? '<span class="living-note">Living</span>' : `${escapeHtml(i.birth ?? '')} – ${escapeHtml(i.death ?? '')}`;
      return `<tr>
        <td><a href="/${book.slug}/individuals/${escapeHtml(i.id)}">${escapeHtml(i.id)}</a></td>
        <td>${escapeHtml(i.name)}</td>
        <td>${escapeHtml(i.gender)}</td>
        <td>${dates}</td>
        <td>${escapeHtml(i.confidence)}</td>
        <td>${escapeHtml(i.research_status)}</td>
      </tr>`;
    })
    .join('\n');
  return pageShell(
    `${book.title} — Individuals`,
    `${crumbs([
      { href: '/', label: 'Books' },
      { href: `/${book.slug}`, label: book.title },
      { href: `/${book.slug}/individuals`, label: 'Individuals' },
    ])}
     <table>
       <thead><tr><th>ID</th><th>Name</th><th>Gender</th><th>Birth – Death</th><th>Confidence</th><th>Research status</th></tr></thead>
       <tbody>${rows || '<tr><td colspan="6"><em>No individuals found.</em></td></tr>'}</tbody>
     </table>`
  );
}

// Living-person privacy applies to the whole page, not just the frontmatter
// table: the Markdown `body` (narrative prose) is free text an agent or
// human wrote directly into the file, and it is not parsed into structured
// fields at all — there is no reliable way to scrub only the "dates" out of
// arbitrary prose without a false sense of safety. Per PR #13's review
// (a `living: true` file whose body says "Birth: 1995-06-15, Secret Town"
// leaked both on `GET .../individuals/:id`), this withholds the entire body
// for a living individual rather than attempting a partial redaction, the
// same "withhold, don't try to launder" posture wave W3's GEDCOM exporter
// already takes for BIRT/DEAT.
function bodySectionFor(book: BookConfig, entity: { living?: boolean; body: string }): string {
  if (entity.living) {
    return `<h3>Markdown body</h3>
     <p class="living-note">Living — Markdown body withheld (may contain vital-event dates/places not captured in frontmatter; see agent/conventions.md "Living Persons").</p>`;
  }
  return `<h3>Markdown body</h3>
     <pre class="body-text">${linkifyWikilinksAndText(entity.body, book)}</pre>`;
}

export function individualDetailPage(book: BookConfig, indi: IndividualWithBody): string {
  const birthCell = indi.living ? '<span class="living-note">Living — private details withheld</span>' : escapeHtml(indi.birth ?? '(unknown)');
  const deathCell = indi.living ? '<span class="living-note">Living</span>' : escapeHtml(indi.death ?? '(unknown)');
  const birthPlaceCell = indi.living ? '<span class="living-note">Living</span>' : escapeHtml(indi.birth_place || '');
  const deathPlaceCell = indi.living ? '<span class="living-note">Living</span>' : escapeHtml(indi.death_place || '');

  return pageShell(
    `${indi.name || indi.id} (${indi.id})`,
    `${crumbs([
      { href: '/', label: 'Books' },
      { href: `/${book.slug}`, label: book.title },
      { href: `/${book.slug}/individuals`, label: 'Individuals' },
      { href: `/${book.slug}/individuals/${indi.id}`, label: indi.id },
    ])}
     <h2>${escapeHtml(indi.name)} (${escapeHtml(indi.id)})</h2>
     <dl class="fields">
       <dt>Full name</dt><dd>${escapeHtml(indi.fullname || indi.name)}</dd>
       <dt>Gender</dt><dd>${escapeHtml(indi.gender)}</dd>
       <dt>Birth</dt><dd>${birthCell}</dd>
       <dt>Birth place</dt><dd>${birthPlaceCell}</dd>
       <dt>Death</dt><dd>${deathCell}</dd>
       <dt>Death place</dt><dd>${deathPlaceCell}</dd>
       <dt>Parents</dt><dd>${idLinks(indi.parents, book, 'individuals')}</dd>
       <dt>Spouses</dt><dd>${idLinks(indi.spouses, book, 'individuals')}</dd>
       <dt>Children</dt><dd>${idLinks(indi.children, book, 'individuals')}</dd>
       <dt>Sources</dt><dd>${idLinks(indi.sources, book, 'sources')}</dd>
       <dt>Confidence</dt><dd>${escapeHtml(indi.confidence)}</dd>
       <dt>Research status</dt><dd>${escapeHtml(indi.research_status)}</dd>
     </dl>
     ${bodySectionFor(book, indi)}`
  );
}

export function sourcesListPage(book: BookConfig, sources: Source[]): string {
  const rows = sources
    .map(
      (s) => `<tr>
        <td><a href="/${book.slug}/sources/${escapeHtml(s.id)}">${escapeHtml(s.id)}</a></td>
        <td>${escapeHtml(s.title)}</td>
        <td>${escapeHtml(s.type)}</td>
        <td>${escapeHtml(s.quality)}</td>
        <td>${escapeHtml(s.confidence)}</td>
      </tr>`
    )
    .join('\n');
  return pageShell(
    `${book.title} — Sources`,
    `${crumbs([
      { href: '/', label: 'Books' },
      { href: `/${book.slug}`, label: book.title },
      { href: `/${book.slug}/sources`, label: 'Sources' },
    ])}
     <table>
       <thead><tr><th>ID</th><th>Title</th><th>Type</th><th>Quality</th><th>Confidence</th></tr></thead>
       <tbody>${rows || '<tr><td colspan="5"><em>No sources found.</em></td></tr>'}</tbody>
     </table>`
  );
}

export function sourceDetailPage(book: BookConfig, source: SourceWithBody): string {
  return pageShell(
    `${source.title || source.id} (${source.id})`,
    `${crumbs([
      { href: '/', label: 'Books' },
      { href: `/${book.slug}`, label: book.title },
      { href: `/${book.slug}/sources`, label: 'Sources' },
      { href: `/${book.slug}/sources/${source.id}`, label: source.id },
    ])}
     <h2>${escapeHtml(source.title)} (${escapeHtml(source.id)})</h2>
     <dl class="fields">
       <dt>Type</dt><dd>${escapeHtml(source.type)}</dd>
       <dt>Date</dt><dd>${escapeHtml(source.date ?? '')}</dd>
       <dt>Place</dt><dd>${escapeHtml(source.place)}</dd>
       <dt>Repository</dt><dd>${escapeHtml(source.repository)}</dd>
       <dt>URL</dt><dd>${renderUrl(source.url)}</dd>
       <dt>Quality</dt><dd>${escapeHtml(source.quality)}</dd>
       <dt>Confidence</dt><dd>${escapeHtml(source.confidence)}</dd>
       <dt>People referenced</dt><dd>${idLinks(source.people, book, 'individuals')}</dd>
     </dl>
     ${bodySectionFor(book, source)}`
  );
}

export function notFoundPage(): string {
  return pageShell('Not found', '<p>Nothing here. <a href="/">Back to the book list</a>.</p>');
}

export function methodNotAllowedPage(): string {
  return pageShell(
    'Method not allowed',
    '<p>This window is read-only: only GET/HEAD requests are served. ' +
      'There is no attach/correct/merge action or any other write endpoint here. ' +
      '<a href="/">Back to the book list</a>.</p>'
  );
}
