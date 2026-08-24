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
├── tree/                 # Structured export + visualization layer
│   ├── tree.ged          # GEDCOM 7.0.18 export, derived from individuals/+sources/ (wave W3)
│   ├── export-notes.md
│   ├── diagrams/         # Static HTML + Mermaid tree diagrams, derived from individuals/ (wave W4)
│   └── fixtures/         # Wave W3 export proof (Thistledown Markdown tree -> GEDCOM)
├── scripts/              # GEDCOM linter (W2) + GEDCOM export (W3) + Mermaid diagram generator (W4), no runtime deps
├── server/               # Read-only Bun/TS web window over individuals/+sources/ (wave W6)
├── tools/                # Attach-evidence / correct-field / resolve-identity CLI tools, Thistledown-only (wave W7)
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
npm test              # prove the linter (and the W3 exporter, below) against every fixture
npm run lint:gedcom    # strictly lint any real .ged files in the repo
```

## Export (W3)

A small, zero-dependency Node.js tool
([`scripts/export-gedcom.js`](scripts/export-gedcom.js)) renders this
repository's `individuals/` + `sources/` Markdown tree into GEDCOM 7.0.18 —
see [`tree/export-notes.md`](tree/export-notes.md) for exactly what's
exported and how. Keep the Markdown files as the source of truth; the
`.ged` output is always a derived, regenerable artifact.

```bash
npm run export:gedcom   # regenerate tree/tree.ged from individuals/ + sources/
npm run lint:gedcom     # the regenerated file is then strictly linted like any other .ged file
```

The exporter is proven against the wave W1/W2 Thistledown fixtures in
[`tree/fixtures/`](tree/fixtures/README.md), and — via
`scripts/export-gedcom.test.js` (run by `npm test`) — never invents an
individual (an empty Markdown tree exports a minimal `HEAD`/`TRLR` file) and
never exports a living person's dates or places.

## Visualization

The repository includes a dedicated agent skill (`agent/generate-mermaid-tree.md`) that can produce Mermaid flowchart diagrams for any person plus N generations (ancestors, descendants, or both).

Example request to an agent:

```
Generate a Mermaid diagram for I0001, 3 generations, both directions, include spouses.
```

The resulting diagram can be pasted into GitHub, Obsidian, or any Mermaid-compatible Markdown viewer. Additional visualization options (Obsidian plugins such as Canvas Roots or Arbor, Graphviz, static HTML viewers) are also compatible with this data model.

## Tree Viewer (W4)

[`scripts/generate-mermaid-tree.js`](scripts/generate-mermaid-tree.js)
renders this repository's `individuals/` Markdown tree (and the wave
W1/W2/W3 Thistledown fixture tree) as static Mermaid diagrams checked into
[`tree/diagrams/`](tree/diagrams/README.md) — see that directory's README
for the full picture. In short:

```bash
npm run tree:diagrams   # regenerate tree/diagrams/*.{mmd,md,html} from individuals/
```

- Open `tree/diagrams/*.md` on GitHub for a natively-rendered diagram, or
  `tree/diagrams/*.html` directly as a local file in any browser — no
  local server, no build step, no API keys. `.html` still needs network
  access once to draw the SVG (it loads the Mermaid rendering library from
  a CDN); `.mmd`/`.md` have no such dependency and are fully offline-safe.
- These pages are read-only, static diagrams. There is no chat box, no
  in-page model, and no live agent widget here. To ask the project's agent
  a question about this tree, message it through its normal (separate,
  later) channel — that is not a feature of this page.

## Read-only Web Window (W6)

[`server/`](server/README.md) implements
[issue #12](https://github.com/gman-robotics/genealogy-wiki/issues/12)
("W6: Read-only Thistledown window") — a small **Bun/TypeScript** HTTP
server that reads `individuals/*.md` + `sources/*.md` at request time
(reusing `scripts/markdown-tree.js`'s read-only parser, split out of wave
W3's `scripts/export-gedcom.js` specifically so this read-only server never
requires a module that can also write a file) and renders a browsable,
read-only view — no hand-edited HTML, and nothing on the page can write a
file.

```bash
npm run w6:serve   # http://127.0.0.1:4000/ — requires Bun (bun.sh)
npm run test:w6    # bun test server
```

Same locks as the tree viewer above, plus a few of its own: no fact-table
edits, no attach/correct/merge verbs, no FamilySearch/Ancestry/Find a Grave
links, no private repo, and living people never show a birth/death date or
place. See [`server/README.md`](server/README.md) for the full picture.
This wave's parent ticket, [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6),
stays open — this wave does not close it.

## Three Verb Tools (W7)

[`tools/`](tools/README.md) implements
[issue #14](https://github.com/gman-robotics/genealogy-wiki/issues/14)
("W7: Three verb tools") — three small, deterministic Bun/TypeScript
tools (a CLI, or callable directly from tests; never a web form) that
**write** to `individuals/*.md` + `sources/*.md`, scoped to the
Thistledown fictional fixture book only:

```bash
npm run w7:attach-evidence -- --title "..." --type church --quality primary --confidence high --source-url https://example.org/x --person I9002
npm run w7:correct-field   -- --person I9003 --field death_place --old "Farview, Fiction County, Elsewhere" --new "Newview, Fiction County, Elsewhere"
npm run w7:resolve-identity -- --id-a I9001 --id-b I9002          # "ask which" — writes nothing without --pick
npm run test:w7                                                   # bun test tools
```

**Attach evidence** cites a new source (from a URL or a local file — the
file's *content* is never copied in, only its name + SHA-256 hash, so
citing can never become pasting Evidence Explained or another
copyrighted work) and either applies or proposes an optional fact.
**Correct a field** is compare-and-swap: it refuses instead of
overwriting whenever the stated old value, the person id, or the field
name doesn't check out. **Resolve identity** never merges silently — no
`--pick`, no write; an explicit pick is required, and the losing record
is never deleted. All three refuse outright on a `living: true`
individual, and none of them touch a FamilySearch/Ancestry/Find a Grave
URL. Wave W6's read-only server is untouched by this wave — see
[`tools/README.md`](tools/README.md) for the full lock-by-lock
breakdown. Issue #6 (the parent Wayfinder ticket) stays open.

## License / Usage

Licensed under the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) — see [`LICENSE`](LICENSE) for the full legal text.

In plain language: personal, family, hobby, educational, and other noncommercial use is free. Commercial use requires a separate license from the copyright holder.
