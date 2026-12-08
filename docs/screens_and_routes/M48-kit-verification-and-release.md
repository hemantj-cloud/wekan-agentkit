# M48: Walkthroughs, verification, docs and release of the kit catalogue

**Status:** In progress · **Started:** 2026-12-09 · **Completed:** –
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

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. M41 Phase C2 and C5 moved here. | R1–R5 |
