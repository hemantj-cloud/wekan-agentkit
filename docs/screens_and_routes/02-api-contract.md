# API contract: frontend ↔ backend

- All routes are under `/api`. Locally the browser reaches them through the Vite proxy; on Vercel, through the frontend rewrite (decision D7). Same origin, so cookies are first-party.
- Request and response bodies are defined once as **zod schemas in `packages/domain/src/api/`**. The backend validates with them, and the frontend infers its types from them.
- Errors always have the shape `{ error: { code: string, message: string } }` with a proper HTTP status. The frontend shows `message`.
- Every mutating request needs the session cookie plus the header `X-Requested-With: agentkit` (CSRF guard; the cookie is `SameSite=Lax`).

## Session model

| Cookie | Value | Flags |
|---|---|---|
| `wk_sid` | Random 32-byte id; the DB stores its SHA-256 only | `HttpOnly; Secure` (prod); `SameSite=Lax`; `Path=/`; 30-day sliding expiry |

- The first `GET /api/onboarding` with no cookie creates an **anonymous session**.
- Google sign-in **rotates** the session id and sets `user_id`. The open onboarding draft moves with it.
- Logout deletes the session row and clears the cookie.

## Endpoints (Phase 1)

| Method & path | Auth | Request | Response | Milestone |
|---|---|---|---|---|
| `GET /api/health` | none | – | `{ ok, db: 'up'\|'down', version }` | M00 / M02 |
| `GET /api/auth/me` | session | – | `{ user: { id, email, name, picture } \| null, workspace: { id, name } \| null }` | M03 |
| `GET /api/auth/google/start?returnTo=` | session | – | 302 to Google (state = signed nonce + returnTo, restricted to relative paths) | M03 |
| `GET /api/auth/google/callback?code&state` | session | – | 302 to `returnTo` (or `/start/save?error=…`) | M03 |
| `POST /api/auth/logout` | session | – | 204 | M03 |
| `GET /api/onboarding` | session (anon ok) | – | `{ draft: Draft }` (creates a blank draft if none exists) | M04 |
| `PATCH /api/onboarding` | session | `DraftPatch` (stage, client fields, answers, qStep, templateId, caps, estimates, progress, agency, activeMsDelta) | `{ draft }`. 409 `STAGE_NOT_ALLOWED` if the guard fails | M04 |
| `POST /api/onboarding/site-read` | session | `{ url }` | `{ site: SiteRead }`. Rate limited (10/min/session). SSRF-guarded | M04 |
| `POST /api/onboarding/restart` | session | – | `{ draft }` (blank) | M04 |
| `POST /api/onboarding/ai/:feature` (D32, 2026-12-09) | session (anon ok) | `{}`; `configuration` takes `{ templateId }` (a kit id) | `feature` is `ranking` or `configuration`. Inputs are built from the stored draft (the browser waits for its pending save first). Answers `{ feature, source, reason?, order }` or `{ …, templateId, capabilities }` (core always included). Saves nothing. Anonymous calls follow `AI_ANON_ENABLED` and the anonymous caps; signed-in calls the workspace cap. 400 unknown feature or template. Workspace twin: `POST /api/clients/intake/ai/:feature`. The intake's `site-read` now runs the AI findings too | D32 |
| `POST /api/onboarding/sample` | session | – | `{ draft }` with the labelled sample business (Path B) and its prepared read, set only here (`backend/src/services/sample.ts`); the client can't set `client.sample` itself and site reads don't overwrite it. Workspace twin: `POST /api/clients/intake/sample` | M35 |
| `POST /api/onboarding/save` | **signed in** | `{ agencyName, ownerName }` | `{ workspaceId, clientId, workId, projectId, redirect }`. v34 (M35): one project per kept opportunity, `redirect` = `/projects/:id/discover/client?welcome` (a repeat save: `?resumed`). The sample business saves only the workspace: `clientId`/`workId`/`projectId` null, `redirect` = `/projects/new?first`. 401 if anonymous | M04, M35 |

## Phase 2 endpoints (shape only; detailed in each milestone)

