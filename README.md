# Genealogy Wiki

A lean, agent-maintained family history knowledge base.

This project combines structured person/source records with narrative stories and lightweight research indexes. It is designed so a specialist **Family History Agent** can own consistency, source quality, progress tracking, and GEDCOM/JSON export while remaining fully human-readable and Git-friendly.

## Goals

- Keep every person and every source as a small, focused Markdown file.
- Maintain high-quality citations and explicit confidence levels.
- Track research progress, open questions, discrepancies, and negative results without monolithic documents.
- Stay interoperable with conventional genealogy tools via GEDCOM (and optional JSON).
- Support both human editing and autonomous agent updates under clear rules.

## Directory Layout

```
genealogy-wiki/
├── individuals/          # One file per person (YAML frontmatter + narrative body)
├── sources/              # One file per source / citation
├── stories/              # Free-form family stories, oral histories, letters
├── media/                # Photos, scans, or pointers to external media
├── indexes/              # Thin tracking & progress files
│   ├── unresolved-persons.md
│   ├── open-questions.md
│   ├── research-log.md
│   ├── discrepancies.md
│   ├── progress.md
│   └── brick-walls.md
├── tree/                 # Structured export layer (optional)
│   ├── tree.json         # or tree.ged
│   └── export-notes.md
├── scripts/              # GEDCOM 7.0.18 fixture linter (wave W2, no runtime deps)
└── agent/
    ├── skill.md                  # Specialist agent instructions
    ├── schema.md                 # Exact field definitions
    ├── conventions.md            # Naming, IDs, confidence tiers, update rules
    ├── generate-mermaid-tree.md  # Skill: produce Mermaid diagrams for a person + N generations
    └── standards/                # Agent-readable external standards (GEDCOM, BCG GPS) + fixtures
```

## Core Principles

1. **Atomic units** — Individuals and sources are the primary objects. Everything else is derived or indexed.
2. **Evidence first** — Claims without sources are marked low-confidence or speculative.
3. **Negative results count** — Failed searches are logged so work is not repeated.
4. **Explicit uncertainty** — Confidence tiers and open questions are first-class.
5. **Privacy** — Living or possibly-living people are handled carefully (see conventions).
6. **Agent ownership** — The Family History Agent is responsible for keeping individuals, sources, and indexes consistent.

## Getting Started

1. Copy or clone this structure.
2. Read `agent/schema.md` and `agent/conventions.md`.
3. Create the first few person and source files following the schema.
4. Point your agent (or Claude / Cursor / Hermes skill) at `agent/skill.md`.
5. Maintain the indexes as research progresses (the agent will do most of this).

## Standards

This template's schema and conventions are grounded in cited, external
genealogy standards, kept agent-readable under
[`agent/standards/`](agent/standards/README.md):

- [`agent/standards/gedcom.md`](agent/standards/gedcom.md) — GEDCOM 7.0.18 (file-format structure)
- [`agent/standards/gps.md`](agent/standards/gps.md) — BCG Genealogical Proof Standard (evidence/research standard)
- [`agent/standards/fixtures/`](agent/standards/fixtures/README.md) — tiny synthetic valid/invalid examples for each cited rule

See [`agent/standards/README.md`](agent/standards/README.md) for scope and what is intentionally out of scope for this wave.

## Validation (W2)

A small, zero-dependency Node.js CI linter checks `.ged` files against the
GEDCOM 7.0.18 rules cited above (invented tags, `NAME` slash grammar, `PLAC`
jurisdiction order, `FAM` `HUSB`/`WIFE` cardinality) — see
[`scripts/README.md`](scripts/README.md). It deliberately does not judge
BCG GPS "reasonably exhaustive research" or any other GPS element; that
remains a human/agent research-judgment call.

```bash
npm test              # prove the linter against every W1/W2 fixture
npm run lint:gedcom    # strictly lint any real .ged files in the repo
```

## Export

The agent can regenerate a clean GEDCOM or JSON representation of the tree on request. Keep the Markdown files as the source of truth; treat exports as derived artifacts.

## Visualization

The repository includes a dedicated agent skill (`agent/generate-mermaid-tree.md`) that can produce Mermaid flowchart diagrams for any person plus N generations (ancestors, descendants, or both).

Example request to an agent:

```
Generate a Mermaid diagram for I0001, 3 generations, both directions, include spouses.
```

The resulting diagram can be pasted into GitHub, Obsidian, or any Mermaid-compatible Markdown viewer. Additional visualization options (Obsidian plugins such as Canvas Roots or Arbor, Graphviz, static HTML viewers) are also compatible with this data model.

## License / Usage

Designed for personal and family use. Adapt freely. MIT License.
