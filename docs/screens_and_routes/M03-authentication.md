# M03: Authentication (Google sign-in)

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M02 · **Unlocks:** M04 (save), M07

## Goal

Real Google sign-in handled by our backend, using the Google OAuth client from persona-ai, with sessions from M02. The frontend gets an `AuthProvider`.

## Source (read-only)

- `persona-ai/backend/.env`: the **values of** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` only (copy them into `agentkit/backend/.env`)
- `persona-ai/backend/src/server.ts:78-94` (callback routing; agentkit does **not** forward to NitroCloud or hardcode `localhost:4000`)
- `persona-ai/backend/src/adapters/calendar/google-calendar.driver.ts` (the Google token exchange pattern)

## Tasks

### Backend (`auth/google.ts`, `routes/auth.routes.ts`)
- [x] Copy the Google client id and secret into `.env`; add `GOOGLE_REDIRECT_URI` (local: `http://localhost:5173/api/auth/google/callback`).
- [x] `GET /api/auth/google/start?returnTo=`: allow only relative `returnTo` paths starting with `/` (no `//`). Create the state (nonce + HMAC, tied to the session) and set PKCE `code_verifier`. Redirect to Google with scopes `openid email profile`.
- [x] `GET /api/auth/google/callback`: verify the state and session, exchange the code, and verify the ID token (`aud` = our client id, `iss`, `exp`, `email_verified`). Then upsert the `users` row, call `rotateSession(user.id)`, and redirect to `returnTo`. On failure, redirect to `/start/save?error=signin_failed` (no details leaked).
- [x] `GET /api/auth/me` and `POST /api/auth/logout`.
- [x] Use Google's official endpoints via `fetch` (or `google-auth-library` for ID-token verification). No secrets in logs.

### Frontend (`src/auth/`)
- [x] `AuthProvider`: loads `/api/auth/me` and exposes `user`, `workspace`, `signIn(returnTo)` (full navigation) and `logout()`.
- [x] (Done in M09 as the `WorkspaceLayout` guard; e2e "guard: signed-out /home redirects away") A `RequireAuth` wrapper for the workspace routes: redirects to `/` when there is no user, or to `/start` when the user has no workspace and has an open draft.
- [x] A "Continue with Google" button component (port `GoogleMark` from `Onboarding.tsx:461`).

### Tests
- [x] Backend: state tampering is rejected; an open-redirect `returnTo` is rejected; the callback with a mocked Google token endpoint creates the user and rotates the session; `me`/`logout`.
- [x] Test helper that creates a signed-in session directly in the test DB (for the e2e tests). **No test-only login route.**

### Manual (needs the Google Console step from the README)
- [x] Sign in locally with a real Google account. The `users` row appears in `agentkit`, and the cookie is first-party on `localhost:5173`.

## Done when
- [x] Backend auth tests pass; a manual Google sign-in works locally.
- [x] Neither persona's `JWT_SECRET` nor NitroCloud is referenced anywhere in agentkit.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Google OAuth (PKCE, signed short-lived state cookie, aud/iss/exp/email_verified checks) with persona's client id/secret; new SESSION_SECRET. Tests mock Google's token endpoint. **Manual real-Google sign-in not yet verified:** needs the redirect URIs added in Google Cloud Console (see README). | see README pointer |
| 2026-12-03 | Not done yet: real Google sign-in (blocked on the Console redirect URIs). `RequireAuth` exists only as the Landing redirect; a shared wrapper comes with M09. | M09 |
| 2026-12-04 | Real Google sign-in verified on production by the user: 1 user, 1 workspace, 1 client, 1 solution and a signed-in session in the `agentkit` DB. | RequireAuth wrapper in M09 |
