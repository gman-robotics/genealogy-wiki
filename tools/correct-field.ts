/*
 * Verb 2 of wave W7 (issue #14): correct a field.
 *
 * Input: an individual id, a field name, and the old/new value pair
 * (compare-and-swap, not a blind overwrite). Refuses — never guesses or
 * silently overwrites — when:
 *   - `field` is not one of `agent/schema.md`'s known individual
 *     frontmatter fields, or is the immutable `id`.
 *   - the individual id does not resolve to exactly one file (missing, or
 *     ambiguous because more than one file on disk shares that id).
 *   - the individual is `living: true` (this wave never writes
 *     living-person data — agent/conventions.md "Living Persons").
 *   - `field` is `living` itself — the flag is protected, not a
 *     correctable fact, and is refused as a target in *both* directions
 *     (marking someone living, or un-marking them) regardless of the
 *     stated old value or the person's current status.
 *   - `field` is an `'enum'` field (`gender`/`confidence`/
 *     `research_status`) and `--new` is not one of its declared values.
 *   - the file's *current* value of `field` does not equal the caller's
 *     stated `oldValue` — this is the actual "refuse if ambiguous" case:
 *     the caller's mental model of the file is stale, so applying `new`
 *     over it would silently discard whatever actually changed it.
 *
 * On success, only `field` and `updated:` are modified — nothing else in
 * the file is rewritten.
 */

import { findFilesById, readMarkdownFile, updateFrontmatterField, asList, isLivingTrue } from './lib/frontmatter-writer';
import {
  INDIVIDUAL_FIELD_TYPES,
  IMMUTABLE_INDIVIDUAL_FIELDS,
  PROTECTED_INDIVIDUAL_FIELDS,
  INDIVIDUAL_ENUM_VALUES,
} from './lib/individual-fields';
import { todayIso } from './lib/dates';
import { ToolRefusalError } from './lib/errors';
import type { FieldType } from './lib/frontmatter-writer';

export interface CorrectFieldInput {
  individualsDir: string;
  personId: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface CorrectFieldResult {
  filePath: string;
  personId: string;
  field: string;
  previousValue: unknown;
  newValue: unknown;
}

function stringifyForCompare(fieldType: FieldType, value: unknown): string {
  if (fieldType === 'list') {
    return asList(value)
      .map((v) => String(v).trim())
      .join(',');
  }
  if (fieldType === 'boolean') {
    return value ? 'true' : 'false';
  }
  return value === null || value === undefined ? '' : String(value);
}

function parseNewValueArg(field: string, fieldType: FieldType, raw: string): unknown {
  if (fieldType === 'list') {
    return raw === ''
      ? []
      : raw
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
  }
  if (fieldType === 'boolean') {
    if (raw !== 'true' && raw !== 'false') {
      throw new ToolRefusalError(`field is boolean; --new must be exactly "true" or "false", got "${raw}".`);
    }
    return raw === 'true';
  }
  if (fieldType === 'enum') {
    const allowed = INDIVIDUAL_ENUM_VALUES[field];
    if (allowed && !allowed.includes(raw)) {
      throw new ToolRefusalError(
        `refusing to correct "${field}" to invented value "${raw}" — must be one of: ${allowed.join(', ')}.`
      );
    }
  }
  return raw;
}

export function correctField(input: CorrectFieldInput): CorrectFieldResult {
  const { individualsDir, personId, field, oldValue, newValue } = input;

  if (IMMUTABLE_INDIVIDUAL_FIELDS.has(field)) {
    throw new ToolRefusalError(
      `refusing to correct immutable field "${field}" — ids are permanent per agent/conventions.md "Identifiers".`
    );
  }
  if (PROTECTED_INDIVIDUAL_FIELDS.has(field)) {
    throw new ToolRefusalError(
      `refusing to correct "${field}" — living-status is a protected flag, not a writable field, from this verb ` +
        '(agent/conventions.md "Living Persons"); it cannot be set to true or false through correct-field, in ' +
        'either direction, regardless of the stated old value.'
    );
  }
  const fieldType = INDIVIDUAL_FIELD_TYPES[field];
  if (!fieldType) {
    throw new ToolRefusalError(
      `refusing to correct unknown field "${field}" — not one of agent/schema.md's individual frontmatter fields.`
    );
  }

  const matches = findFilesById(individualsDir, personId);
  if (matches.length === 0) {
    throw new ToolRefusalError(`no individual with id "${personId}" found under ${individualsDir}.`);
  }
  if (matches.length > 1) {
    throw new ToolRefusalError(
      `refusing ambiguous correction: ${matches.length} files claim id "${personId}" (${matches.join(', ')}).`
    );
  }
  const filePath = matches[0];
  const { data } = readMarkdownFile(filePath);

  if (isLivingTrue(data.living)) {
    throw new ToolRefusalError(
      `refusing to correct a field for "${personId}": marked living: true (agent/conventions.md "Living Persons").`
    );
  }

  const currentComparable = stringifyForCompare(fieldType, data[field]);
  const oldComparable =
    fieldType === 'list' ? (oldValue === '' ? '' : oldValue.split(',').map((s) => s.trim()).join(',')) : oldValue;

  if (currentComparable !== oldComparable) {
    throw new ToolRefusalError(
      `refusing ambiguous correction: current ${field} is "${currentComparable}", not the provided old value ` +
        `"${oldComparable}" — re-read the file and retry with the actual current value instead of overwriting blind.`
    );
  }

  const parsedNewValue = parseNewValueArg(field, fieldType, newValue);
  const result = updateFrontmatterField(filePath, field, fieldType, parsedNewValue);
  updateFrontmatterField(filePath, 'updated', 'date', todayIso());

  return {
    filePath,
    personId,
    field,
    previousValue: result.previousValue,
    newValue: parsedNewValue,
  };
}
