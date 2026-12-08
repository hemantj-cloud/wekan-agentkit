# M27: Template foundations (before adding templates)

**Status:** Not started · **Started:** – · **Completed:** –
**Paused (2026-12-08, D20):** re-planned on the v34 catalogue after [M32](M32-domain-resync-v34.md).
**Depends on:** M17 · **Unlocks:** M28, M29, M30
**Plan:** [../templates-expansion/00-plan.md](../templates-expansion/00-plan.md) · **Debt:** [../tech-debt.md](../tech-debt.md) (TD-T1 to TD-T5)

No business rules here, so this can start before the PM answers. It makes adding a template a checked, repeatable change.

## Tasks
- [ ] TD-T2: replace hardcoded template counts ("seven", "7") with `templates.length`: `frontend/src/screens/workspace/Home.tsx`, `packages/domain/src/advisor.ts`, `model.ts` comment. The catalogue test checks completeness instead of the exact 7 names.
- [ ] TD-T1: one domain test that loops over `templates` and checks every per-template piece exists: demo script (`hasScript`, already), `starters`, a non-empty tour, a `needs` entry in `discovery.ts`, an intake `effortOptions` row and confirmation question, and a `walkthroughs` entry.
- [ ] TD-T1: a frontend/script check that `public/walkthroughs/<id>.webm` and `.jpg` exist for each walkthrough entry (no 404 poster).
- [ ] TD-T3: discovery fixture test: a table of fictional sites → expected suggestions, including "should match nothing" cases. Extend `packages/domain/test/fixtures.ts`.
- [ ] TD-T4: split `conversation.ts` (676 lines) into one file per template script plus a shared engine, without changing behaviour (all domain tests green).
- [ ] TD-T5: move template-id special cases (`shopify` checks in `discovery.ts`, `suite.ts`, `conversation.ts`, `model.ts`) into catalogue fields where cheap (e.g. `demoKind`, `needsAppReview`), or list them in the checklist.
- [ ] Update 03-feature-inventory W7 ("7 templates") wording.

## Done when
- [ ] Removing any per-template piece for one template makes a test fail.
- [ ] Discovery fixtures pass and run in CI.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green.

## Session log
| Date | Done | Next |
|---|---|---|
