# Schema — Genealogy Wiki

This document defines the exact fields and structure the Family History Agent is allowed to use.

> The field choices below are grounded in cited external standards — see
> [`agent/standards/gedcom.md`](standards/gedcom.md) (GEDCOM 7.0.18: name,
> place, and family/relationship structure) and
> [`agent/standards/gps.md`](standards/gps.md) (BCG Genealogical Proof
> Standard: `confidence`, `research_status`, and `sources`).

## Individual File (`individuals/Ixxxx-slug.md`)

### Required YAML Frontmatter

```yaml
---
id: I0001                          # Stable unique ID (I + 4+ digits)
name: "John Smith"                 # Primary display name
fullname: "John Michael Smith"     # Optional fuller form
gender: M                          # M | F | X | U
birth: 1842-03-12                  # ISO date or year-only (YYYY) or null
birth_place: "County Cork, Ireland"
death: 1910-08-04                  # ISO date, year, or null
death_place: "Boston, Massachusetts, USA"
parents: []                        # List of individual IDs [I0003, I0004]
spouses: []                        # List of individual IDs
children: []                       # List of individual IDs
confidence: medium                 # high | medium | low | speculative
research_status: in-progress       # complete | in-progress | brick-wall | needs-sources | living
sources: []                        # List of source IDs [S0001, S0007]
tags: []                           # Free-form tags
living: false                      # true if known or possibly living
updated: 2026-07-27                # ISO date of last meaningful change
---
```

### Optional but Recommended Fields

```yaml
baptism: 
burial_place:
occupation:
immigration:                       # year or short note
notes:                             # short structured notes (prefer body for long text)
aliases: []                        # other name forms
surname:                           # explicit surname for GEDCOM NAME export; see below
```

`surname` is only needed when `name`'s naive "last word = surname" split would be
wrong (compound/multi-word surnames, patronymics, single-word names, etc.). The
GEDCOM 7 exporter (`scripts/export-gedcom.js`, wave W3) uses it verbatim when
present, wrapping it in the `PersonalName` slash grammar (e.g. `surname:
"Van Der Berg"` → `1 NAME ... /Van Der Berg/`); otherwise it falls back to
splitting `name` on the last space.

### Body Structure (Markdown)

Recommended sections (agent may add or omit as needed):

```markdown
# John Smith (I0001)

## Summary
Short narrative overview.

## Life Events
- Birth: ...
- Marriage: ...
- Death: ...

## Family
- Parents: ...
- Spouse(s): ...
- Children: ...

## Sources & Evidence
- [[S0001]] — 1880 U.S. Census ...
- [[S0007]] — Death certificate ...

## Research Notes
Current status, open questions specific to this person, conflicting evidence.

## Stories
Links to longer narrative files in `/stories` if any.
```

## Source File (`sources/Sxxxx-slug.md`)

```yaml
---
id: S0001
title: "1880 U.S. Census, Boston, Suffolk, Massachusetts"
type: census                       # census | vital | church | newspaper | probate | military | immigration | book | dna | other
date: 1880-06-01                   # date of the record (not the creation of this file)
place: "Boston, Suffolk, Massachusetts, USA"
repository: "Ancestry / FamilySearch / NARA / ..."
url: ""                            # if digitized and publicly accessible
quality: primary                   # primary | secondary | tertiary | derivative
confidence: high                   # overall reliability of this source
people: [I0001, I0002]             # individuals referenced
created: 2026-07-27
updated: 2026-07-27
---
```

### Body

- Full citation in standard form.
- Transcription or key extracted facts.
- Image notes or page/image numbers.
- Analysis / limitations of the source.
- Links to related sources if any.

## Index Files

These are intentionally thin. The agent updates them; they are not meant to become large narrative documents.

- `indexes/unresolved-persons.md`
- `indexes/open-questions.md`
- `indexes/research-log.md`
- `indexes/discrepancies.md`
- `indexes/progress.md`
- `indexes/brick-walls.md`

Exact expected content for each is defined in `agent/conventions.md` and the agent skill.
