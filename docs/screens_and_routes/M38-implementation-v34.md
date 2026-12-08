# M38: Implementation on the existing release engine

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M37 (approval) · **Unlocks:** M39
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W6 / Phase D in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/deliver/{setup,build,test,review,deploy,verify}`. Opening this phase needs an approved current proposal; Development and Staging stay open for rehearsal.

## Tasks
- [ ] Approved configuration snapshot (`projects.data.baseline`); a later scope change forces a revision.
- [ ] Setup and access: simulated OAuth or a copyable client request, no credential fields; `requested` and `live` states. Live client connections only after the current proposal is approved; sandbox before that ([A4-3](../v34/00-scope-change.md), decided).
- [ ] Deterministic build that names the failing step and its fix (produces `solution.json` for M18 later).
- [ ] Test suite unchanged (fingerprint-bound, critical tests gate deploy).
- [ ] Review step recorded per fingerprint.
- [ ] Production gate: critical tests **and** approval of the current proposal version; staleness on scope or price change.
- [ ] Post-deploy verification against the real MCP endpoint once M19 lands (health, tool list, one scenario), recorded by `verifyRelease()` ([core flow Q5](../v34/02-core-flow-answers.md)).

- [ ] Staging first, then promote the same version to Production (v34 alignment check, 2026-12-08); Production still needs passing tests and the current approval.

## Done when
- [ ] Production deploy refused without an approved current version (backend test); Dev/Staging allowed.
- [ ] The definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
