# M01: Shared domain package

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M00 · **Unlocks:** M02–M08

## Goal

`packages/domain` (`@agentkit/domain`) holds the product rules and the API schemas, with **no I/O and no sample data**. The frontend and backend both import it.

## Source (read-only)

- `Ui-inspiration/src/product/{catalogue,pricing,discovery,intake,conversation,advisor,model,billing,suite,tabular,walkthroughs}.ts`
- `Ui-inspiration/src/product/Onboarding.tsx:22-40` (`allowedStage`)
- `Ui-inspiration/tests/domain.test.mjs`, `tests/entry.ts`
- `Ui-inspiration/docs/PRODUCT_TRANSFORMATION.md` ("Key rules")

## Tasks

### Rules
- [x] `catalogue.ts`, `pricing.ts`, `conversation.ts`, `advisor.ts`, `billing.ts`, `suite.ts`, `tabular.ts`, `walkthroughs.ts`: copy.
- [x] `discovery.ts`: copy **without** `fictionalSites`, `examples`, `fictionalRead`, `preparedRead`, `isFictionalHost`, the `'fictional'` status, or the network call in `readSite` (that moves to the backend in M04). Keep `hostOf`, `evidenceFor`, `rank`, `discover`, `kindOf`, the labels, and `siteText`.
- [x] `intake.ts`: copy **without** `demoAnswer`.
- [x] `model.ts`: copy **without** `demoWorkspace`, `migrateV7`/`V7Workspace`, `legacyStages`/`oldStages`, `applySampleSetup`/`sampleSetup`, `simulateIncident`, `simulateTraffic`, the `runTests` `inject` parameter, `Mode`, `origin: 'fictional'|'earlier'`, or `'google-simulated'`. Change `Workspace.version` to schema version 1.
- [x] Move `allowedStage()` (from `Onboarding.tsx`) and `priority`/`stageFor` (from `Workspace.tsx:66-82`) into `onboarding.ts` / `model.ts`, so the server can enforce them too.
- [x] Move the demo starter messages (`sampleMessagesFor`) next to the scripts in `conversation.ts`, as labelled simulation content. Move the advisor suggested questions into `advisor.ts`, built from capability definitions and containing no invented names. Neither may import `samples.ts`.

### API schemas (`src/api/`)
- [x] zod schemas + inferred types for every Phase 1 endpoint in [02-api-contract.md](02-api-contract.md): `Draft`, `DraftPatch`, `SiteRead`, `SaveRequest`/`SaveResponse`, `Me`, `ApiError`.
- [x] `DraftPatch` allows only known fields with bounded lengths: name ≤120, website ≤300, note ≤5,000, links ≤10 × ≤300 chars, file text ≤200 KB total.

### Tests
- [x] Port the domain tests to vitest. Delete the cases for the removed sample, fictional or migration code. Keep every rule test (discovery thresholds 3/5, recommendations, intake ≤3 questions, economics, fingerprints, deploy resume, billing).
- [x] Add tests for `allowedStage` and the schema bounds.

## Removed in this milestone
- All of `samples.ts`, the fictional fixtures, the Medline prepared read, `demoWorkspace`, the v7 migration, legacy aliases, sample setup, simulators, `demoAnswer`, simulated-Google account types.

## Done when
- [x] `grep -rniE "sample|fictional|demoWorkspace|migrateV7|simulate(Incident|Traffic)|\.example" packages/domain/src` returns only honesty-label text and labelled conversation content.
- [x] `npm test -w packages/domain` passes; the frontend and backend both import from `@agentkit/domain`.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | `@agentkit/domain` without samples/fixtures/migrations/simulators. Starter messages moved to conversation.ts, advisor questions to advisor.ts, `exampleDemoClient` added. 52 vitest tests pass (fixtures for ranking tests live in test/fixtures.ts only). **Deviation:** the API sends the whole draft (`PUT /api/onboarding`) instead of field patches; the server re-validates it, owns the site read, the measured time and the stage guard. | see README pointer |
