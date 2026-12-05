# M09: Workspace home (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M08 · **Unlocks:** M10

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `#/saved`, `#/saved/home` | `/home` | `GET /api/workspace` (workspace + clients + work summaries) |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:64-119` (`priority`, `stageFor`, `Progress7`, `Home`); `priority`/`stageFor` are already in the domain since M01.

## Tasks

### Backend
- [x] `GET /api/workspace`: the workspace, clients, and work with their latest release/health summaries. Top matches for clients without work are computed server-side with `matchesFor`.
- [x] Tests: an empty workspace, and one with a saved solution.

### Frontend
- [x] Replace the M07 minimal landing.
- [x] Empty state: "Find your first opportunity", primary → `/clients/new`, secondary → `/templates`.
- [x] The "What's next" card (one `--cta`), the start-new buttons, the In progress / Live / New opportunities lists, the "Everything is running" heading, and `Progress7`.
- [x] `WorkspaceLayout` sidebar with the real agency name and owner from the API.

## Removed
- The prototype's populated Home came from `demoWorkspace`. Nothing here reads samples.

## Done when
- [x] A new user sees the empty state; after onboarding, they see "What's next" for the saved solution.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | `GET /api/workspace` (routes/workspace.ts) returns the domain workspace + expenses and server-ranked `matches` for clients without work, validated by `WorkspaceResponse`. New `services/workspace.ts` helpers used by every Phase 2 route: `requireWorkspace` (401/404), `mutate` (one transaction, workspace row locked `FOR UPDATE`, persists inserts/updates/**deletes**, upserts guarded by `setWhere workspace_id`). Frontend: `WorkspaceLayout` (sign-in guard, sidebar from the API, loading/error states), `WorkspaceContext`, `Home` + `Progress7`; Landing removed. Tests: backend (401/404, empty workspace, saved solution, no cross-workspace leak), frontend unit (`homeLists`), domain (priority). e2e: signed-out guard; signed-in Home at both viewports (one CTA, no overflow, hard refresh). Empty state checked by screenshot at both sizes. | M10 |
| 2026-12-05 | **Deviations.** (1) Domain bug fixed: `priority()` gave build-stage work 10 and test-stage work 9, so a freshly saved solution appeared in neither "What's next" nor "Live"; non-deployed work is now 4 ≤ p < 5 (same order). (2) Sidebar has a **Sign out** link (not in the prototype): with real sessions every workspace page needs a way out before M15. (3) Sidebar shows the owner (falls back to the Google email) instead of the prototype's scope label. (4) Mobile CSS fixes in `base.css`: `.shell` rows stretched to 100vh, wekan.css desktop sidebar padding overrode the mobile one, and the next-card text column couldn't shrink. (5) Backend vitest timeout raised to 120 s: Neon round-trips from this machine measured 300–1000 ms. (6) `frontend npm test` was failing before this milestone (no test files); now has unit tests. (7) Not deployed after M09 (no schema change; the Clients/Templates links land in M10/M11). | |
