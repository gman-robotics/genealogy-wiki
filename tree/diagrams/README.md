# Tree diagrams (wave W4)

Implements [issue #5](https://github.com/gman-robotics/genealogy-wiki/issues/5)
("W4: tree visualization UI"), under the confirmed wave order in
[issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)
(W1 → W2 → W3 → **W4** → W5), and that issue's W4 lock: **static HTML +
Mermaid, in-repo**, no local server, no API keys, no in-page chat/model.

Every file here is **generated**, not hand-edited — regenerate with:

```bash
npm run tree:diagrams
```

which runs [`scripts/generate-tree-diagrams.js`](../../scripts/generate-tree-diagrams.js)
(itself a thin wrapper around
[`scripts/generate-mermaid-tree.js`](../../scripts/generate-mermaid-tree.js))
against two Markdown trees, writing three formats for each:

| Tree | Source | Outputs |
|---|---|---|
| This repo's real tree | [`individuals/`](../../individuals/) | `wiki-tree.mmd`, `wiki-tree.md`, `wiki-tree.html` |
| Wave W1/W2/W3 Thistledown fixture | [`tree/fixtures/thistledown-markdown/individuals/`](../fixtures/thistledown-markdown/) | `thistledown.mmd`, `thistledown.md`, `thistledown.html` |

`scripts/generate-mermaid-tree.test.js` (run via `npm test`) asserts that
re-running the generator still matches every committed file here exactly,
so they can't silently drift from `individuals/`.

## The three formats, and how to open them

- **`.mmd`** — raw Mermaid `flowchart` source. Useful for diffing and for
  pasting into any Mermaid-aware tool.
- **`.md`** — that same source wrapped in a fenced ` ```mermaid ` code
  block. **GitHub renders this natively** — open the file in the GitHub UI
  and the diagram appears inline, no extra step required.
- **`.html`** — a small static HTML page. **Open it directly as a local
  file** (double-click it, or open its `file://` path in any browser) —
  there is no local server to start and no build step. It is **not**
  offline-safe, though: the page loads the Mermaid *rendering library*
  from a CDN (`cdn.jsdelivr.net`, via the exact usage Mermaid's own docs
  recommend) purely to turn the flowchart text into an SVG in the browser.
  That is a one-time library fetch, not an API call, and needs no key or
  account — but with no network reachable to `cdn.jsdelivr.net`, the page
  still opens, it just shows the raw flowchart text instead of drawing the
  diagram. Vendoring a pinned copy of the library under this directory
  would make `.html` offline-safe too; that has not been done (flagged in
  the [PR #11](https://github.com/gman-robotics/genealogy-wiki/pull/11)
  review). `.mmd` and `.md` have no such dependency and are fully
  offline-safe.

## What this explicitly is **not** (issue #6's W4 lock)

- No chat box, no in-page LLM, no "ask the agent" widget on any of these
  pages. "Message the project agent" is documented in the top-level
  [`README.md`](../../README.md) as a one-line pointer to a **later,
  separate channel** (the existing project agent, run outside this static
  page) — not a widget embedded here.
- No local server, no `.env`, no API keys anywhere in this directory.
- No family repo, no living people (see `agent/conventions.md` "Living
  Persons" — a `living: true` individual's node label always shows
  "Living" instead of a birth/death year; see the generator's own tests).
- Not a CRM: no multi-page app, no forms, no data entry — these are static,
  read-only visualizations of the Markdown tree that already exists.

## Regenerating after a Markdown change

Same "regenerate, don't hand-edit" pattern as wave W3's `tree/tree.ged`
(see [`../export-notes.md`](../export-notes.md)): after adding or editing
any `individuals/*.md` file, run `npm run tree:diagrams` again and commit
the refreshed `wiki-tree.*` files (the `thistledown.*` files only change if
the fixtures themselves change, which they should not under normal use —
see [`../fixtures/README.md`](../fixtures/README.md)).
