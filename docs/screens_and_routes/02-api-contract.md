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
| `POST /api/onboarding/save` | **signed in** | `{ agencyName, ownerName }` | `{ workspaceId, clientId, workId, redirect }`. 401 if anonymous | M04 |

## Phase 2 endpoints (shape only; detailed in each milestone)

`/api/workspace` (GET, PATCH name/agency) · `/api/clients` (GET, POST, import) · `/api/clients/:id` (GET, PATCH, DELETE, POST site-read) · `/api/clients/:id/intake` (the onboarding draft scoped to the workspace) · `/api/work` (POST start) · `/api/work/:id` (GET, PATCH config/estimate/stage, DELETE) · `/api/work/:id/tests` (POST run) · `/api/work/:id/releases` (POST deploy, POST advance, POST verify) · `/api/billing` · `/api/billing/:clientId` · `/api/expenses` (POST, DELETE).

## Frontend mapping

| Frontend module | Calls |
|---|---|
| `src/api/client.ts` | `fetch` wrapper: base `/api`, `credentials: 'include'`, the CSRF header, error normalisation, zod parse of responses in dev |
| `src/api/onboarding.ts` | `getDraft`, `patchDraft` (debounced 400 ms for typing, immediate for stage changes, optimistic), `readSite`, `restart`, `save` |
| `src/auth/AuthProvider.tsx` | `me`, `signIn(returnTo)` (full-page navigation to `/api/auth/google/start`), `logout` |
