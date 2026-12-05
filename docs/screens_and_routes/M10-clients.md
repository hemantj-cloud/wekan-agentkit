# M10: Clients (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M09 · **Unlocks:** M11

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `clients` | `/clients` | `GET /api/clients`, `POST /api/clients/import`, `GET /api/clients/export.csv` |
| `clients/new`, `intake/:step` | `/clients/new`, `/clients/new/:step` | `/api/clients/intake` (the onboarding draft scoped to the workspace: GET, PATCH, site-read, save) |
| `clients/new/:templateId` | `/clients/add?template=` | `POST /api/clients` (+ `POST /api/work` when there's a template) |
| `clients/:id` | `/clients/:clientId` | `GET/PATCH/DELETE /api/clients/:id`, `POST /api/clients/:id/site-read` |
| `solutions` | `/solutions` → `/clients` | – |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:121-343`, `tabular.ts`, `Onboarding.tsx` (workspace variant)

## Tasks

### Backend
- [ ] Clients CRUD with workspace scoping (every query filtered by the session user's workspace; test cross-workspace access → 404).
- [ ] Import: CSV/XLSX parsed with the domain `tabular`, duplicates counted (`findClient` rule), size limits.
- [ ] Export CSV.
- [ ] Intake: reuses the onboarding service with `workspace_id` set and no sign-in step; save → `saveDraft` semantics.
- [ ] `POST /api/clients` with an optional `templateId` → client + work at stage `build`, **without** `applySampleSetup`.

### Frontend
- [ ] `/clients`: list, empty state, import preview → add all → flash, export. **No** sample-import FillDemo.
- [ ] `/clients/new/*`: the M05–M07 onboarding components with `variant="workspace"`.
- [ ] `/clients/add`: the short form, duplicate link, validation. **No** FillDemo or fictional-origin logic.
- [ ] `/clients/:clientId`: the site summary + re-read, opportunities (M06 components), solutions, editable note (re-ranks on the server). **No** note FillDemo. A not-found state.

## Done when
- [ ] Add a client both ways, import a real CSV, export, open the detail page, re-read, and start a solution. All persisted in Neon.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
