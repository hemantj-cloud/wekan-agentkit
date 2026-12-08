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

- [ ] Website-only start (v34 UI check, 2026-12-08): the client's name is inferred (v34 `inferName`); the founder confirms or edits it before save, so "same client = same site and name" (D15) still holds.
- [ ] Onboarding craft (v34 UI check, 2026-12-08): start-screen illustrations (`Stationery.tsx`: enquiry-to-outcome loop; pause control for keyboard users; still under reduced motion), findings that type in one after another (`useTypedFindings`, full text for screen readers, instant under reduced motion), the decorative Researcher, the picker's inert product preview (`AppPreview`), the reveal emblem (`ProductEmblem`, "Prepared preview · not run" when nothing ran). The intro's NitroStack customer logo reel is not ported.
- [ ] Experience parts (v34 UI check, 2026-12-08): chat widgets (`Widgets.tsx`: calendar, confirmation dialog, appointment, cover cards, sourced policy information, enquiry panel), non-chat sandboxes (`sandbox.ts`), Technical view (`Inspector.tsx`), guided walkthrough (`guideFor` / `sandboxTour`), Playground, Replay and session video, "Ask about this solution" on the Why page (scripted, then M34). Outcome completion read from validated state only (`scenarioOf`, `outcomeOf`).
- [ ] Workspace "Add client" (`clients/new`) (v34 UI check, 2026-12-08) runs the same journey without registration and makes one project per kept template, opening `projects/<id>/discover/client?welcome`.
- [ ] Re-record the template walkthroughs (v34 UI check, 2026-12-08) when the demos change (`scripts/record-walkthroughs.mjs`, including extension clips such as `knowledge-data`); keep "Recorded simulation · sample data".

- [ ] Interrupted sign-in keeps everything and can be resumed (v34 alignment check, 2026-12-08) (v34 journey; agentkit's draft already survives the Google round-trip, keep it covered by e2e).

## Done when
- [ ] e2e: website → findings → edit → experience to finish line → sign-in → Discovery with nothing re-asked; failed/unreadable site keeps the honest empty state.
- [ ] Both viewports, axe clean, keyboard pass; the definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
