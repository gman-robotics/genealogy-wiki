/*
 * Deterministic next-ID allocation for the W7 tools, shared with
 * agent/conventions.md's "Identifiers" rule: IDs are permanent and never
 * reused, even across a merge (see resolve-identity.ts).
 */

import fs from 'node:fs';

// agent/standards/fixtures/README.md reserves I9001/I9002/S9001/S9002 for
// the wave W1-W3 Thistledown fixtures "and must never be reused for real
// data" — S9002 in particular has no file on disk today, so a naive
// "max used id in this directory + 1" scan would happily hand it out to a
// brand-new attach-evidence source. Folding this reserved set into every
// next-id scan (alongside whatever ids are actually present on disk) keeps
// that promise even though this wave writes fresh fixture-only sources
// into the same I9xxx/S9xxx Thistledown range.
export const RESERVED_FIXTURE_IDS = ['I9001', 'I9002', 'S9001', 'S9002'];

export function nextIdInDir(dir: string, prefix: 'I' | 'S', reservedExtra: string[] = RESERVED_FIXTURE_IDS): string {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.md')) : [];
  let max = 0;
  const scan = (name: string) => {
    const m = new RegExp(`^${prefix}(\\d+)`).exec(name);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  };
  for (const f of files) scan(f);
  for (const r of reservedExtra) scan(r);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
