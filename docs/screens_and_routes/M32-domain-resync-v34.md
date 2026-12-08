# M32: Domain re-sync to prototype v34

**Status:** Done locally, waiting for the owner's review and CI (branch `m32-domain-resync`, not committed) · **Started:** 2026-12-08 · **Completed:** – (after review and a green CI run)
**Depends on:** – (v34 source available) · **Unlocks:** M33, M34, M35, Phase 2b re-plan
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W1 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

**Source:** `../wekan-ai-studios-v34` (read-only clone of `github.com/abhishekd-afk/wekan-ai-studios`, HEAD `4a03724` "v34: final UI/UX refinement", 2026-12-08). Read its `CLAUDE.md`, `PRODUCT.md`, `DESIGN.md` and `tests/browser.mjs` (36 journeys) first. **`QA_ACCEPTANCE.md` is stale** (the older AWL scenario with agreements, negotiation and an Inbox): don't use it as a source. Our deliberate differences from v34 are in [v34 plan §3b](../v34/00-scope-change.md). Every v34 product milestone depends on this one.

## How the re-sync was done (2026-12-08)

- **Changed modules:** three-way merge per file (base = v18 `Ui-inspiration/src/product`, ours = agentkit's port, theirs = v34), so agentkit's earlier de-sampling and C1/billing changes carried over. `catalogue`, `pricing`, `conversation`, `advisor`, `walkthroughs` merged cleanly; `discovery`, `intake`, `billing` had small conflicts; `model.ts` was rebuilt from v34 with agentkit's changes re-applied (C1 client rule, `sameSiteClients`, no `demoWorkspace`/`migrateV7`/`applySampleSetup`/simulators/timeout inject, real Google `Account`, `version: 1`).
- **Size:** v34's `src/product` logic is 6,450 lines (v18: 3,300); `model.ts` and `conversation.ts` doubled. Nine new modules plus two from screen files (`playground.ts`, `artifacts.ts`).
- **v18 bridge:** the current screens are v18 until M33–M39. v34 reuses four names with other meanings and identical signatures (`saveDraft`, `stageFor`, `nextStep`, `stageLabel`), so typecheck alone wouldn't catch the change. The v18 rules the screens still call live in `packages/domain/src/v18.ts` under their own names (`saveDraftToWork`, `workStageFor`, `workNextStep`, `workStageLabel`, `priority`, `startBuilding`, the adaptive intake, `demoClientForV18`) and the call sites were renamed (TD-V1).

## Tasks
- [x] Put the v34 prototype in a read-only reference folder; read its `CLAUDE.md`/docs; diff `src/product/` against v18 to size the work. *(2026-12-08: see "How the re-sync was done".)*
- [x] Port the v34 tests first (`tests/domain.test.mjs`, `tests/revision.test.mjs`) into `packages/domain/test`, minus sample data. *(`test/v34-domain.test.ts`: 100 of v34's 109; `test/v34-revision.test.ts`: all 10. Not ported, because their subject isn't in agentkit: the demo workspace and its seeded sales, the v7 migration, the prepared-scenario catalogue (Star Health, Medline, IKEA), the Medline prepared read, the sample-data label test; the two site-reader tests are the backend's `test/siteReader.test.ts`. Star Health and Medline are replaced by the fictional, test-only `insurerRead()` (Harbourline Health) and `supplierRead()` (Lakeshore Medical Supply) in `test/fixtures.ts`; v34's sample prompts, notes, `demoAnswers` and `applySampleSetup` are test fixtures.)*
- [x] Re-sync changed modules: `model`, `conversation`, `intake`, `discovery`, `pricing`, `catalogue`, `billing`, `advisor`, `walkthroughs`.
- [x] Add new modules: `scope`, `proposal`, `revision`, `scenarios`, `story`, `sandbox`, `brief`, `insurance` (de-sampled: labelled sandbox seed data), `clientBrand`. *(Insurance: Star Health's five public pages replaced by a fictional "Sample insurer guide" with `sandbox://sample-insurer/…` URIs, labelled "Sample data"; the trace tool is `read_guidance`.)*
- [x] Strip samples per [00-migration-rules.md](00-migration-rules.md) §2 (Fill demo data, Star Health/Medline stay out). *(No `samples.ts`; `fictionalSites`, `preparedRead`, `readSite`, `demoAnswers`, `seedDemoSales`, `demoWorkspace`, `migrateV7`, `applySampleSetup`, `simulateIncident`, `simulateTraffic` and the `'fictional'` read status are gone. `isSampleDraft` reads the `sample` flag the server will set on the one labelled sample business (Q-V4, M35). Grep of `src/` for Star Health, Medline, IKEA, demoWorkspace, Fill demo: none.)*
- [x] Keep agentkit's own domain tests green (C1 client rule, fingerprints, release resume, billing). *(55/55. One assertion changed to v34's rule: `estimateFor` no longer preselects implementation assistance for agencies without developers, "paid extras are never preselected". The billing view's "Live vN, not verified" now reads the release itself, since v34's `portfolio` drops unverified releases from `live`.)*
- [x] zod schemas for the new records (project, scope, proposal version, decision, revision) in `api/schemas.ts`. *(`ProjectSchema`, `RequirementSchema`, `ScopeConfirmationSchema`, `ProposalVersionSchema`, `ProposalDecisionSchema`, `RecordDecisionRequest`, `AgreementSchema`, `RevisionDraftSchema`, `RevisionRecordSchema`, `RevisionReviewSchema`; `ConnectionSchema` gains `requested`, `ConfigSchema` gains `rules`/`systems`, `EstimateSchema` gains `extraHours`/`targets`. A round-trip test parses a project the domain takes through proposal, changes, revision and approval.)*
- [x] Re-synced `pricing.ts`/`catalogue.ts` copy must not name NitroStack or NitroCloud in anything a user sees (D23); the catalogue stays at seven templates here, the PDF's templates come in Phase 2b (D22). *(Catalogue: v34's own "no platform branding" test passes. Rewritten: the brief's rates line, the custom-engineering label and the extras label in `scope.ts`, the assistance help in `revision.ts`. Only `pricing.ts`'s source comment still names the price pages.)*
- [x] Rewrite the "Product" section of `agentkit/CLAUDE.md` for v34 (lifecycle, in-scope proposals).

