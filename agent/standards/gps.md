# BCG Genealogical Proof Standard (GPS) — Agent-Readable Notes

## Citation

> Board for Certification of Genealogists (BCG), **Genealogical Proof
> Standard**.
> Official standards page: <https://bcgcertification.org/ethics-standards/>
> Related BCG explainer (methodology, not the copyrighted *Genealogy
> Standards* manual text): <https://bcgcertification.org/skillbuilding-the-genealogical-proof-standard-how-simple-can-it-be/>

BCG's full, authoritative statement of the standard is published in its
book *Genealogy Standards* (Nashville: Ancestry/Genealogical Publishing Co.,
2nd ed. 2019). That book, and *Evidence Explained* by Elizabeth Shown Mills,
are **copyrighted works and are not reproduced, paraphrased from, or pasted
into this repository**, per the explicit constraint in
[issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6). The
five elements below are stated in this template's own words, citing only
BCG's own public web page as the source of the standard's existence and
scope.

## The five elements (in agent's own words, per BCG's public description)

1. **Reasonably exhaustive research** — search broadly enough across
   relevant, credible sources that it is unlikely an easily-found, better
   source was missed.
2. **Complete, accurate source citations** — every source used is cited
   completely enough that someone else could find and evaluate it.
3. **Thorough analysis and correlation of the evidence** — collected
   information is tested for reliability and weighed together rather than
   accepted at face value.
4. **Resolution of conflicting evidence** — contradictions between sources
   are addressed explicitly, with reasoning for how they were resolved (or
   documented as unresolved), never silently discarded.
5. **A soundly reasoned, coherently written conclusion** — the final claim
   is stated clearly enough, and with enough supporting reasoning, that
   another researcher can follow and evaluate it.

## Mapping to this template's schema and conventions

This template already implements agent-facing analogues of all five GPS
elements. This wave documents the mapping; it does not add new fields.

| GPS element | Where it lives in this repo |
|---|---|
| 1. Reasonably exhaustive research | `indexes/research-log.md` — every search, including negative results, is logged per `agent/conventions.md` |
| 2. Complete, accurate citations | `sources/Sxxxx-*.md` records (`agent/schema.md`) — one file per source, with `type`, `repository`, `url`, and a full citation in the body |
| 3. Analysis and correlation of evidence | Each `individuals/*.md` "Sources & Evidence" / "Research Notes" sections, and the `confidence` field (`agent/conventions.md`, "Confidence Tiers") |
| 4. Resolution of conflicting evidence | `indexes/discrepancies.md` — required for any material conflict, per `agent/conventions.md` |
| 5. Soundly reasoned, written conclusion | The narrative body of `individuals/*.md` ("Summary", "Life Events", "Family") plus `research_status: complete` only once core facts are adequately sourced (`agent/conventions.md`) |

`agent/conventions.md`'s existing rule — "the agent must lower confidence
when new conflicting evidence appears and raise it only when stronger
sources are added" — is this template's operational restatement of GPS
elements 3 and 4. No change to that rule is needed; this document only adds
the citation grounding it.

## Fixtures

See [`fixtures/`](fixtures/) for a tiny synthetic example of a citation that
satisfies element 2 (complete/accurate) versus one that does not.
