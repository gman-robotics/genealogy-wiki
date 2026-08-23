# BCG Genealogical Proof Standard (GPS) — Agent-Readable Notes

## Citation

> Board for Certification of Genealogists (BCG), **Genealogical Proof
> Standard**.
> Official standards page — establishes that GPS is BCG's own standard and
> names it, but is a landing page that does **not** itself enumerate the
> five elements: <https://bcgcertification.org/ethics-standards/>
> BCG skillbuilding article that actually walks through and numbers the
> five elements via a worked example — this is the page cited below for
> the list itself: Thomas W. Jones, "Skillbuilding: The Genealogical Proof
> Standard: How Simple Can It Be?," *OnBoard* 16 (September 2010)
> (methodology explainer, not the copyrighted *Genealogy Standards* manual
> text): <https://bcgcertification.org/skillbuilding-the-genealogical-proof-standard-how-simple-can-it-be/>

BCG's full, authoritative statement of the standard is published in its
book *Genealogy Standards*, second edition revised (Nashville, TN:
Ancestry, 2021) — the current edition sold in BCG's own shop
(<https://www.bcgcertification.org/component/hikashop/product/109-genealogy-standards-2d-edition>).
The prior 2019 second edition was also Nashville: Ancestry (originally
Turner Publishing's Ancestry imprint), **not** Genealogical Publishing Co.
(GPC) — GPC is a different, unrelated Baltimore publisher, and a prior
draft of this file miscredited the imprint. That book, and *Evidence
Explained* by Elizabeth Shown Mills, are **copyrighted works and are not
reproduced, paraphrased from, or pasted into this repository**, per the
explicit constraint in
[issue #6](https://github.com/gman-robotics/genealogy-wiki/issues/6). The
five elements below are stated in this template's own words. The
BCG skillbuilding article linked above is the source actually cited for
the existence and content of the five-element list — it explicitly frames
its worked example as "[r]eflecting the five elements of the GPS" and
numbers element 4 in the text. The ethics-standards page is cited only for
BCG's ownership/naming of the standard, not as the locator for the list.

## The five elements (in agent's own words, per the BCG skillbuilding article)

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

This template provides fields and files **where the agent is expected to
practice** each GPS element. Their existence is not, by itself, proof that
any element was actually met for a given person or claim — e.g., a
one-line entry in `indexes/research-log.md` documents that a search was
attempted, not that research was "reasonably exhaustive," and an entry in
`indexes/discrepancies.md` documents that a conflict was noticed, not that
it was resolved. This wave documents where the agent should do that work;
it does not add new fields, and it does not claim retroactive GPS
compliance for any existing file.

| GPS element | Where the agent is expected to practice this element (existence of the file is not proof the element was met) |
|---|---|
| 1. Reasonably exhaustive research | `indexes/research-log.md` — every search, including negative results, should be logged per `agent/conventions.md`; the log records searches *attempted*, not that the search was exhaustive |
| 2. Complete, accurate citations | `sources/Sxxxx-*.md` records (`agent/schema.md`) — one file per source, with `type`, `repository`, `url`, and a full citation in the body |
| 3. Analysis and correlation of evidence | Each `individuals/*.md` "Sources & Evidence" / "Research Notes" sections, and the `confidence` field (`agent/conventions.md`, "Confidence Tiers") — meaningful only if sources were actually weighed against each other, not merely listed |
| 4. Resolution of conflicting evidence | `indexes/discrepancies.md` — per `agent/conventions.md`, a conflict must be recorded **with a reasoned resolution or an explicit "unresolved" status**; listing both sides without that reasoning does not satisfy this element |
| 5. Soundly reasoned, written conclusion | The narrative body of `individuals/*.md` ("Summary", "Life Events", "Family"); `research_status: complete` is a status flag the agent sets once it judges the written conclusion adequate — the flag is a marker of that judgment, not the conclusion itself |

`agent/conventions.md`'s existing rule — "the agent must lower confidence
when new conflicting evidence appears and raise it only when stronger
sources are added" — is this template's operational restatement of GPS
elements 3 and 4. No change to that rule is needed; this document adds the
citation grounding it and the caveat above that these fields must actually
be used correctly, case by case, to meet the standard — the schema alone
does not.

## Fixtures

See [`fixtures/`](fixtures/) for a tiny synthetic example of a citation that
satisfies element 2 (complete/accurate) versus one that does not.
