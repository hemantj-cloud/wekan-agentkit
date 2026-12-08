# M19: Real deploy on NitroCloud, release tables (Phase 3, R1)

**Status:** Not started · **Started:** – · **Completed:** –
**v34 roadmap (2026-12-08):** NitroCloud documents no programmatic deploy API (dashboard Git/ZIP only; org API token without documented endpoints; CLI without deploy) and caps an organisation at 10 apps by default. Recommended: one app per Production solution, a shared app for Dev/Staging/demos; without an API, a generated Git repo per solution deployed by the NitroStack GitHub App. Production deploy also requires an approved current proposal (M38). Needs the NitroStack team's answer ([v34 plan §7 Q7](../v34/00-scope-change.md)).
**Decided (2026-12-08, [Q-V7](../v34/00-scope-change.md)):** use NitroCloud's Studio API, as persona-ai's `backend/src/adapters/nitrocloud.adapter.ts` does: Bearer key; create/list apps; `POST /api/v1/studio/apps/deployments/presign` (env vars) → `PUT` ZIP to S3 → `upload-complete` → `confirm` → poll `status`; one pending deployment per account, so queue deploys. One app per Production solution, one shared app for Dev, Staging and demos. Needed from NitroStack before go-live: the production base URL (persona's env points at `localhost:4000`, agentkit's is empty), API support for this use, and the 10-app cap. Deploy stays simulated and labelled until then.
**Depends on:** M18 · **Unlocks:** M20, M21
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `POST /api/work/:id/releases`, `/advance`, `/verify` | unchanged contract; `advance` may return `{ pending: true }` during the health-check poll |
| DB | new `releases`, `release_keys`, `usage_records`, `incidents` tables (design §5) |

## Source (read-only)
- `persona-ai/backend/src/services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`

## Tasks
- [ ] Drizzle tables `releases`, `release_keys`, `usage_records`, `incidents`; generated migration on dev, test, CI.
- [ ] `services/workspace.ts` assembles `Work.releases/usage/incidents` from rows; writes upsert rows in the work transaction. Domain unchanged; backend tests green.
- [ ] `scripts/migrate-work-jsonb.ts` (`--dry-run` default, `--verify`, `--prod`): copies JSONB arrays to tables idempotently, prints counts only.
- [ ] Dual-read release deployed; run the copy on prod; `--verify` passes. Neon branch backup of `agentkit` taken first.
- [ ] Cleanup release: drop the fallback; strip the arrays from `work.data` (separate deploy).
- [ ] `adapters/nitrocloud.ts`: platform key only, no 401 fallback, no default key, no MongoDB failsafe; `NITROCLOUD_API_URL`/`NITROCLOUD_API_KEY` required when `DEPLOY_DRIVER=nitrocloud`. Unit tests with undici MockAgent.
- [ ] Bundler: zip `mcp-runtime` + generated `solution.json` from `release.config`; store `bundleSha256`; the API bundle includes the runtime source.
- [ ] Deploy driver per design §3 (steps 0–3, one bounded step per `advance`, poll-once health check, resume, reject on `CONFIG_CHANGED`, revoke the previous key on supersede).
- [ ] Verify: `tools/list` on the live `serviceUrl` equals the release's tools; one journey via `execute`.
- [ ] Teardown on solution/workspace delete (best effort; confirm NitroCloud's delete endpoint first).
- [ ] UI: labels keyed to `release.driver`; Deploy shows the live MCP endpoint for real releases; pending health check shows a measured wait.
- [ ] e2e: simulated driver in CI; one manual real deploy of `leads` to NitroCloud prod recorded in the log.

## Honesty labels removed by this milestone
Deploy "Simulated deployment · nothing is published", "live … in simulation", Verify "· simulated", Maintain "simulated deployment" (only for releases with `driver = 'nitrocloud'`).

## Done when
- [ ] A tested solution deploys to NitroCloud and its MCP endpoint answers `tools/list` with the release's tools.
- [ ] Releases, usage and incidents are in tables on prod; JSONB copies removed after `--verify`.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
