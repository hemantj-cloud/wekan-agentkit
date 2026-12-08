# M36: Discovery and scope of work

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M33, M35 · **Unlocks:** M37
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W5 (part 1) / Phase B in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/discover/{client,questions,understanding,solutions,scope}`.

## Tasks
- [ ] Client confirmation and enrichment: evidence separated by source (website, agency, inferred, to-confirm); inferred items never shown as fact until confirmed.
- [ ] Contextual questions via `openQuestions(project)`: asked only while an answer changes the recommendation, scope or price; step skipped when none is open.
- [ ] Requirement analysis: classify free text into capability / integration / separate template (new project) / custom requirement (feasibility, unpriced).
- [ ] Template selection and configuration: one solution per project, server-enforced; "Start a separate project" copies the confirmed client and problem.
- [ ] Architecture and interactive preview from the project config; integration requirements (unknown system = custom connector, 16 estimated hours).
- [ ] Scope of work (`scope.ts`): acceptance criteria, responsibilities, limits, overlaps, custom requirements; confirm only after reading to the end; scope fingerprint.

- [ ] Steps use v34's ids and order (v34 alignment check, 2026-12-08): client, questions, understanding, solutions, scope (see M33).

## Done when
- [ ] Changing configuration after confirmation resets it and marks Economics and Proposal stale; a price edit doesn't change `scope_fp`.
- [ ] The definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
