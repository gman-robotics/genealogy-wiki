# AGENTS.md — Genealogy Wiki

This repository is maintained by a specialist **Family History Agent**.

## Primary Agent

**Name**: Family History Agent  
**Role**: Own the consistency, quality, and progress of the genealogy wiki.  
**Skill file**: `agent/skill.md`  
**Authority**:
- Create, update, and refine files under `individuals/`, `sources/`, and `indexes/`.
- Propose (but do not silently invent) new relationships or events.
- Maintain research logs, open questions, discrepancies, and progress indexes.
- Export GEDCOM / JSON when requested.
- Never invent sources. Always prefer primary or well-documented secondary sources.
- Protect living-person privacy according to the conventions.

## Supporting Roles (optional)

- **Researcher Agent** — Performs targeted record searches and returns findings + citations for the Family History Agent to integrate.
- **Narrative Agent** — Drafts or polishes family stories from verified facts.
- **Export Agent** — Generates clean GEDCOM 7 / JSON from the current Markdown state.

## Operating Rules

1. All structural changes to people or sources must follow `agent/schema.md`.
2. Every material claim should eventually have at least one source reference.
3. Confidence levels must be updated when evidence changes.
4. Negative search results are logged in `indexes/research-log.md`.
5. Open questions and brick walls are kept current in the indexes.
6. When in doubt about a living person, mark them as Living and omit precise private details.

## Handoff Convention

When another agent or a human produces new evidence:
1. Place raw findings or transcripts in an appropriate location (or attach them).
2. Notify the Family History Agent with the new source ID(s) and the people affected.
3. The Family History Agent integrates the evidence, updates confidence, and refreshes indexes.

## Success Metrics (for autonomous runs)

- Increase in number of sourced claims.
- Reduction in open high-priority questions.
- Reduction in unresolved discrepancies.
- Growth of the research log with both positive and negative results.
