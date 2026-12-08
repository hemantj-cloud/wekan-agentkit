# M16: Release hardening (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-08 (remaining items closed in M17 B4–B8)
**Depends on:** M00–M15

## Tasks

### Demo-data sweep
- [x] `grep -rniE "sample|fill demo|fictional|prototype|\.example|medline|awl|maple|localStorage" frontend/src backend/src packages/domain/src` returns only honesty labels and labelled conversation content.
- [x] No import from `../Ui-inspiration` or `../persona-ai`.
- [x] Fill in a table of the remaining "Simulated" labels and the backend work that will remove each one.

| Label location | Removed when |
|---|---|
| Build › Integrations "Sandbox · simulated", sandbox connect wait; Maintain incident "Reconnect (sandbox · simulated)" | Real OAuth connectors with encrypted secrets (persona `adapters/calendar/`, `routes/integrations.routes.ts`) |
| Test "Simulation chat … scripted simulation, not a live model", trace "Simulated execution with sample data"; Build live preview "draft · simulated"; Preview "Pre-deployment preview · draft · simulated"; tool inspector note | The template runs as a real MCP server on a model (persona `mcp-template/`, NitroStack) and the suite calls it |
| Deploy "Simulated deployment · nothing is published", "live … in simulation", Verify "· simulated", Maintain "simulated deployment" | Real deploy service (persona `services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`) |
| Maintain "No usage recorded yet"; Billing basis "Simulated" | Deployed servers report metered usage into `work.data.usage` (or a usage table) |
| Billing basis "Actual" (always empty) | A billing provider issues invoices |
| Onboarding/opportunity/template demos "Simulated with sample data", template example business "· simulated", walkthrough "Recorded simulation · sample data", share page "demonstration with sample data" | Stays: sales demos are simulations by design |

### Tests
- [x] Playwright covers: onboarding, add client both ways, import, solution Economics → Maintain, billing totals, share page without economics, sign-out.
- [x] Screenshot run on every route at 1440×900 and 390×844 with no horizontal overflow (port `Ui-inspiration/tests/screenshots.mjs`).
- [x] CI (GitHub Actions): typecheck, build, unit, backend tests against a Neon branch or `agentkit_test`, and e2e. (Green 2026-12-06 in M17, against its own `agentkit_ci` database.)

### Security and quality
- [x] Rate limits (site-read, auth, mutations), Helmet-style headers, CSRF header check everywhere, cookie flags, workspace scoping on every query (tests), and no secrets in logs.
- [x] (M17 B7) Accessibility: focus on route change, dialog focus trap, keyboard nav, labelled icons; reduced motion respected. axe clean on every route at both viewports; keyboard-only pass green.
- [x] Code-split Demo/Diagram; lazy-load videos.
- [x] Expired session/draft cleanup via a Vercel cron.

### Walkthroughs
- [x] (Ported: `frontend/scripts/record-walkthroughs.mjs`; dry run is M17 B8.) Port `Ui-inspiration/scripts/record-walkthroughs.mjs`, and re-record any template whose demo changed. Keep the "Recorded simulation · sample data" label.

### Carried over from Phase 1 (deferred in those milestones' logs; scheduled in [M17](M17-closeout-and-phase3-readiness.md) §B)
- [x] (M17 B1) M04: cache homepage reads in `site_reads_cache` for 10 minutes (table exists, unused).
- [x] (M17 B2) M04: site-reader tests against a local HTTP server + DNS stub (redirect to a private IP, 6 s timeout, size cap). Address/hostname/parsing tests exist.
- [x] (M17 B3) M08: OG meta tags on the share page (title only today).
- [x] (M17 B4) M05: component tests for the step guard and error states (`frontend/src/app/__tests__/OnboardingRoute.test.tsx`).
- [x] (M17 B5) M06: e2e for the honest empty state (unreadable site, no recommendation) in `tests/e2e.mjs`.
- [x] (M17 B9) M02: `client_files` table: **moved to Phase 3 R3 ([M23](M23-knowledge-and-crawl.md))**, since it needs blob storage. Files stay as bounded text in `clients.data` until then.
- [x] (M17 B6) M00: shell audit (offline banner, status banner timing, skip link, error boundary) with tests in `__tests__/shell.test.tsx`.

## Done when
- [x] All milestones are `Done`; CI is green (last pushed commit `71fcf81`); the sweep is clean; production smoke test passes (2026-12-05 release).

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | **Sweep:** clean apart from honesty labels, `.examples` catalogue fields and code comments; fixed "wherever this prototype is running" in the share-link toast and a Medline example comment. No imports from the reference folders. **Security:** API sends CSP `default-src 'none'`, X-Frame-Options, Referrer-Policy, CORP, nosniff, no-store; web sends CSP (self only, Google profile images), Permissions-Policy, HSTS, X-Frame-Options; per-session mutation limit (120/min, Postgres-backed, IP fallback) on top of the site-read and auth limits; CSRF header on every mutation; cookie httpOnly/secure/SameSite=Lax; workspace scoping tested per route family (clients, work, deploy, billing, account); logger redacts cookies/authorization. `GET /api/cron/cleanup` (bearer `CRON_SECRET`, timing-safe; 404 without) runs `sweepExpired` daily via Vercel Cron, now also clearing day-old rate-limit windows; `CRON_SECRET` set in the API project. 3 hardening tests. **Quality:** route-level code splitting (entry 543 kB → 189 kB; Demo/Diagram/Earnings in their own chunks), videos already `preload="none"`; focus moves to the page/stage heading after navigation; 404 page padding. **Tests:** e2e now covers sign-out (and deletion); 145 checks pass locally; `shots.mjs --all` screenshots 19 routes × 2 viewports (38) with no horizontal overflow. **CI:** `.github/workflows/ci.yml` written. **Walkthroughs:** `frontend/scripts/record-walkthroughs.mjs` ported. | Run CI; keyboard/axe audit |
| 2026-12-05 | **Released.** API and web deployed (no schema change in M11–M16, so no migration). Production checks: `/api/health` db up; web sends the CSP, Permissions-Policy, HSTS and X-Frame-Options; `/api/cron/cleanup` returns 404 without the secret. Production e2e passes. Two production runs failed with `net::ERR_TIMED_OUT` / a stuck question step late in the run, always on mobile after desktop in the same browser. Probes on production at 390×844 (question click, reload after a full-page screenshot) worked every time, and mobile alone passed, so e2e.mjs now launches a fresh browser per viewport and retries a reload once on a network error; with that the full production run passes. Added `E2E_VIEWPORTS=mobile|desktop`. | |
| 2026-12-05 | **Not done, and why.** (1) **CI** has never run: the repo has no git remote, and it needs the `TEST_DATABASE_URL` and `SESSION_SECRET` repository secrets. (2) **Accessibility** is partial: focus on route change, native modal dialogs (inert background, Escape), labelled icon buttons and reduced motion are in place, but no keyboard-only pass or axe audit was run. (3) **Walkthrough recorder** is ported but not run end to end: Playwright video needs its ffmpeg (`npx playwright-core install ffmpeg`), which isn't installed here. Re-recording isn't required: the demo scripts are unchanged (catalogue and suite identical; conversation only adds starters and the example client), so the only visible difference would be "Sample business" → "Example business". | |
| 2026-12-08 | **Done.** The four carried-over items were closed in M17 B4–B7 (code committed 2026-12-07, verified and ticked 2026-12-08; see the M17 session log). | – |
