# M48: Walkthroughs, verification, docs and release of the kit catalogue

**Status:** Done · **Started:** 2026-12-09 · **Completed:** 2026-12-09
**Depends on:** M44–M47 · **Includes:** M41 Phase C2 and C5

## Tasks

| # | Task | Check |
|---|---|---|
| R1 (C2) | Re-record the 10 walkthroughs with `scripts/record-walkthroughs.mjs`; regenerate `walkthroughs.ts`; delete the old clips; keep "Recorded simulation · sample data" | Each clip plays on the Templates page |
| R2 | Tests: domain, backend, frontend; full e2e with `E2E_SIGNIN=1`; `shots --all` with axe; keyboard pass | All green, counts in PM-REVIEW §10.4 |
| R3 (C5) | Docs: README tracker (M44–M48 in place of M27–M30) and decision log; tech-debt (TD-T6 closed, TD-V1/V9 closed, TD-T8 new); CLAUDE.md (Domain modules, "Where the code is"); PM-REVIEW §3 catalogue row, §7, §8 #3 fixed, header "Updated", §9 with commit, PR and production run | Read through |
| R4 | Release: PR → green CI (a cancelled pull_request run under TD-Q8 is replaced by the green push run on the same commit) → merge → pg_dump of production to `../backups/` → migrations (none expected) → template backfill dry run then `--prod` → deploy API and web → production e2e → `/api/ai/mode` still `partial` | Results below |
| R5 | Final docs PR (PM-REVIEW, milestone logs) merged | – |

## Decided here

| # | Decision | Why | Slack question for Dutta |
|---|---|---|---|
| M48-1 | The old walkthrough clips are deleted with the templates. | They show demos that no longer exist. | – |
| M48-2 | `v34/Video.tsx` re-exports the shared player instead of keeping a copy. | The copy used relative clip paths (broken on `/clients/:id`) and a play label without the visible length (axe `label-content-name-mismatch`). | – |

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. M41 Phase C2 and C5 moved here. | R1–R5 |
| 2026-12-09 | R1: ten clips re-recorded (`48a5fec`, ~39 MB); retired clips and manifest entries removed. | – |
| 2026-12-09 | R2: domain 204/204; backend 101/101 on `agentkit_test` (one suite at a time) plus 4 pure AI tests; frontend 31/31; local e2e with `E2E_SIGNIN=1` 187/187. A later run adds the ten finish-line checks, which all passed; that run was cut short when the checkout of `master` restarted the watched API mid-journey. `shots --all`: 62 screenshots, no overflow, axe clean after M48-2. Keyboard pass green. | – |
| 2026-12-09 | R4: PR #7. Its `pull_request` run's backend job was **cancelled** by the shared test-DB queue (TD-Q8); the `push` run on the same commit `28779c7` is green (check, backend, e2e). Merged as `017bcd7`. `pg_dump` → `backups/agentkit-prod-20261209-093258.dump`. Migrations: none pending (0005 is the latest; the first try ran on `agentkit_dev` because `npm run db:migrate -- --prod` from the root drops the flag, so use `cd backend && npx tsx --env-file=.env scripts/migrate.ts --prod`). Backfill: dry run, then `--prod` (M47). API and web deployed to production. Production e2e: two runs stalled at the sample business's first step (TD-Q6; the same path works when probed), the third passed **46/46**. `/api/ai/mode` → `partial`. | R5 |
| 2026-12-09 | R5: docs PR #8 (this log, PM-REVIEW, README), merged as `7ab8833`. | – |
| 2026-12-09 | Accuracy pass on PM-REVIEW against `master` (PR #9, `71c436d`): removed `POST work` from the API list, the working production-migration command, current line references, M36-3 under D32, §5.2 → Q4, both evaluation runs in Q4, D1–D32, the Phase 2b test re-run (local signed-in e2e 201/201 on `master`). The PM questions are collected in [../qna/open-business-questions.md](../qna/open-business-questions.md) § Q-P2b. | Send the Slack message to Dutta |
