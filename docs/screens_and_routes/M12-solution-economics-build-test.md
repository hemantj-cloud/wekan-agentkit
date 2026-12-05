# M12: Solution I (economics, build, test) (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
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
- [ ] `GET/PATCH/DELETE /api/work/:id`, scoped to the workspace. PATCH validates with domain schemas and logs to `work_log`.
- [ ] `POST /api/work/:id/tests`: runs the domain suite server-side and stores the result with its fingerprint. The server decides `deployable`.
- [ ] Tests: a price edit keeps the tests valid; a capability/connection/model change invalidates them.

### Frontend
- [ ] `SolutionRoute` + the `Solution` frame (7-stage stepper, locked stages, remove dialog, `?welcome`, `?focus`). The URL says `economics`; internally it's `earnings`.
- [ ] Economics: the `Earnings` from M07, plus "Client said yes: start building".
- [ ] Build: capabilities, integrations ("Sandbox · simulated" until real OAuth), customize, `HelpChoice`, `ToolInspector`. **No** sample-setup banner or `sampleBuild` FillDemo.
- [ ] Test: run, grouped results, why/fix, `fixTab` deep links, `TraceView`, stale-result state; Deploy unlocks only when every critical check passes. **No** "Simulate a timeout".

## Later (real backend)
- Real integration OAuth + encrypted secrets (persona `adapters/calendar/`, `routes/integrations.routes.ts`, `INTEGRATION_ENCRYPTION_KEY` pattern).

## Done when
- [ ] A saved solution moves Economics → Build → Test → Deploy unlocked, all persisted.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