`/api/workspace` (GET, PATCH name/owner/agency/settings; `settings` (M39, `SettingsSchema`) is sent whole: website, logoText, brandColor, rate, setupMargin, monthlyMargin, validDays) · `/api/clients` (GET, POST, import) · `/api/clients/:id` (GET, PATCH, DELETE, POST site-read) · `/api/clients/:id/intake` (the onboarding draft scoped to the workspace) · `/api/work` (POST start) · `/api/work/:id` (GET, PATCH config/estimate/stage, DELETE) · `/api/work/:id/build` (POST, M38: deterministic build stored on the solution) · `/api/work/:id/tests` (POST run) · `/api/work/:id/releases` (POST deploy, POST advance, POST verify; Production returns 409 `NOT_APPROVED` without the client's current approval and 409 `NOT_REVIEWED` without a reviewed build, M38) · `/api/billing` · `/api/billing/:clientId` · `/api/expenses` (POST, DELETE).

## v34 project endpoints (M33)

Every route goes through `requireWorkspace` and `mutate()`; another workspace's ids answer 404. Responses are `MutationResponse` (the whole workspace, now with `projects`, plus `projectId`/`redirect`).

| Endpoint | Body | Response / errors |
|---|---|---|
| `GET /api/projects/:id` | – | `{ project, client, next }` (`next` = `projectNext`) |
| `POST /api/projects` | `{ clientId }` or `{ client: { name, website } }`, optional `templateId`, optional `seed: { capabilities, estimate, progress, problem }` (M39, needs `templateId`; from the client page's opportunity panel) | Creates the client if new (same website **and** name = same client, D15), then the project; client details count as confirmed, so `redirect` = `/projects/:id/discover/questions`. A template already in a project for that client reopens it (`?resumed`). 400 bad template or website |
| `POST /api/projects/:id/sync` | `{ projects, client?, work }`: the records a project page changed, all for the project's client (M36) | Applies v34's edit functions on the server (`services/projectSync.ts`): other clients' or workspaces' records are refused (400/404); server-owned fields keep their stored values (client `site`; work `tests`, `releases`, `build`, `usage`, `incidents`; project `agreement`, `createdAt`, `origin`); a project holds one solution (409 `ONE_SOLUTION`) and a solution sits in one project (409 `IN_ANOTHER_PROJECT`); renaming to an existing client is 409 `DUPLICATE` (D15); shared proposals, decisions and revisions are immutable (409). Returns `MutationResponse` |
| `PATCH /api/projects/:id` | `{ phase?, step?, component? }` | Remembers the position only; 400 when the step isn't in the stage or the solution isn't in the project |
| `DELETE /api/projects/:id` | – | Removes the project and its solution; 409 `PROJECT_LIVE` |
| `POST /api/projects/:id/ai/:feature` (M42, D32) | `{}`; `revision` takes `{ request }` (1–6000 chars) | `feature` is `ranking`, `requirements`, `configuration`, `scope-wording`, `intro` or `revision`. Inputs are built from the stored project. Answers `{ feature, source: 'model' \| 'fallback', reason?, … }` with `order`, `requirements`, `{ workId, capabilities }`, `lines`, `intro` or `areas`. Saves nothing. 400 unknown feature, 404 other workspace. Not a `MutationResponse` |
| `GET /api/ai/mode` (M42) | – | `{ mode: 'rules' \| 'partial' \| 'full', model, tasks }`: the tasks that can call the model now (none without a model). Public, no data |

Storage (`backend/src/db/schema.ts`): `projects` (text id; carried projects are `p-<work id>`), `proposals` (one row per version; a shared version is refused any change, by the server with 409 `PROPOSAL_FROZEN` and by a database trigger), `proposal_decisions` and `revisions` (append-only; 409 `REVISION_RECORDED`; triggers refuse updates), `rates` (versioned, with status and the date checked; empty until Studios' prices exist, D27). `work` keeps each solution; its unique (client, template) index is gone. Solutions saved before projects get their project on read (`normalizeWorkspace`) and it is stored on the next write, or by `scripts/backfill-projects.ts`.

## Frontend mapping

| Frontend module | Calls |
|---|---|
| `src/api/client.ts` | `fetch` wrapper: base `/api`, `credentials: 'include'`, the CSRF header, error normalisation, zod parse of responses in dev |
| `src/api/onboarding.ts` | `getDraft`, `patchDraft` (debounced 400 ms for typing, immediate for stage changes, optimistic), `readSite`, `restart`, `save` |
| `src/auth/AuthProvider.tsx` | `me`, `signIn(returnTo)` (full-page navigation to `/api/auth/google/start`), `logout` |
