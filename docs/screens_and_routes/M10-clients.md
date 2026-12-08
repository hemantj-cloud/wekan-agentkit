# M10: Clients (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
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
- [x] Clients CRUD with workspace scoping (every query filtered by the session user's workspace; test cross-workspace access → 404).
- [x] Import: CSV/XLSX parsed with the domain `tabular`, duplicates counted (`findClient` rule), size limits. Since M17 C1 (D15) a duplicate is the same website and the same name; rows on a known website with another name are added, with a “You already have … on …” hint (`sameSite` in the preview).
- [x] Export CSV.
- [x] Intake: reuses the onboarding service with `workspace_id` set and no sign-in step; save → `saveDraft` semantics.
- [x] `POST /api/clients` with an optional `templateId` → client + work at stage `build`, **without** `applySampleSetup`.

### Frontend
- [x] `/clients`: list, empty state, import preview → add all → flash, export. **No** sample-import FillDemo.
- [x] `/clients/new/*`: the M05–M07 onboarding components with `variant="workspace"`.
- [x] `/clients/add`: the short form, duplicate link, validation. **No** FillDemo or fictional-origin logic.
- [x] `/clients/:clientId`: the site summary + re-read, opportunities (M06 components), solutions, editable note (re-ranks on the server). **No** note FillDemo. A not-found state.

## Done when
- [x] Add a client both ways, import a real CSV, export, open the detail page, re-read, and start a solution. All persisted in Neon.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | Backend `routes/clients.ts`: `GET/POST /api/clients`, `GET/PATCH/DELETE /api/clients/:id`, `POST /api/clients/:id/site-read`, `POST /api/clients/import` (dry run → preview with duplicates, then add), `GET /api/clients/export.csv` (formula cells neutralised), intake `GET/PUT /api/clients/intake` + `/restart`, `/site-read`, `/save`, and `POST /api/work`. Onboarding service generalised to a `DraftScope` (session or workspace intake). New domain `startBuilding` (the prototype's begin, minus `applySampleSetup`). Migration 0001: unique `(workspace_id, host)` for clients with a website, plus indexes on expenses and drafts.workspace_id. Frontend: `Clients`, `AddClient`, `ClientDetail` (site summary + auto/re-read, needs chips, note, opportunities, start solution, remove), `IntakeRoute` (onboarding screens, `variant="workspace"`, outside the sidebar), `useServerDraft` hook shared with onboarding. Tests: 10 backend (cross-workspace 404 on every verb, duplicates, import, export, intake, delete); e2e at both viewports: list, short form + duplicate link, CSV import preview → add, export download, note persists across refresh, not-found, full intake (desktop). | M11 |
| 2026-12-05 | **Deviations.** (1) XLSX/CSV are parsed to rows in the browser (`xlsxRows` needs DOMParser); the server maps them with the domain `importRows` and de-duplicates with `findClient`, limits 2,000 rows × 40 columns, 2 MB file. (2) Client delete added (`DELETE` was in the contract; the prototype had no button): refused with 409 while a solution is live. (3) The intake's "Discard" replaces onboarding's "Restart". (4) Mobile sidebar shows only the avatar (agency name in its title) and an icon-only sign-out so all sections fit at 390 px. (5) `/solutions/:id/*` still redirects to `/home` until M12, so starting a solution lands on Home for now. (6) e2e fixes: names are unique per run; a shared `answerQuestions` helper waits for each answer (the onboarding questions step was intermittently not advancing with fixed 400 ms waits; a failure screenshot is now saved if it recurs); the intake uses a different site from onboarding because the same website correctly merges into the existing client. | |
| 2026-12-05 | **Released.** Migration 0001 applied to production `agentkit`; API and web redeployed (wekan-agentkit-api / wekan-agentkit, READY); `/api/health` → db up. e2e against https://wekan-agentkit.vercel.app: all checks pass (onboarding both viewports, signed-out `/home` guard, share page without economics). The signed-in workspace e2e runs locally only: production sign-in needs a real Google account. | M11 |
