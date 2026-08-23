# Conventions — Genealogy Wiki

> See [`agent/standards/gps.md`](standards/gps.md) for the cited standard
> behind the confidence/status/source-quality rules below, and
> [`agent/standards/gedcom.md`](standards/gedcom.md) for the cited standard
> behind name/place formatting and relationship structure.

## Identifiers

- Individuals: `I` + zero-padded number → `I0001`, `I0002`, …
- Sources: `S` + zero-padded number → `S0001`, `S0002`, …
- IDs are permanent. Never reuse an ID even if a person is later merged or deleted.
- File naming: `{ID}-{slug}.md`  
  Examples: `I0001-john-smith.md`, `S0001-1880-census-boston-smith.md`

## Confidence Tiers

| Tier          | Meaning                                                                 |
|---------------|-------------------------------------------------------------------------|
| `high`        | Multiple independent primary sources agree, or one very strong primary |
| `medium`      | Solid secondary source or single primary with minor uncertainty        |
| `low`         | Single secondary source, family tradition, or partial match            |
| `speculative` | Hypothesis only; needs confirmation                                    |

The agent must lower confidence when new conflicting evidence appears and raise it only when stronger sources are added.

## Research Status Values

- `complete` — Core facts well-sourced; no high-priority open questions for this person
- `in-progress` — Active research
- `needs-sources` — Facts exist but lack adequate citations
- `brick-wall` — Significant effort already expended with little progress
- `living` — Known or possibly living; privacy rules apply

## Living Persons

- Set `living: true`.
- Do **not** record exact birth dates, current addresses, phone numbers, or other private modern details in the shared wiki.
- Prefer year-only or “Living” for birth.
- Autonomous research prompts should skip or heavily redact living individuals.

## Relationships

- Always store relationships via ID lists (`parents`, `spouses`, `children`).
- When adding a parent–child link, update **both** the child’s `parents` list **and** the parent’s `children` list.
- Same rule for spouses (bidirectional).

## Source Quality

Prefer:
1. Primary original records (vital records, census images, church registers, passenger lists)
2. High-quality derivatives (certified copies, published vital indexes with citations)
3. Secondary (compiled genealogies, local histories) — use with caution and mark confidence accordingly

Never invent a source. If the only evidence is “family tradition,” create a source of type `other` and set confidence to `low` or `speculative`.

## Index Maintenance Rules (Agent Responsibilities)

### `indexes/research-log.md`
- Append an entry for every non-trivial search (successful **or** failed).
- Include: date, target person/line, exact query or archive, result summary, implication, next step.
- Negative results are mandatory when a promising search returns nothing.

### `indexes/open-questions.md`
- Keep high-priority questions near the top.
- When a question is resolved, move it to a “Resolved” section with date + resolving source ID(s).
- Link questions to the relevant individual IDs.

### `indexes/discrepancies.md`
- Record any material conflict (dates, places, parentage, etc.).
- Columns or sections: Person, Field, Source A, Source B, Current resolution / status.
- Do not silently pick a winner; document the decision and the reasoning.

### `indexes/unresolved-persons.md`
- Capture people mentioned in sources who lack their own individual file yet (e.g., “a sister Mary”, witnesses, neighbors who may be relatives).
- Include the source that mentions them and any identifying clues.

### `indexes/progress.md` & `indexes/brick-walls.md`
- High-level dashboard and focused hard problems.
- Update after significant research sessions.

## File Hygiene

- Keep individual and source files focused. Long stories belong in `/stories`.
- Prefer relative wikilinks: `[[I0001]]`, `[[S0001]]`.
- Update the `updated:` field whenever a meaningful change is made.
- Use consistent place names (modern + historical form when helpful).

## Export Expectations

When generating GEDCOM or JSON:
- Map confidence and research_status into notes or custom tags where the target format allows.
- Include source citations.
- Respect living-person privacy (omit or redact as needed).

Wave W3's GEDCOM 7.0.18 exporter (`scripts/export-gedcom.js`, see
`scripts/README.md` and `tree/export-notes.md`) implements these three rules
concretely: `confidence`/`research_status` land in a GEDCOM `NOTE` (no
dedicated structure exists for either), individual/source `sources:`/
`people:` become `SOUR` citations and records, and any individual with
`living: true` never has its `BIRT`/`DEAT` dates or places exported,
regardless of what the Markdown frontmatter contains.
