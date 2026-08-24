/*
 * A single, deterministic "today" formatter (ISO `YYYY-MM-DD`, matching
 * agent/schema.md's `updated:`/`created:` date fields) so every W7 tool
 * bumps `updated:` the same way instead of three slightly different
 * `Date` incantations.
 */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
