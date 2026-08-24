/*
 * The "no FamilySearch/Ancestry/Find a Grave sync" lock, for the
 * attach-evidence tool's `--source-url` input.
 *
 * This intentionally does NOT import `server/render.ts`'s own
 * `DISALLOWED_EXTERNAL_HOSTS` list — keeping `tools/` and `server/` as two
 * independent module graphs (neither ever `require`/`import`s the other)
 * means nothing this write-capable wave does can be mistaken for "W7
 * modified the W6 server". The two protocols are deliberately *not*
 * identical any more, though: `server/render.ts` only has to decide
 * whether a handful of *named* hosts are safe to print as a clickable
 * `<a href>` on the read-only window (a narrower, link-safety concern).
 * This module enforces this wave's actual lock — no sync with Ancestry
 * *the company* — which operates the same product under a second-level
 * "ancestry" label across many country top-level domains (`.com`,
 * `.co.uk`, `.ca`, `.com.au`, `.de`, ...). Enumerating every such TLD one
 * by one drifts the moment Ancestry launches or retires a market (the PR
 * #15 review caught `ancestry.ca`/`ancestry.com.au`/`ancestry.de` writing
 * a real citation because the old list only had the two hosts
 * `server/render.ts` happened to need); `ANCESTRY_LABEL_HOST_RE` below
 * matches the *label* itself under any TLD instead of a fixed list, so
 * this lock does not need to be revisited every time Ancestry adds a
 * market. FamilySearch/Find a Grave don't have that multi-TLD pattern
 * today, so they stay in the explicit list, alongside Ancestry-owned
 * products that don't carry the "ancestry" label at all
 * (`ancestrylibrary.com`'s sibling `ancestrylibraryedition.co.uk`, and
 * `fold3.com`).
 */
const DISALLOWED_EXTERNAL_HOSTS = [
  'familysearch.org',
  'familysearch.com',
  'findagrave.com',
  'findagrave.org',
  'ancestrylibrary.com',
  'ancestrylibraryedition.co.uk',
  'fold3.com',
];

// Matches "ancestry" as a whole registrable-domain label under any TLD
// (including multi-part ones like `.com.au`/`.co.uk`), e.g.
// `ancestry.com`, `www.ancestry.co.uk`, `search.ancestry.com.au`,
// `ancestry.de` — but not an unrelated host that merely contains the
// substring, like `notancestry.com` or `myancestry.com` (the "ancestry"
// label must be preceded by either the start of the hostname or a `.`,
// and followed immediately by its TLD dot-segments).
const ANCESTRY_LABEL_HOST_RE = /^(?:[a-z0-9-]+\.)*ancestry(?:\.[a-z]{2,})+$/;

function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.+$/, '');
}

/**
 * Resolves `rawUrl` to a `URL` only when it is an absolute `http:`/`https:`
 * URL — a protocol-relative `//host/...` string is resolved against an
 * `https:` base first (this tool never fetches anything, so `https:` is
 * just the deterministic assumption used to normalize the host), and
 * anything else (a bare path, `javascript:`/`data:`/other scheme, or an
 * unparseable string) returns `null` rather than throwing.
 */
export function parseAbsoluteHttpUrl(rawUrl: string): URL | null {
  if (!rawUrl) return null;
  const candidate = rawUrl.trim();
  const normalized = candidate.startsWith('//') ? `https:${candidate}` : candidate;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url;
}

export function isDisallowedExternalHost(rawUrl: string): boolean {
  const url = parseAbsoluteHttpUrl(rawUrl);
  if (!url) return false;
  const hostname = normalizeHostname(url.hostname);
  if (ANCESTRY_LABEL_HOST_RE.test(hostname)) return true;
  return DISALLOWED_EXTERNAL_HOSTS.some(
    (blocked) => hostname === blocked || hostname.endsWith(`.${blocked}`)
  );
}
