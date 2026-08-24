/*
 * Shared refusal type for wave-W7's three verb tools (issue #14, parent
 * lock issue #6 — "issue 6 stays open"). Every deliberate "no" — ambiguous
 * correction, unpicked identity merge, disallowed source host, living
 * person, unknown id/field — throws this, never a generic Error, so
 * callers (and tests) can tell "the tool refused on purpose" apart from
 * "the tool crashed."
 */
export class ToolRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolRefusalError';
  }
}
