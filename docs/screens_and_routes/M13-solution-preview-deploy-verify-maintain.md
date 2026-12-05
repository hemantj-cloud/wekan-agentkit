# M13: Solution II (preview, deploy, verify, maintain) (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M12 · **Unlocks:** M14

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `solutions/:id/preview` | `/solutions/:workId/preview` | `PATCH /api/work/:id` (previewed) |
| `solutions/:id/deploy?focus=` | `/solutions/:workId/deploy?focus=` | `POST /api/work/:id/releases`, `POST /api/work/:id/releases/:v/advance` |
| `solutions/:id/verify` | `/solutions/:workId/verify` | `POST /api/work/:id/releases/:v/verify` |
| `solutions/:id/maintain` | `/solutions/:workId/maintain` | `GET /api/work/:id` (health, usage, incidents, log), `PATCH` incident |

## Source (read-only)
- `Ui-inspiration/src/product/Solution.tsx:287-482`, `model.ts:262-372`

## Tasks

### Backend
- [x] `releases`, `usage`, `incidents` tables; the deploy state machine from the domain (`beginDeploy`/`advanceDeploy`/`verifyRelease`) runs server-side. A failed release resumes at its failed step with the same version; an unchanged live config is a no-op; a new version supersedes the old one only after verification.
- [x] Deploy refuses with 409 unless the server-side `deployable(work)` is true.
- [x] The deploy is a **labelled simulation** until the real deploy service is ported (persona `services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`, `mcp-template/`).

### Frontend
- [x] Preview (M06 `Demo`), Deploy (environments, 4 steps, failure + resume, history), Verify, Maintain (health, `Spark`, incidents, log, maintenance steps).
- [x] **No** "Simulate an incident" or "Simulate a week of traffic". Usage starts empty: "No usage recorded yet".

## Done when
- [x] Test → Preview → Deploy → Verify → Maintain works and is persisted; a failed deploy resumes correctly; all simulated parts are labelled.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | Backend: `POST /api/work/:id/releases` (409 `NOT_DEPLOYABLE` unless server-side `deployable`; unchanged live config → `noop`; failed/interrupted release for the same fingerprint resumes at its failed step with the same version), `POST …/releases/:v/advance` (one step per request; the server owns the sequence; a config change mid-deploy stops the release, committed, then 409 `CONFIG_CHANGED`; the practice failure is logged as such), `POST …/releases/:v/verify` (domain `verifyRelease` on the deployed config; live only), `PATCH /api/work/:id/incidents/:incidentId` (reconnect, then resolve). 6 vitest tests (resume, no-op, 409, supersede only on go-live, stop mid-deploy, incidents, cross-workspace 404). Frontend: Preview (immersive demo, marks `previewed`), Deploy (environments, 4 steps, labelled practice failure, retry, interrupted → resume, history), Verify (deployed config, checks, promote), Maintain (health, empty usage "No usage recorded yet", incidents, log, routine). Labels: "Simulated deployment · nothing is published", "simulated deployment", "Reconnect (sandbox · simulated)". e2e desktop: preview → practice failure at step 3 → refresh keeps it → retry reuses v1 → live → verify all pass → maintain empty usage, no simulators; mobile overflow on every stage. | M14 |
| 2026-12-05 | **Deviations.** (1) Releases, usage and incidents stay in `work.data` (JSONB, the domain `Work` record) instead of separate `releases`/`usage`/`incidents` tables; one row lock per mutation keeps the state machine consistent. No schema change. Revisit when a real deploy service writes usage (Phase 3). (2) Nothing creates incidents or usage yet (no simulators by design), so the incident UI is covered by backend tests that seed an incident, not by e2e. (3) The deploy is still a labelled simulation; the real deploy service (persona `deploy.service.ts`, `mcp-bundler.ts`, `nitrocloud.adapter.ts`) is Phase 3. | |
