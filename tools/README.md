# Three verb tools (wave W7)

Implements [issue #14](https://github.com/gman-robotics/genealogy-wiki/issues/14)
("W7: Three verb tools"), whose parent is
[issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)
(**issue 6 stays open** — issue #14 explicitly lists "closing #6" under
"Not this ticket"). Issue #14 is itself the confirmed GO for this slice.

Three deterministic tools — **CLI or a small TS/Bun module invoked from
tests, never a web form** — that write to `individuals/*.md` /
`sources/*.md` Markdown, on the **Thistledown fictional fixture book**
([`tree/fixtures/thistledown-markdown/`](../tree/fixtures/README.md))
only. There is no HTTP route anywhere in this repository that calls into
`tools/`, and wave W6's read-only server ([`server/`](../server/README.md))
is untouched by this wave — see "Hard scope locks" below for the proof.

## The three verbs

| Verb | File | Input | What it does |
|---|---|---|---|
| **Attach evidence** | [`attach-evidence.ts`](attach-evidence.ts) | a source (`--source-url` or `--source-file`) + citation fields (`--title`/`--type`/`--quality`/`--confidence`/...) + optional `--person` | Creates a new `sources/Sxxxx-*.md` file, cites it on the person (if given), and either **applies** or **proposes** an optional `--conclusion-field`/`--conclusion-value` fact |
| **Correct a field** | [`correct-field.ts`](correct-field.ts) | `--person` + `--field` + `--old`/`--new` | Compare-and-swap correction of one individual frontmatter field; refuses if the id is missing/ambiguous, the field is unknown/immutable, the person is living, or the current value doesn't match `--old` |
| **Resolve identity** | [`resolve-identity.ts`](resolve-identity.ts) | `--id-a` + `--id-b` (+ optional `--pick`) | Without `--pick`, returns a side-by-side comparison and writes nothing ("ask which"). With an explicit `--pick` (must be one of the two ids), merges the loser's `sources:` onto the winner and records the decision in both files' Research Notes — neither file is ever deleted |

## Running them

Requires [Bun](https://bun.sh/) (same runtime wave W6 already added to this
repo; W7 does not introduce a second one):

```bash
# Attach evidence (cites a new source; optionally proposes/applies a fact):
bun run tools/cli.ts attach-evidence \
  --title "Fixture parish register scan" --type church \
  --quality primary --confidence high \
  --source-url https://example.org/some-fixture-scan \
  --person I9002 --conclusion-field birth --conclusion-value 1803-05-01

# Correct a field (compare-and-swap: --old must equal the current value):
bun run tools/cli.ts correct-field \
  --person I9003 --field death_place \
  --old "Farview, Fiction County, Elsewhere" --new "Newview, Fiction County, Elsewhere"

# Resolve identity — ask first (writes nothing):
bun run tools/cli.ts resolve-identity --id-a I9001 --id-b I9002

# Resolve identity — merge, with an explicit pick:
bun run tools/cli.ts resolve-identity --id-a I9001 --id-b I9002 --pick I9001
```

or via the equivalent `npm run w7:attach-evidence` / `w7:correct-field` /
`w7:resolve-identity` scripts (same arguments, after `--`).

All three **default to the Thistledown fixture book**
(`tree/fixtures/thistledown-markdown/individuals` + `.../sources`) — this
wave's ticket scopes the tools to "Thistledown / fictional only." Pass
`--individuals-dir`/`--sources-dir` to point at a different Markdown tree
(this is how every test below runs — always against a throwaway `bun
test`-managed tmp copy, never the committed fixtures or this repo's real
`individuals/`/`sources/`).

`resolve-identity` without `--pick` exits `2` (not `0`, not a Bun/Node
error code) — "nothing failed, but a decision is still required, and
nothing was written" is a distinct outcome from either success or a
refusal. Any refusal (ambiguous correction, unpicked/mismatched merge
pick, disallowed source host, unknown/immutable field, missing/living
person) prints `REFUSED: ...` to stderr and exits `1`.

## Hard scope locks (from the ticket), and how each is enforced

- **No FamilySearch/Ancestry/Find a Grave sync.** `attach-evidence`'s
  `--source-url` is checked against
  [`lib/disallowed-hosts.ts`](lib/disallowed-hosts.ts) — FamilySearch and
  Find a Grave (plus their `.org`/`.com` aliases) are an explicit host
  list, same as wave W6's read-only window. **Ancestry is not** — this
  lock is "no sync with Ancestry the company," and Ancestry operates the
  same product under a second-level `ancestry` label across many country
  TLDs (`.com`, `.co.uk`, `.ca`, `.com.au`, `.de`, ...), so
  `isDisallowedExternalHost` matches that label under *any* TLD instead of
  enumerating each market one by one (which is exactly how `ancestry.ca`/
  `ancestry.com.au`/`ancestry.de` slipped through the original six-host
  list borrowed from `server/render.ts` — see the PR #15 review).
  Ancestry-owned properties that don't carry the `ancestry` label at all
  (`ancestrylibrary.com`, `ancestrylibraryedition.co.uk`, `fold3.com`) are
  a separate explicit entry. `tools/` and `server/` intentionally no
  longer share one literal list — see `lib/disallowed-hosts.ts`'s header
  comment for why the two protocols diverged on purpose.
- **No private repo, no living people.** Every tool defaults to, and this
  wave's tests only exercise, the public Thistledown fixture book. All
  three verbs refuse outright — before writing anything — the moment
  either individual involved has `living: true` (`agent/conventions.md`
  "Living Persons"); this wave never writes living-person data at all,
  even redacted. `living` itself is additionally a **protected, not
  writable, field**: neither `correct-field --field living` nor
  `attach-evidence --conclusion-field living` will ever set it, in either
  direction, regardless of the person's current status or the stated old
  value — see [`lib/individual-fields.ts`](lib/individual-fields.ts)'s
  `PROTECTED_INDIVIDUAL_FIELDS` (PR #15 review must-fix: this used to be
  writable to `true` on a non-living record, which then permanently
  refused every further correction to that record).
- **No in-page chat.** These are TypeScript modules with a thin CLI
  wrapper (`cli.ts`); nothing here serves HTTP, and nothing under
  `server/` (wave W6) imports from `tools/`, or vice versa —
  [`filesystem-safety.test.ts`](filesystem-safety.test.ts) asserts both
  directions statically, plus that `server/index.ts`/`loader.ts`/
  `render.ts` still contain zero write-call tokens.
- **W6 window stays read-only — no write HTTP routes were added.**
  `server/` is not modified by this wave at all (only `tools/`,
  `package.json`, `.github/workflows/`, and documentation changed).
  `bun test server` still passes unchanged (see `server/README.md`).
- **Writes go through the tools, to Markdown, only.**
  [`lib/frontmatter-writer.ts`](lib/frontmatter-writer.ts) is the single
  module with a write call anywhere in this wave (`fs.writeFileSync`
  inside `updateFrontmatterField`/`appendToBodySection`, plus one more in
  `attach-evidence.ts` for the brand-new source file); every other file
  under `tools/` only reads. Nothing here writes to `indexes/`,
  `agent/`, `tree/`, or anywhere outside the `--individuals-dir`/
  `--sources-dir` the caller passed in —
  `filesystem-safety.test.ts`'s "only ever write inside the
  caller-supplied dirs" test hashes this repo's real `individuals/`,
  `sources/`, and the committed Thistledown fixtures before and after a
  full attach → correct → resolve-identity run and asserts the hashes are
  unchanged. Every quoted YAML string value (`title`/`place`/`repository`/
  `url`) escapes embedded `"` before being written, so a `--source-url`
  or `--title` containing a literal quote character can never break the
  frontmatter block the rest of the stack parses (PR #15 review
  should-fix: `url:` was the one field that had been left unescaped).
  [`tools/lib/test-fixtures.ts`](lib/test-fixtures.ts)'s throwaway tmp
  book copies (`.tmp-w7-test-*` at the repo root) are `.gitignore`d, so a
  crashed/killed `bun test tools` run can't leave a writable book copy
  next to the real `individuals/`/`sources/` for `git status` to pick up.
- **Cite, never paste, Evidence Explained / *Genealogy Standards*.**
  `attach-evidence --source-file` never copies the file's content into
  the repository — only its basename, byte length, and a SHA-256 hash are
  recorded in the new source's "## Citation" section
  (`describeSourceRef` in `attach-evidence.ts`), so citing a document
  structurally cannot become pasting a chunk of a copyrighted work (the
  explicit constraint in
  [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6),
  also documented in `agent/standards/gps.md`).
- **Refuse if ambiguous (correct-field).** A correction is
  compare-and-swap, not a blind overwrite: it is refused, with the
  file left untouched, whenever the caller's `--old` does not exactly
  match the field's current on-disk value, the person id resolves to
  zero or more-than-one files, the field is not one of
  `agent/schema.md`'s declared individual frontmatter fields, the field
  is the immutable `id` or the protected `living`, or (for an `enum`
  field — `gender`/`confidence`/`research_status`) `--new` is not one of
  that field's declared values.
- **Fail before writing, not partway through.** `attach-evidence`'s
  `--type`/`--quality`/`--confidence` are validated against
  `agent/schema.md`'s enums before the new source file is created, and a
  `--conclusion-field` that names a real, known individual field the
  target person's frontmatter simply never declared (an optional field,
  e.g. `occupation`) is refused before any write — not after the source
  file and the person's `sources:`/"## Sources & Evidence" line were
  already written and then a generic parse error was thrown partway into
  applying the conclusion (PR #15 review should-fix: this used to leave a
  cited-but-conclusion-less source behind on I9003).
- **No silent merge (resolve-identity).** Calling `resolve-identity`
  without `--pick` never writes anything — it only returns a
  side-by-side field comparison ("ask which"). A merge requires `--pick`
  to be exactly one of the two ids passed in; any other value (including
  a third, unrelated id) is refused. The losing record is never deleted —
  both files remain on disk, each gaining a dated Research Notes line
  recording the decision and which id is now authoritative.

## Tests

```bash
npm run test:w7
# or directly:
bun test tools
```

Not run by the existing `npm test` (plain Node, no Bun) — a separate
command/CI job (`.github/workflows/w7-verb-tools.yml`), same reasoning as
wave W6's `test:w6`.

[`attach-evidence.test.ts`](attach-evidence.test.ts),
[`correct-field.test.ts`](correct-field.test.ts), and
[`resolve-identity.test.ts`](resolve-identity.test.ts) each run against a
fresh `bun:test`-managed tmp copy of the Thistledown fixtures (never the
committed files) and cover, per verb, the "done when" criteria from
issue #14: a citation actually gets written (and a URL from a locked-out
host, or a local file whose bytes would otherwise be pasted, is refused
instead); a field correction with a stale `--old` is refused, not
silently overwritten; and an identity resolution without an explicit pick
writes nothing, while an explicit, valid pick merges non-destructively.
[`filesystem-safety.test.ts`](filesystem-safety.test.ts) adds the
cross-cutting proofs above (no mutation outside the caller's dirs, no
`tools/`⇄`server/` coupling in either direction).

## Not in this wave

Per the locked ticket scope: no FamilySearch/Ancestry/Find a Grave
integration; no private family repo (wave W5); no living people; no
in-page chat or web write UI (a later wave, if ever — issue #12's W6
ticket already named this as explicitly out of scope for the read-only
window). Issue #6 (the parent Wayfinder ticket) stays open — this wave
does not close it.
