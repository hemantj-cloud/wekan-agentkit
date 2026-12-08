# M38: Implementation on the existing release engine

**Status:** Done locally, except post-deploy verification against a real MCP endpoint (waits for M19) · **Started:** 2026-12-08 · **Completed:** 2026-12-08 (locally)
**Depends on:** M37 (approval) · **Unlocks:** M39
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W6 / Phase D in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/deliver/{setup,build,test,review,deploy,verify}`. Opening this phase needs an approved current proposal; Development and Staging stay open for rehearsal.

## Tasks
- [x] Approved configuration snapshot (`projects.data.baseline`); a later scope change forces a revision. *(The approved snapshot is the project's `agreement` (scope fingerprint, components, capabilities, prices, proposal version), recorded by the server on approval (M37-1). A later scope or price change makes it stale (`agreementStale`), which reopens Proposal and refuses Production (M38-1).)*
- [x] Setup and access: simulated OAuth or a copyable client request, no credential fields; `requested` and `live` states. Live client connections only after the current proposal is approved; sandbox before that ([A4-3](../v34/00-scope-change.md), decided). *(v34 Setup: Authorize (simulated), Request from the client (copyable request), They don't have one; no credential fields. All connections are sandbox until M19; there is no live connection state to gate yet (M38-2).)*
- [x] Deterministic build that names the failing step and its fix (produces `solution.json` for M18 later). *(`POST /api/work/:id/build` runs `recordBuild` on the server; the page shows each step and the fix for the one that stops it.)*
- [x] Test suite unchanged (fingerprint-bound, critical tests gate deploy). *(`POST /api/work/:id/tests`. v34's “Simulate a timeout” stays out (developer simulator, 00-migration-rules §2); the deploy practice failure stays as before.)*
- [x] Review step recorded per fingerprint. *(Review marks travel with the sync, but the server binds a new mark to the current fingerprint and keeps an unchanged one as stored, so an old review can't carry over to a new configuration.)*
- [x] Production gate: critical tests **and** approval of the current proposal version; staleness on scope or price change. *(`POST /api/work/:id/releases` with `env: production` returns 409 `NOT_APPROVED` without a current approval and 409 `NOT_REVIEWED` without a review; a deploy in progress stops if the approval goes stale. Development and Staging stay open.)*
- [ ] Post-deploy verification against the real MCP endpoint once M19 lands *(waits for M19; verification today checks the deployed configuration in the sandbox, labelled simulated)*
  - original: Post-deploy verification against the real MCP endpoint once M19 lands (health, tool list, one scenario), recorded by `verifyRelease()` ([core flow Q5](../v34/02-core-flow-answers.md)).

- [x] Staging first, then promote the same version to Production (v34 alignment check, 2026-12-08); Production still needs passing tests and the current approval. *(v34's environment switch and “Promote to Production” (the same configuration); the gate applies.)*

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M38-1 | Separate `projects.data.baseline` snapshot? | No: the agreement the server records on approval is the snapshot | It already holds scope, components, capabilities and prices; two copies could disagree |
| M38-2 | Live client connections after approval (A4-3) | All connections stay sandbox, labelled simulated, until the hosting adapter (M19) exists | Nothing real to connect yet; the gate is ready when a live state is added |
| M38-3 | Old `/solutions/:id/:stage` links | Redirect to the same step in the solution's project | Bookmarks and Billing links keep working; one place to work |
| M38-4 | Double clicks on Build, Run tests, Deploy | One server action per solution at a time; a second click is ignored | A double click built seven times in the browser walk |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, Implementation is rebuilt on the server: setup and access, build, tests, review, deploy (Development, Staging, Production) and verify. Production now needs the client's approval of the current proposal and a reviewed build; changing scope or price after approval closes Production until the client approves again. Everything stays simulated and labelled until the hosting connection exists. One question: when the scope changes after approval, should a solution that's already live keep serving the old approved version (our default), or should we flag it on Home as “needs re-approval”?

## Done when
- [x] Production deploy refused without an approved current version (backend test); Dev/Staging allowed. *(`backend/test/deploy.test.ts` “Production needs the current approval and a reviewed build”: NOT_APPROVED, Staging 200, NOT_REVIEWED, stale after a price change.)*
- [x] The definition of done in 00-migration-rules.md §5 is met. *(e2e journey continues from v2: approved → Setup → Build → Test → Review → Deploy → Verify → Operations, checked on the server; axe clean on all six steps after one fix (keyboard-reachable playground output); both viewports, no overflow.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Ported v34 `Deliver` and `Solution` (Test, Preview, Deploy, Verify) onto the server's release engine (`serverFor` in `v34/Deliver.tsx`); build endpoint; Production gate; review binding in the sync; `/solutions` redirects; old solution screens removed; NitroStack copy removed. | M39 (Operations: Live, Maintain, Settings, Help). |
