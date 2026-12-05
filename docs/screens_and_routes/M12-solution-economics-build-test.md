# M12: Solution I (economics, build, test) (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M11 · **Unlocks:** M13

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `solutions/:id` | `/solutions/:workId` → the current stage | `GET /api/work/:id` |
| `solutions/:id/earnings\|explore` | `/solutions/:workId/economics` | `PATCH /api/work/:id` (estimate, caps) |
| `solutions/:id/build?focus=` | `/solutions/:workId/build?focus=` | `PATCH /api/work/:id` (config) |
| `solutions/:id/test` | `/solutions/:workId/test` | `POST /api/work/:id/tests` |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:395-408`, `Solution.tsx:1-286`, `model.ts` (fingerprint, tests), `suite.ts`

## Tasks

### Backend
- [x] `GET/PATCH/DELETE /api/work/:id`, scoped to the workspace. PATCH validates with domain schemas and logs to `work_log`.
- [x] `POST /api/work/:id/tests`: runs the domain suite server-side and stores the result with its fingerprint. The server decides `deployable`.
- [x] Tests: a price edit keeps the tests valid; a capability/connection/model change invalidates them.

### Frontend
- [x] `SolutionRoute` + the `Solution` frame (7-stage stepper, locked stages, remove dialog, `?welcome`, `?focus`). The URL says `economics`; internally it's `earnings`.
- [x] Economics: the `Earnings` from M07, plus "Client said yes: start building".
- [x] Build: capabilities, integrations ("Sandbox · simulated" until real OAuth), customize, `HelpChoice`, `ToolInspector`. **No** sample-setup banner or `sampleBuild` FillDemo.
- [x] Test: run, grouped results, why/fix, `fixTab` deep links, `TraceView`, stale-result state; Deploy unlocks only when every critical check passes. **No** "Simulate a timeout".

## Later (real backend)
- Real integration OAuth + encrypted secrets (persona `adapters/calendar/`, `routes/integrations.routes.ts`, `INTEGRATION_ENCRYPTION_KEY` pattern).

## Done when
- [x] A saved solution moves Economics → Build → Test → Deploy unlocked, all persisted.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | Backend `routes/work.ts`: `GET/PATCH/DELETE /api/work/:id` (workspace-scoped; another workspace's id → 404 on every verb; PATCH validates capabilities/connections against the template; DELETE → 409 `WORK_LIVE` if live) and `POST /api/work/:id/tests` (domain `recordTests` on the server, bound to the fingerprint; `deployable` computed from it). 5 vitest tests incl. price edit keeps tests valid, model/connection/capability change invalidates. Frontend: `SolutionRoute` (`/solutions/:id` → current stage, `economics` ↔ `earnings`, unknown → not found), `Solution` frame (stepper, `?welcome`, `?focus`, Economics with "Client said yes: start building" and "Not pursuing this" dialog), Build (capabilities & rules, integrations "Sandbox · simulated", tools & resources, customize, get help; live preview "draft · simulated"), Test (server run, grouped cases, expected/actual, fix deep links, TraceView, stale state, "Preview the solution" only when every critical check passes). `useWorkEditor`: optimistic edits, debounced PATCH, server actions flush first. e2e: desktop connects sandboxes + approval + escalation → all checks pass → persists across refresh → rename makes results stale; both viewports no overflow. | M13 |
| 2026-12-05 | **Deviations.** (1) The activity log lives in `work.data.log` (JSONB, same as the domain record) instead of a separate `work_log` table; no schema change. (2) The stepper links aren't locked (same as the prototype); each later stage gates itself, and the server refuses deploys unless deployable (M13). Preview → Maintain render only the frame until M13. (3) Bug found by e2e and fixed: edits built on a stale server snapshot (sandbox-connect timer, overlapping PATCH replies) and silently reverted the config; the editor now uses a live server ref and a pending-request counter. (4) The stale-results dock says "Run tests again". (5) e2e: the onboarding question click now verifies `aria-checked` (the earlier intermittent flake: an early click was lost on re-mount), and the signed-in save step tolerates the dialog already being open. No "Simulate a timeout", no sample-setup banner. | |
