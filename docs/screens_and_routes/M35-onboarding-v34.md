# M35: Onboarding rebuild (v34)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M32, M33 (save target); M34 optional (fallbacks first) · **Unlocks:** M36
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W4 / Phase A in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

Public onboarding on `/`, `/start/*` with the anonymous session (unchanged platform).

## Tasks
- [ ] Remove the questions and economics steps (relocated to Discovery and Proposal → Economics).
- [ ] Website read → findings (≤3, title, one sentence, source quote) with an editor: Client · What we found · Add information; edited findings record `origin: agency`.
- [ ] Single-select opportunity picker → four-act Experience (scene, product, outcome, comparison) → Why (six-section explainer + scripted Ask) → Continue.
- [ ] Reveal, then sign-in. Path A: one project per kept template, redirect to `projects/:id/discover/client?welcome`. Path B: one fixed, fictional sample business defined on the server, labelled "Sample business", never written to the database; based on the prototype's fictional Medline scenario, not Star Health ([01-product-scope.md](../v34/01-product-scope.md) §2) ([Q-V4](../v34/00-scope-change.md), decided), redirect `projects/new?first`.
- [ ] Update `allowedStage` and map old drafts' `questions`, `preview`, `economics` stages forward.
- [ ] Brand "WeKan AI Studios" (decided, [Q-V5](../v34/00-scope-change.md), D1): renamed in work queue item 2 before this milestone; check the new onboarding screens use `PRODUCT_NAME` only; logo from v34 `src/product/Brand.tsx`.
- [ ] Findings and ranking for anonymous visitors use the deterministic fallback until M34's evaluation passes ([Q-V3](../v34/00-scope-change.md)).
- [ ] Don't copy `public/brand/nitrostack-customers/` or show NitroStack's customers as Studios customers (product scope §5).

## Done when
- [ ] e2e: website → findings → edit → experience to finish line → sign-in → Discovery with nothing re-asked; failed/unreadable site keeps the honest empty state.
- [ ] Both viewports, axe clean, keyboard pass; the definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