- [x] `clientBrand.ts` (v34 UI check, 2026-12-08): v34 only has Star Health's colours, which stay out. Take a client's public colours (never a logo) from the homepage the site reader already fetches, or show no client branding. No hardcoded client data. *(The site reader keeps `<meta name="theme-color">` as `SiteRead.themeColor` (plain hex only; `themeColorOf`, backend test). `brandFor(site)` derives primary/deep/soft from it only when white text on it reaches 4.5:1; otherwise neutral styling. No screen applies it yet: M35, TD-D2.)*
- [x] Copy from v34 that names NitroStack or NitroCloud (pricing notes, Security tab, Commercial defaults note) is rewritten when ported (D23). *(Domain copy done. The Security tab, Commercial defaults note and Earnings' pricing notes are screens, rewritten when M37/M39 port them: TD-V5, TD-D5.)*

- [x] Move v34 rules that live in screen files into `packages/domain`, with tests (v34 alignment check, 2026-12-08): `outcomeOf`, `artifactOf` (`Artifacts.tsx`: when the demo reached a real result), `archetypeOf` (`Stationery.tsx`), `summaryOf` (`Enquiry.tsx`), `tracesOf`, `heroOf` (`Playground.tsx`), `requestOf`, `responseOf` (`Inspector.tsx`), `nameOf` (`Project.tsx`). Screens only call them. *(`artifacts.ts`: `outcomeOf` and `artifactRan` (the rule half of `artifactOf`; the drawing stays in the screen); `playground.ts`: the sandbox data types, `fresh`, `rerun`, `sandboxTour`, `configKey`, `tracesOf`, `heroOf`; `story.ts`: `archetypeOf`; `conversation.ts`: `summaryOf`, `requestOf`, `responseOf`; `model.ts`: `nameOf`. Tests: `test/m32-rules.test.ts`.)*
- [x] Not ported (prototype-only) (v34 alignment check, 2026-12-08): `session.ts` (browser storage, three prototype states), `legacy.ts` (earlier browser stores), `samples.ts` (Fill demo data, Star Health).

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M32-1 | Where may a client's colours come from? v34 hand-studied one real company's site | The homepage's declared `theme-color` only, and only if it can carry white button text (4.5:1); otherwise no client branding. Never a logo | Automatic, public, no hardcoded client; D16 wants client branding |
| M32-2 | The insurance desk cited a real insurer's public pages | A fictional "sample insurer", labelled sample data, with the same general guidance | Star Health stays out (Q-V4); citing an insurer the client isn't would mislead |
| M32-3 | v34 no longer preselects implementation assistance for agencies without developers | Follow v34 (assistance off by default for everyone) | v34's rule "paid extras are never preselected"; the PM's prototype is final on business logic |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, the v34 domain is now in Studios. Three small calls we made while porting it; shout if any is wrong:
> 1. **Client colours in demos:** v34 had hand-picked colours for one real company. We take the colour a client's homepage declares for itself (its `theme-color`), and only if white button text stays readable on it; otherwise the demo uses neutral styling. Never a logo. OK, or do you want the agency to pick the colour?
> 2. **Insurance demo:** v34's insurance desk quoted a real insurer's web pages. We replaced them with a clearly labelled fictional "sample insurer" saying the same general things, so a demo for any insurer never cites a competitor. OK?
> 3. **Implementation assistance:** following v34, it's never preselected, even for agencies with no developers (v18 preselected it). Agreed?

## Left for later milestones

- Persisting projects, proposals, decisions and revisions (M33, TD-V4); routes `projects/<id>/<stage>/<step>` (M33).
- Switching onboarding to v34's stages and mapping stored drafts forward (`normalizeDraftV34`), the one-question intake, insurers on the insurance desk with v34's widgets, client colours in the experience (M35, TD-V2, TD-V3, TD-D2).
- Removing `v18.ts` as its last callers go (M33, M35, M38; TD-V1).
- Showing v34's test groups and the never-preselected assistance in the screens (M37, M38; TD-V6).

## Done when
- [x] `@agentkit/domain` passes the ported v34 suite plus agentkit's own tests; no sample data in production code. *(2026-12-08: 181 tests: 100 v34 domain + 10 v34 revision + 55 agentkit + 16 M32 rules.)*
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green. *(§5 met locally: no new endpoints or routes; typecheck, unit, backend, signed-in e2e, shots/axe and keyboard all pass. CI runs once the owner commits and pushes.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Whole milestone on branch `m32-domain-resync` (not committed). Three-way merge of the nine changed modules; nine new v34 modules plus `playground.ts`, `artifacts.ts` and `v18.ts`; samples stripped; insurance de-sampled; `clientBrand` from `theme-color` (site reader + schema); v34 record schemas; screen rules moved with tests; v18 call sites renamed (backend onboarding save, frontend stepper/Home/Clients/demo client). Tests: typecheck ✓; domain 181 ✓ (v34 100/109 ported + revision 10/10 + agentkit 55 + M32 16); backend 64 ✓ (63 + theme-color); frontend 17 ✓; signed-in e2e 156/156 ✓; `shots.mjs --all` 38 shots, no overflow, axe clean ✓; keyboard 17/17 ✓. `/api/health` 0.23 s, Neon DNS 40 ms (the full `npm test` still took ~10 min against Neon). Decisions M32-1..3 with a Slack question. | Owner review, commit, push (CI); then **M32b** (design system) and **M33**. |
