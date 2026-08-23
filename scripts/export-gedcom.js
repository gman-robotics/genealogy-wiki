#!/usr/bin/env node
'use strict';

/*
 * Markdown tree -> GEDCOM 7.0.18 exporter — wave W3 (issue #4), under the
 * confirmed wave order in issue #6 (W1 -> W2 -> W3 -> W4 -> W5).
 *
 * Reads the existing `individuals/*.md` + `sources/*.md` Markdown tree (the
 * schema in agent/schema.md, which is the source of truth per
 * agent/conventions.md's "Export Expectations") and renders it as GEDCOM
 * 7.0.18 text that `scripts/lint-gedcom.js` (`npm run lint:gedcom`) accepts:
 * every tag used here is a standard GEDCOM 7.0.18 tag
 * (scripts/gedcom-v7-tags.json) — nothing invented, no GEDCOM X, no fake
 * standard. See agent/standards/gedcom.md for the cited structures this
 * mirrors (PERSONAL_NAME_STRUCTURE, PLACE_STRUCTURE, FAMILY_RECORD,
 * SOURCE_RECORD).
 *
 * Deliberately NOT here (out of this wave's locked scope):
 *   - No web UI (W4), no separate family repo (W5).
 *   - No BCG GPS "reasonably exhaustive research" judgment — this only
 *     transcribes whatever confidence/research_status/sources already exist
 *     in the Markdown; it never assesses or upgrades them.
 *   - Never invents an individual, source, or relationship: if a directory
 *     has zero `*.md` files, the export is a minimal `HEAD`/`TRLR` file with
 *     no INDI/FAM/SOUR records at all (see `exportGedcom` with empty input).
 *   - Living-person privacy: an individual with `living: true` never has its
 *     BIRT/DEAT dates or places exported, regardless of what the Markdown
 *     frontmatter contains (defense in depth for agent/conventions.md's
 *     "Living Persons" rules).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const GEDCOM_VERSION = '7.0.18';

const MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

// ---------------------------------------------------------------------------
// Minimal YAML-frontmatter parsing (flat `key: value` / `key: [a, b]` only —
// exactly what agent/schema.md's frontmatter uses). Kept hand-rolled rather
// than pulling in a YAML dependency, matching this repo's zero-runtime-deps
// policy (see scripts/lint-gedcom.js).
// ---------------------------------------------------------------------------

function stripQuotes(value) {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

function parseScalarOrList(raw) {
  const value = raw.trim();
  if (value === '') return null;
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    if (inner === '') return [];
    return inner
      .split(',')
      .map((s) => stripQuotes(s.trim()))
      .filter((s) => s.length > 0);
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  return stripQuotes(value);
}

function parseFrontmatter(text, sourceLabel) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) {
    throw new Error(
      `${sourceLabel}: missing YAML frontmatter (expected a leading "---" ... "---" block per agent/schema.md).`
    );
  }
  const [, yamlBlock, body] = m;
  const data = {};
  for (const rawLine of yamlBlock.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    const lm = /^([A-Za-z0-9_]+):\s?(.*)$/.exec(rawLine);
    if (!lm) continue;
    data[lm[1]] = parseScalarOrList(lm[2]);
  }
  return { data, body };
}

// ---------------------------------------------------------------------------
// Loading individuals/*.md and sources/*.md
// ---------------------------------------------------------------------------

function idSortKey(id) {
  const digits = String(id || '').replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function asList(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function normalizeIndividual(data, sourceLabel) {
  if (!data.id) {
    throw new Error(`${sourceLabel}: individual frontmatter is missing required "id" field.`);
  }
  return {
    id: data.id,
    name: data.name || '',
    fullname: data.fullname || '',
    surname: data.surname || '',
    gender: data.gender || '',
    birth: data.birth || null,
    birth_place: data.birth_place || '',
    death: data.death || null,
    death_place: data.death_place || '',
    parents: asList(data.parents),
    spouses: asList(data.spouses),
    children: asList(data.children),
    confidence: data.confidence || '',
    research_status: data.research_status || '',
    sources: asList(data.sources),
    living: data.living === true,
  };
}

function normalizeSource(data, sourceLabel) {
  if (!data.id) {
    throw new Error(`${sourceLabel}: source frontmatter is missing required "id" field.`);
  }
  return {
    id: data.id,
    title: data.title || '',
    type: data.type || '',
    date: data.date || null,
    place: data.place || '',
    repository: data.repository || '',
    url: data.url || '',
    quality: data.quality || '',
    confidence: data.confidence || '',
    people: asList(data.people),
  };
}

function readMarkdownDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort()
    .map((f) => {
      const filePath = path.join(dir, f);
      const text = fs.readFileSync(filePath, 'utf8');
      const { data } = parseFrontmatter(text, filePath);
      return { data, filePath };
    });
}

function loadIndividuals(dir) {
  return readMarkdownDir(dir)
    .map(({ data, filePath }) => normalizeIndividual(data, filePath))
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

function loadSources(dir) {
  return readMarkdownDir(dir)
    .map(({ data, filePath }) => normalizeSource(data, filePath))
    .sort((a, b) => idSortKey(a.id) - idSortKey(b.id));
}

// ---------------------------------------------------------------------------
// Rendering helpers
// ---------------------------------------------------------------------------

// GEDCOM line payloads are single-line; guard against stray CR/LF in
// frontmatter values rather than emitting a line that would fail the
// linter's own LINE_RE grammar check.
function sanitizePayload(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

// Renders `name`/`surname` into the PERSONAL_NAME_STRUCTURE `PersonalName`
// grammar (agent/standards/gedcom.md #1): 0 slashes, or exactly 2 around the
// surname. Prefers an explicit `surname` override; otherwise splits `name`
// on its last space (documented heuristic — see agent/schema.md).
function splitPersonalName(indi) {
  if (indi.surname) {
    const given = (indi.name || indi.fullname || '')
      .split(indi.surname)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { given, surname: indi.surname };
  }
  const name = (indi.name || indi.fullname || '').trim();
  if (!name) return { given: '', surname: '' };
  const parts = name.split(/\s+/);
  if (parts.length === 1) return { given: parts[0], surname: '' };
  return { given: parts.slice(0, -1).join(' '), surname: parts[parts.length - 1] };
}

function renderNameLine(indi) {
  const { given, surname } = splitPersonalName(indi);
  if (surname) {
    const payload = `${given ? given + ' ' : ''}/${sanitizePayload(surname)}/`;
    return sanitizePayload(payload) ? payload : null;
  }
  if (given) return sanitizePayload(given);
  return null;
}

// Formats a schema `birth`/`death` value (ISO date, year-only, or free text)
// into a GEDCOM DATE payload, or a PHRASE fallback for anything that isn't
// one of the two structured forms agent/schema.md documents. Returns null
// for no value.
function formatGedcomDate(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) {
    const [, y, mo, d] = iso;
    const monthIdx = parseInt(mo, 10) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return { payload: `${parseInt(d, 10)} ${MONTHS[monthIdx]} ${y}` };
    }
  }
  const yearOnly = /^\d{3,4}$/.exec(value);
  if (yearOnly) return { payload: value };
  // Free text (e.g. "circa 1850") isn't a valid DateValue payload on its own;
  // DATE_VALUE's PHRASE substructure is the spec-sanctioned way to carry it.
  return { payload: '', phrase: sanitizePayload(value) };
}

function pushEvent(lines, tag, dateRaw, placeRaw) {
  const date = formatGedcomDate(dateRaw);
  const place = placeRaw ? sanitizePayload(placeRaw) : '';
  if (!date && !place) return;
  lines.push(`1 ${tag}`);
  if (date) {
    if (date.phrase) {
      lines.push('2 DATE');
      lines.push(`3 PHRASE ${date.phrase}`);
    } else if (date.payload) {
      lines.push(`2 DATE ${date.payload}`);
    }
  }
  if (place) lines.push(`2 PLAC ${place}`);
}

function renderIndividual(indi, ctx) {
  const lines = [`0 @${indi.id}@ INDI`];

  const nameLine = renderNameLine(indi);
  if (nameLine) lines.push(`1 NAME ${nameLine}`);
  if (indi.gender) lines.push(`1 SEX ${sanitizePayload(indi.gender)}`);

  if (indi.living) {
    if (indi.birth || indi.death || indi.birth_place || indi.death_place) {
      lines.push(
        '1 NOTE Living — vital-event dates and places withheld from this export per repository privacy conventions (agent/conventions.md).'
      );
    }
  } else {
    pushEvent(lines, 'BIRT', indi.birth, indi.birth_place);
    pushEvent(lines, 'DEAT', indi.death, indi.death_place);
  }

  for (const famId of ctx.famcByIndi.get(indi.id) || []) {
    lines.push(`1 FAMC @${famId}@`);
  }
  for (const famId of ctx.famsByIndi.get(indi.id) || []) {
    lines.push(`1 FAMS @${famId}@`);
  }

  for (const sourceId of indi.sources) {
    if (!ctx.sourceIds.has(sourceId)) {
      ctx.warn(
        `Individual ${indi.id} lists source "${sourceId}" in its sources: [] frontmatter, but no sources/${sourceId}-*.md file was loaded; skipping that SOUR citation.`
      );
      continue;
    }
    lines.push(`1 SOUR @${sourceId}@`);
  }

  // agent/conventions.md "Export Expectations": map confidence/research_status
  // into notes where the target format allows — GEDCOM 7 has no dedicated
  // structure for either, and NOTE is unconstrained free text.
  const noteParts = [];
  if (indi.confidence) noteParts.push(`Confidence: ${indi.confidence}`);
  if (indi.research_status) noteParts.push(`Research status: ${indi.research_status}`);
  if (noteParts.length) lines.push(`1 NOTE ${sanitizePayload(noteParts.join('; '))}`);

  return lines;
}

function renderFamily(fam) {
  const lines = [`0 @${fam.id}@ FAM`];
  if (fam.husbandId) lines.push(`1 HUSB @${fam.husbandId}@`);
  if (fam.wifeId) lines.push(`1 WIFE @${fam.wifeId}@`);
  for (const childId of fam.childIds) {
    lines.push(`1 CHIL @${childId}@`);
  }
  return lines;
}

function renderSource(source) {
  const lines = [`0 @${source.id}@ SOUR`];
  if (source.title) lines.push(`1 TITL ${sanitizePayload(source.title)}`);
  const noteParts = [];
  if (source.type) noteParts.push(`Type: ${source.type}`);
  if (source.quality) noteParts.push(`Quality: ${source.quality}`);
  if (source.confidence) noteParts.push(`Confidence: ${source.confidence}`);
  if (source.date) noteParts.push(`Date: ${source.date}`);
  if (source.place) noteParts.push(`Place: ${source.place}`);
  if (source.repository) noteParts.push(`Repository: ${source.repository}`);
  if (source.url) noteParts.push(`URL: ${source.url}`);
  if (noteParts.length) lines.push(`1 NOTE ${sanitizePayload(noteParts.join('; '))}`);
  return lines;
}

// ---------------------------------------------------------------------------
// Family grouping — derives FAMILY_RECORD (`FAM`) units from the Markdown
// tree's flat `spouses: []` / `parents: []` / `children: []` ID lists
// (agent/conventions.md "Relationships"). See agent/standards/gedcom.md #3:
// a FAM record has at most one direct HUSB and one direct WIFE.
// ---------------------------------------------------------------------------

function familyKey(ids) {
  return Array.from(new Set(ids)).sort().join('|');
}

function buildFamilies(individuals, warn) {
  const byId = new Map(individuals.map((i) => [i.id, i]));
  const drafts = new Map(); // key -> { memberIds: Set, childIds: [] }

  const getOrCreate = (key, memberIds) => {
    let draft = drafts.get(key);
    if (!draft) {
      draft = { memberIds: new Set(), childIds: [] };
      drafts.set(key, draft);
    }
    for (const id of memberIds) draft.memberIds.add(id);
    return draft;
  };

  for (const indi of individuals) {
    for (const spouseId of indi.spouses) {
      if (!byId.has(spouseId)) {
        warn(
          `Individual ${indi.id} lists spouse "${spouseId}" in its spouses: [] frontmatter, but no individuals/${spouseId}-*.md file was loaded; skipping that FAM link.`
        );
        continue;
      }
      getOrCreate(familyKey([indi.id, spouseId]), [indi.id, spouseId]);
    }
  }

  for (const indi of individuals) {
    const knownParents = indi.parents.filter((id) => {
      if (byId.has(id)) return true;
      warn(
        `Individual ${indi.id} lists parent "${id}" in its parents: [] frontmatter, but no individuals/${id}-*.md file was loaded; skipping that parent link.`
      );
      return false;
    });
    if (knownParents.length === 0) continue;
    if (knownParents.length > 2) {
      throw new Error(
        `Individual ${indi.id} lists ${knownParents.length} parents (${knownParents.join(', ')}); ` +
          'GEDCOM FAMILY_RECORD supports at most one HUSB and one WIFE per FAM (agent/standards/gedcom.md #3). ' +
          'Fix the parents: [] list in the Markdown (e.g. via ASSO / a second FAM for step-relationships) rather than exporting a lossy guess.'
      );
    }
    const draft = getOrCreate(familyKey(knownParents), knownParents);
    draft.childIds.push(indi.id);
  }

  const orderedKeys = Array.from(drafts.keys()).sort((a, b) => {
    const minIdOf = (draft) =>
      Math.min(
        ...[...draft.memberIds, ...draft.childIds].map(idSortKey),
        Number.POSITIVE_INFINITY
      );
    return minIdOf(drafts.get(a)) - minIdOf(drafts.get(b));
  });

  const families = [];
  const famsByIndi = new Map();
  const famcByIndi = new Map();

  orderedKeys.forEach((key, index) => {
    const draft = drafts.get(key);
    const famId = `F${index + 1}`;
    const members = Array.from(draft.memberIds).sort((a, b) => idSortKey(a) - idSortKey(b));
    const { husbandId, wifeId } = assignSpouseRoles(members, byId);

    for (const id of members) {
      if (!famsByIndi.has(id)) famsByIndi.set(id, []);
      famsByIndi.get(id).push(famId);
    }
    for (const id of draft.childIds) {
      if (!famcByIndi.has(id)) famcByIndi.set(id, []);
      famcByIndi.get(id).push(famId);
    }

    families.push({ id: famId, husbandId, wifeId, childIds: draft.childIds.slice() });
  });

  return { families, famsByIndi, famcByIndi };
}

// Picks which of up to two family members fills the HUSB vs. WIFE slot.
// agent/standards/gedcom.md #3 is explicit that HUSB/WIFE are role labels,
// not a sex/gender declaration; gender is used here only as a deterministic
// tiebreaker (matching the W1/W2 valid.ged fixture's own Cornelius=HUSB,
// Wilhelmina=WIFE), never asserted as a claim about the person.
function assignSpouseRoles(members, byId) {
  if (members.length === 0) return { husbandId: null, wifeId: null };
  if (members.length === 1) {
    const only = members[0];
    const gender = (byId.get(only) || {}).gender;
    return gender === 'F' ? { husbandId: null, wifeId: only } : { husbandId: only, wifeId: null };
  }
  const [a, b] = members;
  const genderA = (byId.get(a) || {}).gender;
  const genderB = (byId.get(b) || {}).gender;
  if (genderB === 'M' && genderA !== 'M') return { husbandId: b, wifeId: a };
  return { husbandId: a, wifeId: b };
}

// ---------------------------------------------------------------------------
// Top-level export
// ---------------------------------------------------------------------------

function exportGedcom({ individuals = [], sources = [] } = {}) {
  const warnings = [];
  const warn = (msg) => warnings.push(msg);

  const sourceIds = new Set(sources.map((s) => s.id));
  const { families, famsByIndi, famcByIndi } = buildFamilies(individuals, warn);

  const lines = [];
  lines.push('0 HEAD');
  lines.push('1 GEDC');
  lines.push(`2 VERS ${GEDCOM_VERSION.replace(/\.\d+$/, '')}`.trim());
  // GEDC.VERS is conventionally the "7.0" family version, not the exact
  // patch (see W1/W2's own valid.ged fixtures, all "2 VERS 7.0"); the
  // specific 7.0.18 patch this exporter targets is recorded in HEAD.SOUR
  // instead, alongside the tool identity.
  lines.push('1 SOUR genealogy-wiki-export');
  lines.push('2 NAME Genealogy Wiki Markdown-to-GEDCOM Export');
  lines.push('2 VERS 0.0.0');
  lines.push(`1 NOTE Targets FamilySearch GEDCOM ${GEDCOM_VERSION}. Generated from this repository's individuals/ and sources/ Markdown tree (agent/schema.md); Markdown is the source of truth, this file is a derived export.`);
  lines.push('1 LANG en');

  for (const source of sources) lines.push(...renderSource(source));
  for (const indi of individuals) {
    lines.push(...renderIndividual(indi, { famsByIndi, famcByIndi, sourceIds, warn }));
  }
  for (const fam of families) lines.push(...renderFamily(fam));

  lines.push('0 TRLR');

  return { text: lines.join('\n') + '\n', warnings };
}

function exportFromDirs({ individualsDir, sourcesDir }) {
  return exportGedcom({
    individuals: loadIndividuals(individualsDir),
    sources: loadSources(sourcesDir),
  });
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    individualsDir: path.join(ROOT, 'individuals'),
    sourcesDir: path.join(ROOT, 'sources'),
    out: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--individuals-dir') args.individualsDir = argv[++i];
    else if (a === '--sources-dir') args.sourcesDir = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  const { text, warnings } = exportFromDirs(args);

  for (const w of warnings) console.warn(`WARN: ${w}`);

  if (args.out) {
    const outPath = path.resolve(args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, text);
    console.log(`Wrote GEDCOM ${GEDCOM_VERSION} export to ${path.relative(process.cwd(), outPath)}`);
  } else {
    process.stdout.write(text);
  }
  return 0;
}

module.exports = {
  GEDCOM_VERSION,
  parseFrontmatter,
  normalizeIndividual,
  normalizeSource,
  loadIndividuals,
  loadSources,
  splitPersonalName,
  formatGedcomDate,
  buildFamilies,
  exportGedcom,
  exportFromDirs,
};

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err.stack || err.message);
    process.exitCode = 1;
  }
}
