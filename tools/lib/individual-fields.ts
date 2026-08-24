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
