/*
 * Which `individuals/*.md` frontmatter fields (agent/schema.md) the W7
 * write tools are allowed to touch, and how each one is serialized. This
 * is the whitelist that makes correct-field's "refuse if ambiguous" also
 * mean "refuse to write a field this template never declared" — a typo'd
 * `--field birht` (or a wholesale invented field) is refused the same way
 * as a stale `--old` value, never silently added to the file.
 */

import type { FieldType } from './frontmatter-writer';

// `id` is deliberately excluded: agent/conventions.md "Identifiers" says
// ids are permanent and must never be reused/changed, even across a
// resolve-identity merge.
export const IMMUTABLE_INDIVIDUAL_FIELDS = new Set(['id']);

// `living` is a protected privacy flag (agent/conventions.md "Living
// Persons"), not a correctable/proposable genealogical fact: flipping it,
// in *either* direction, is an editorial decision about someone's privacy
// status that this wave's verbs never make. correct-field and
// attach-evidence's --conclusion-field both refuse `living` as a target
// field outright, before comparing/parsing any old/new value, so this is
// not "refuse only living:true" — a stale record can never be silently
// unmarked living either, and a correctly-deceased record can never be
// silently marked living in the first place. (Reading `living` to decide
// whether to refuse an unrelated write is unaffected — see `isLivingTrue`
// in frontmatter-writer.ts, which every W7 verb still calls.)
export const PROTECTED_INDIVIDUAL_FIELDS = new Set(['living']);

// Runtime enum-membership checks for `INDIVIDUAL_FIELD_TYPES`'s `'enum'`
// fields (agent/schema.md's `gender`/`confidence`/`research_status`
// comment columns) — correct-field's compare-and-swap only protects
// against a *stale* value, not an *invented* one, so without this a
// caller could still correct-field `confidence` to `"extremely-sure"` and
// have it written verbatim. `tags`/`sources`/etc. are `'list'` fields with
// no fixed vocabulary and are intentionally absent here.
export const INDIVIDUAL_ENUM_VALUES: Record<string, readonly string[]> = {
  gender: ['M', 'F', 'X', 'U'],
  confidence: ['high', 'medium', 'low', 'speculative'],
  research_status: ['complete', 'in-progress', 'brick-wall', 'needs-sources', 'living'],
};

export const INDIVIDUAL_FIELD_TYPES: Record<string, FieldType> = {
  name: 'string',
  fullname: 'string',
  surname: 'string',
  gender: 'enum',
  birth: 'date',
  birth_place: 'string',
  death: 'date',
  death_place: 'string',
  parents: 'list',
  spouses: 'list',
  children: 'list',
  confidence: 'enum',
  research_status: 'enum',
  sources: 'list',
  tags: 'list',
  living: 'boolean',
  updated: 'date',
  baptism: 'string',
  burial_place: 'string',
  occupation: 'string',
  immigration: 'string',
  notes: 'string',
  aliases: 'list',
};
