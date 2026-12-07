# M08: Share page and Vercel deploy

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M07 · **Unlocks:** Phase 2

## Goal

Port the public share page, then deploy the frontend to **agentkit.vercel.app** and the backend to **agentkit-api.vercel.app**, with first-party cookies through a rewrite (D7). Phase 1 is done when the onboarding works on the live URL.

## Source (read-only)

- `Ui-inspiration/src/product/App.tsx:164-178` (`SharePage`), `Demo.tsx:44` (`shareLink`)

## Tasks

### Share page (`/share/:templateId`)
- [x] A public layout with only the wordmark.
- [x] Sanitise the query exactly as the prototype does: `n` ≤80 chars; `h` stripped to `[\w.-]` ≤120; `k` must be a `kindLabel` key; `c` filtered to the template's capabilities (core always on); `a=0` turns approval off.
- [x] `Demo` without the canvas, plus the footer "A demonstration with sample data. Bookings, messages and orders are simulated; nothing reaches a real system."
- [x] **Never** renders cost, profit, margin, rates or hours. A test asserts that none of these strings or the Earnings components appear.
- [x] (Done: `SharePage.tsx:13`; OG meta in M17 B3.) Invalid template → "This demo link isn't valid". `<title>` and OG meta use the template name only.
- [x] Share links use `VITE_PUBLIC_APP_URL` = `https://agentkit.vercel.app`.

### Backend on Vercel (`agentkit-api`)
- [x] Export `buildServer()` through a Vercel function entry (Fastify on Vercel's Node runtime). Root directory `backend`, with the workspace package `@agentkit/domain` built first.
- [x] Env vars (Production + Preview): `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (the agentkit DB), `SESSION_SECRET` (a new prod value), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=https://agentkit.vercel.app/api/auth/google/callback`, `PUBLIC_APP_URL=https://agentkit.vercel.app`, `NODE_ENV=production`.
- [x] Run the migrations against the production agentkit DB from the CLI, not on each cold start.
- [x] The site reader works in the Vercel runtime (DNS lookup + fetch); check the timeouts against the function's max duration.

### Frontend on Vercel (`agentkit`)
- [x] Root `frontend`. A `vercel.json` with a rewrite `/api/(.*)` → `https://agentkit-api.vercel.app/api/$1`, plus the SPA fallback to `index.html`.
- [x] `VITE_PUBLIC_APP_URL` set.
- [x] Cache headers: hashed assets immutable; `walkthroughs/*` cached long.

### Release steps (**ask the user before running**)
- [x] Check that the names `agentkit` and `agentkit-api` are free on vercel.app. Otherwise agree on a fallback (e.g. `wekan-agentkit`, `wekan-agentkit-api`) and update `PUBLIC_APP_URL`, `GOOGLE_REDIRECT_URI` and the README.
- [x] `vercel link` + `vercel deploy --prod` for the backend, then the frontend (account `hemantj-cloud`).
- [x] The user adds the production redirect URI in Google Cloud Console.

### Smoke test on production
- [x] `/api/health` → `db: up`.
- [x] Full onboarding on `https://agentkit.vercel.app` with a real site and real Google sign-in → the rows exist in the production agentkit DB.
- [x] Open a share link in a private window: it works, with no economics.
- [x] The cookie is first-party, `Secure`, `HttpOnly` and `SameSite=Lax`.
- [x] 1440×900 and 390×844 on the live URL.

## Done when
- [x] Phase 1 is live and the smoke test passes. The deployed URLs are recorded in the README and in `agentkit/CLAUDE.md`.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | `agentkit.vercel.app` is taken by another account (returns 500), so the fallback names are live: **https://wekan-agentkit.vercel.app** (frontend, static + rewrites) and **https://wekan-agentkit-api.vercel.app** (Fastify bundled by esbuild into one Vercel function, region iad1). /api is rewritten through the frontend so cookies are first-party (verified: HttpOnly; Secure; SameSite=Lax). Prod env vars set (new SESSION_SECRET). e2e passes against production. Production and local dev share the `agentkit` database. | see README pointer |
| 2026-12-03 | Not done yet: OG meta tags (title only); real Google sign-in on production (needs the Console redirect URI). The bullets above still say agentkit.vercel.app: the live names are wekan-agentkit(-api). | user |
| 2026-12-04 | Real Google sign-in verified on production by the user: 1 user, 1 workspace, 1 client, 1 solution and a signed-in session in the `agentkit` DB. | M09 |
