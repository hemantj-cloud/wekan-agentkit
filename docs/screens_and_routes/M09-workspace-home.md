# M09: Workspace home (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M08 · **Unlocks:** M10

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `#/saved`, `#/saved/home` | `/home` | `GET /api/workspace` (workspace + clients + work summaries) |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:64-119` (`priority`, `stageFor`, `Progress7`, `Home`); `priority`/`stageFor` are already in the domain since M01.

## Tasks

### Backend
- [ ] `GET /api/workspace`: the workspace, clients, and work with their latest release/health summaries. Top matches for clients without work are computed server-side with `matchesFor`.
- [ ] Tests: an empty workspace, and one with a saved solution.

### Frontend
- [ ] Replace the M07 minimal landing.
- [ ] Empty state: "Find your first opportunity", primary → `/clients/new`, secondary → `/templates`.
- [ ] The "What's next" card (one `--cta`), the start-new buttons, the In progress / Live / New opportunities lists, the "Everything is running" heading, and `Progress7`.
- [ ] `WorkspaceLayout` sidebar with the real agency name and owner from the API.

## Removed
- The prototype's populated Home came from `demoWorkspace`. Nothing here reads samples.

## Done when
- [ ] A new user sees the empty state; after onboarding, they see "What's next" for the saved solution.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
