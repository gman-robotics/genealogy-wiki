# Standards — Agent-Readable Reference (W1)

This directory holds **agent-readable** summaries of the external standards this
template complies with. It exists so the Family History Agent (and any
validation tooling built later, per [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)
wave W2) has a single, cited place to check facts about names, places, and
file-format structure before writing or validating data.

## Scope of this wave (W1)

Per the confirmed wave order in [issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6)
("W1 standards first"), this wave ingests exactly two authoritative standards:

1. **[GEDCOM 7.0.18](gedcom.md)** — the file-format standard (structure of
   names, places, families, and source citations). See [issue #4](https://github.com/gman-robotics/genealogy-wiki/issues/4).
2. **[BCG Genealogical Proof Standard (GPS)](gps.md)** — the research/evidence
   standard behind this repo's `confidence` and `research_status` fields. See
   [issue #3](https://github.com/gman-robotics/genealogy-wiki/issues/3).

Both documents **cite official primary sources only** and do not reproduce or
paraphrase copyrighted material (in particular, no content from *Evidence
Explained* is copied — see the hard constraint in issue #6 and the [parent
lock, issue #2](https://github.com/gman-robotics/genealogy-wiki/issues/2)).

No GEDCOM tags or structures are invented here — every tag referenced below is
quoted from the published GEDCOM 7.0.18 specification. No genealogical
society other than the Board for Certification of Genealogists (BCG) is
cited or implied.

## Out of scope for this wave

- A validator/linter that *enforces* these standards was wave **W2**
  ("validate"), implemented per [issue #8](https://github.com/gman-robotics/genealogy-wiki/issues/8)
  in [`scripts/`](../../scripts/README.md). It runs on the fixtures below
  and, going forward, on any other `.ged` file in the repo. It checks
  GEDCOM structure only — it does not judge BCG GPS "reasonably exhaustive
  research" or any other GPS element.
- GEDCOM **export** — that is wave **W3**.
- Web UI / tree visualization / agent message surface — that is wave **W4**
  ([issue #5](https://github.com/gman-robotics/genealogy-wiki/issues/5)), explicitly not built here.
- GEDCOM X — a separate, distinct specification from GEDCOM 7; not in scope
  and not referenced.
- Any family / living-person data — this repo remains the platform
  **template**, not a family book ([issue #2](https://github.com/gman-robotics/genealogy-wiki/issues/2)).

## Contents

| File | Purpose |
|------|---------|
| [`gedcom.md`](gedcom.md) | GEDCOM 7.0.18 citations + the structural rules for `NAME`, `PLAC`, and `FAM` this template relies on |
| [`gps.md`](gps.md) | BCG Genealogical Proof Standard citation + how its five elements map to `confidence` / `research_status` / `sources` in `agent/schema.md` |
| [`fixtures/`](fixtures/) | Tiny, synthetic (fictional/dead only) valid vs. invalid snippets that demonstrate each cited rule |
| [`../../scripts/`](../../scripts/README.md) | Wave **W2** GEDCOM linter that enforces the GEDCOM rules above against `fixtures/` and any other `.ged` file in the repo |

## How this relates to `agent/schema.md` and `agent/conventions.md`

This directory does not replace `schema.md` or `conventions.md` — it grounds
them. Where this template's schema already matches the cited standards (e.g.
source `type` and `quality` fields reflecting GPS-style evidence evaluation,
or `parents` / `spouses` / `children` ID lists mirroring GEDCOM's `FAM`
structure), that is noted inline in `gedcom.md` and `gps.md` rather than
duplicated.
