/*
 * The "no FamilySearch/Ancestry/Find a Grave sync" lock, for the
 * attach-evidence tool's `--source-url` input.
 *
 * This deliberately duplicates (rather than imports)
 * `server/render.ts`'s `DISALLOWED_EXTERNAL_HOSTS` list and its
 * protocol-relative/trailing-dot-safe URL parsing. The two modules enforce
 * the same three-site denylist for two different reasons — server/render.ts
 * decides whether a URL is safe to print as a clickable `<a href>` on the
 * read-only window, this module decides whether a URL is safe to cite as
 * a new source at all — and wave W6's own hard lock is that the read-only
 * window stays read-only. Keeping tools/ and server/ as two independent
 * module graphs (neither ever `require`/`import`s the other) means nothing
 * this write-capable wave does can be mistaken for "W7 modified the W6
 * server", even though the underlying host list is intentionally the same.
 */
const DISALLOWED_EXTERNAL_HOSTS = [
  'familysearch.org',
  'familysearch.com',
  'ancestry.com',
  'ancestry.co.uk',
  'findagrave.com',
  'findagrave.org',
];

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
  return DISALLOWED_EXTERNAL_HOSTS.some(
    (blocked) => hostname === blocked || hostname.endsWith(`.${blocked}`)
  );
}
