# M17: Close Phase 2 and get ready for Phase 3

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-08 (owner and PM items moved, see below)
**Depends on:** M16 (code complete) · **Unlocks:** Phase 3 (03-feature-inventory.md §5)

Phase 2 is live. This milestone finishes what M16 left open and removes what would block Phase 3. Items are ordered so nothing waits on something later. **(you)** marks a step that needs a decision, access or a credential from the project owner; everything else can run without input.

## A. Blocking Phase 3

Phase 3 replaces simulations with real deploys, connectors and a live model. These are needed first.

### A1. CI on a real repository **(you: repo + secrets)**
- [x] Create a private GitHub repo, add it as `origin`, push. (`hemantj-cloud/wekan-agentkit`, branch `master`; history scanned for credentials first.)
- [x] Set repository secrets: `TEST_DATABASE_URL` and a CI-only `SESSION_SECRET` (generated, never printed). CI uses its own `agentkit_ci` database so it never truncates a developer's `agentkit_test` mid-run.
- [x] Run `.github/workflows/ci.yml`; fix until green. (Green on run 47513553919: check, backend, e2e.)
- [ ] Branch protection requiring CI. **Moved to the owner (TD-Q5), 2026-12-08.** **Blocked (you):** GitHub refuses it on a private repo without GitHub Pro (HTTP 403). Options: upgrade to Pro, move the repo to an org plan that includes it, or accept CI as advisory. Not making the repo public.
- Why it blocks: Phase 3 changes deploy, auth tokens and billing paths; every change needs the full suite to run automatically.

### A2. Phase 3 credentials and access **(you: decisions per row)**
| Need | For | Option already on this machine | Decision needed |
|---|---|---|---|
| NitroCloud API URL + key | R1 real deploy, R10 metrics | persona-ai `NITROCLOUD_API_URL`/`NITROCLOUD_API_KEY` | Reuse persona's, or a separate agentkit account/key? Which environment (dev or prod)? |
| LLM provider key | R9 live test chat, R2 server runtime | persona-ai `OPENROUTER_API_KEY` | Reuse OpenRouter, or Anthropic API directly? Monthly spend cap? |
| Token encryption key | R5/R6 per-client OAuth tokens | persona-ai `INTEGRATION_ENCRYPTION_KEY` pattern | None: generate a new agentkit key (never reuse persona's) |
| Google Calendar/Drive scopes | R5/R6 | Same Google OAuth client as sign-in | OK to add scopes to the consent screen? Drive is a restricted scope: production use needs Google verification (weeks); until then only listed test users can connect |
| Email sender | R7 | persona-ai MailerSend key + sender | Reuse, and from which domain/address? |

**A2 applied (2026-12-07).** Copied from `persona-ai/backend/.env` into `agentkit/backend/.env` (gitignored, mode 600) and, except the encryption key, into the `wekan-agentkit-api` Vercel production env (piped through stdin, nothing printed): `NITROCLOUD_API_KEY`, `OPENROUTER_API_KEY`, `EMAIL_PROVIDER`, `MAILERSEND_API_KEY`, `MAILERSEND_FROM_EMAIL`, `MAILERSEND_FROM_NAME`. New for agentkit, local only: `INTEGRATION_ENCRYPTION_KEY` and `CRON_SECRET` (random 32 bytes each; production already has its own `CRON_SECRET`, and production gets its own encryption key in M20). Names added to `env.ts` (all optional; an empty value counts as unset) and `.env.example`.
- [ ] **NitroCloud prod API URL (you).** **Moved to the owner; needed by M19.** persona-ai's `NITROCLOUD_API_URL` is `http://localhost:4000` (a local NitroCloud), and no prod URL appears anywhere in persona-ai. Left empty locally and not set on Vercel, rather than guessing a host. Needed by M19, not M18. Also confirm that persona's `NITROCLOUD_API_KEY` belongs to the **prod** NitroCloud: it was used against a local control plane.

### A3. Phase 3 design note (no input needed)
- [x] Read persona `services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`, `mcp-template/`; write `docs/phase3/00-design.md`: how one agentkit solution (template + config + connections) becomes one MCP server bundle; how deploy steps map to today's 4-step state machine; how usage/health come back.
- [x] Data model decision: releases/usage/incidents currently live in `work.data` JSONB. Real metrics (R10) arrive per period from outside; plan `releases`, `usage_records`, `incidents` tables with a migration that moves existing JSONB entries.
- [x] Split §5 (R1–R11) into milestone files M18+ with the same template as M09–M16. (M18–M26, listed in the README's Phase 3 table.)

### A4. Product rules for real money and real data **(you / PM)**
- [x] Confirm the Phase 3 order (proposed: R2 → R1 → R5/R6 → R10 → R9 → R3/R4 → R7 → R8 → R11). **Moved: waiting on the PM; Phase 3 starts after the v34 rebuild and Phase 2b (D20). **Decided by the owner on 2026-12-08: keep this order ([v34 plan §7](../v34/00-scope-change.md) A4-1).**
- [x] Who pays NitroCloud hosting and model usage for a deployed client solution. **The agency pays**, with spending limits and threshold alerts (PM, 2026-12-07, D17). How it shows in Billing is designed in M21/M22.
- [x] What a founder may connect before the client signs (sandbox only, or live accounts with consent). **Moved: waiting on the PM; needed by M20. **Decided by the owner on 2026-12-08: sandbox only until the proposal is approved (v34 plan §7 A4-3).**
- Paste-ready questions are in this milestone's session log.

### C. PM answers of 2026-12-07 ([qna](../qna/open-business-questions.md), D13–D17)
- [x] C1. **Branches are separate clients (D15).** Today `findClient` treats the same website as the same client, and `upsertClient` silently **overwrites** the existing client's name (`packages/domain/src/model.ts:115-126`). The DB enforces one client per host (`clients_workspace_host_idx`). Change: the same client = same host **and** same name (case-insensitive). The same host with a different name creates a new client, and the add/import screens show a non-blocking hint ("You already have 7-Eleven US on 7eleven.com"). Migration drops the unique index and adds a plain one on `(workspace_id, host)`. Update `clients.ts` routes (add, import dedupe, edit) and tests. No parent/child model. **Done 2026-12-07:** migration `0002_numerous_whizzer.sql` applied to `agentkit_dev` and `agentkit_test` (**not prod yet**: run `npm run db:migrate -- --prod` before the next API deploy).
- [x] C2. Shared homepage cache and deterministic opportunities (D14): no change needed (B1 cache is keyed by host across workspaces; `discovery.ts` is deterministic).
- [ ] C3. Share kit and client branding (D16): moved to [M31](M31-share-kit-and-branding.md).
- [x] C4. Spending limits and alerts (D17): tasks added to [M21](M21-usage-and-health.md) and [M22](M22-live-model-chat.md); `docs/phase3/00-design.md` updated.

## B. Finish M16 (not blocking; can run in parallel with A)

- [x] B1. Cache homepage reads in `site_reads_cache` for 10 minutes, keyed by normalised URL; test hit/miss/expiry. (M04)
- [x] B2. Site-reader network tests with a local HTTP server and a DNS stub: redirect to a private IP, 6 s timeout, size cap. (M04)
- [x] B3. Share-page OG/Twitter meta. Crawlers don't run JS, so `/share/:templateId` serves a copy of the built `index.html` with the template's tags (deviation: generated per template by `prepare-deploy.mjs` at deploy time plus one rewrite each, instead of an API route; templates are a fixed list). Template name only; never client economics. (M08)
- [x] B4. Component tests (vitest + Testing Library, jsdom): onboarding step guard and load/sync error states with a mocked API. (M05) `311f3ec`: 4 step-guard and 4 load/sync tests in `src/app/__tests__/OnboardingRoute.test.tsx`.
- [x] B5. e2e: a client with no readable site gets the honest empty state (no recommendation). (M06) `23fbeee`/`77b8244`; full local e2e 156/156 on 2026-12-08.
- [x] B6. Shell audit against M00: offline banner, status banner auto-hide, skip link, error boundary; fix gaps. (M00) `a39816e`, tests in `src/app/__tests__/shell.test.tsx`.
- [x] B7. Accessibility: axe-core run on every route (via `shots.mjs --all`), a keyboard-only pass through onboarding → deploy → billing; fix findings; target WCAG 2.2 AA. `ccabd5e`, then 2026-12-08: axe clean on 38 route×viewport shots, no overflow; keyboard pass 18/18 after fixes (see session log).
- [x] B8. Walkthrough recorder: run once as a dry run (`OUT=…`) to prove it works **(you: OK to download Playwright's ffmpeg, ~a few MB, into ~/Library/Caches/ms-playwright)**. Re-recording stays optional (demos unchanged). Dry run 2026-12-08: all 9 clips recorded to a scratch folder, walkthroughs play to “Walkthrough complete”, manifest untouched.
- [x] B9. Move `client_files` to Phase 3 R3 (needs blob storage); record in M02 and M16. (Recorded in M02, M16 and M23 on 2026-12-07.)

## Done when
- [x] CI is green on `master` (last pushed commit `71fcf81`); M16 marked Done. Branch protection moved to the owner (A1, TD-Q5).
- [x] A2 decisions recorded; required secrets present in agentkit's `.env` and Vercel (never printed or committed). NitroCloud prod URL moved to the owner (needed by M19).
- [x] `docs/phase3/00-design.md` written and Phase 3 milestone files created.
- [x] B1–B9 done or explicitly moved, with reasons.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | Plan written. Paste-ready PM questions (A4): "1) Phase 3 order: real MCP server per template → real NitroCloud deploy → Google Calendar/Drive → real usage/health → live model in test chat → knowledge ingestion → email → other integrations → invoicing. OK, or should something move up? 2) When a client's solution runs for real, who pays hosting and model usage: the agency (we show it as their cost) or passed through to the client? 3) Before a client signs, may a founder connect the client's live accounts (with the client's consent), or sandbox only? 4) For Google Drive access we need Google's verification (several weeks). Start it now, or launch Calendar first (lighter review)?" | A1, A3, B1 |
| 2026-12-05 | **A2 decided by the owner:** NitroCloud: reuse persona-ai's API URL/key, **prod** environment. Model provider: persona-ai's OpenRouter key. Google Calendar/Drive: same OAuth client as sign-in. Email: reuse persona-ai's MailerSend settings. Token encryption: a new agentkit key (generated). GitHub: private repo under the signed-in account. ffmpeg: approved. A4 questions sent to the PM via Slack; answers pending. | A1 |
| 2026-12-05 | A1: repo created and pushed; secrets set. First CI runs failed on a YAML flow-mapping error, then a quoted secret, then tests colliding with a local run on the shared `agentkit_test`; fixed with a separate `agentkit_ci` database (added to the DB guards and `create-databases.ts`). B1: `services/siteCache.ts`, keyed by normalised host, successful reads only (a failure must be retryable), daily sweep removes entries over a day old; 3 tests. B2: `readSite` takes optional `dispatcher`/`timeoutMs` test seams; 8 tests with undici MockAgent and a DNS stub (private redirect, metadata IP, IP literal/port/credentials/file:, mixed public+private DNS, timeout, size cap verified to fail without the cap, redirect limit, connect-time guard). Backend 60 pass. | CI green + branch protection, then B3 |
| 2026-12-06 | A1: CI green (check, backend, e2e). Branch protection refused by GitHub on a private free-plan repo; left for the owner. B3: per-template share HTML with title, description, Open Graph and Twitter tags (template name and tagline only); `prepare-deploy.mjs` now runs with `npx tsx`. Deployed; production checked with a crawler user agent (`/share/leads` has the tags, an unknown template falls back to the default title, other pages unchanged). Production e2e: mobile-only run passes; one full run stalled on mobile's first page load (same intermittent network issue as before, not reproducible). | B4 |
| 2026-12-07 | PM answered Q1, Q2.1–2.5 and part of Q3.4 (D13–D17); `open-business-questions.md` moved into `agentkit/docs/qna/`. Added section C (C1 same-website clients, C4 spending limits), M31 share kit. Agency Templates PDF reviewed: Phase 3 deferred behind Phase 2b (M27–M30, D12); `docs/templates-expansion/00-plan.md` and `docs/tech-debt.md` written. Follow-up PM questions: alert thresholds, hard stop at 100%, share-kit pricing shape, templates plan §6. | C1 |
| 2026-12-07 | **C1 done (TD-D1 paid).** Domain: `findClient` matches host **and** name (case-insensitive), new `sameSiteClients`; failing test for the 7-Eleven US/Japan overwrite written first (also covers `saveDraft`). DB: unique `clients_workspace_host_idx` → plain index (`0002`), applied to dev + test only. Routes: add/edit 409 only for the same host + name; import preview returns `sameSite` names per row. UI: non-blocking “You already have X on host.” hint on `/clients/add`, the `/clients/new` client step and the import review. Typecheck + `npm test` green (domain 55, backend 63, frontend 17); hints checked at 1440×900 and 390×844, no overflow. Signed-in local e2e: client, import and intake checks pass, but the run doesn't finish: twice it timed out at Test → “Run tests” (`workspace.e2e.mjs:190`), once on a client-detail load; outside C1's code, not yet investigated. Seen, not fixed: `/clients/add` inputs look unstyled on desktop; “Discard” overlaps the saved-progress note on mobile `/clients/new`. | Prod migration before next deploy (owner's go-ahead); look at the e2e Test-step timeout; then B4 |
| 2026-12-08 | **B4–B8 verified and ticked; M17 and M16 Done.** B4–B7 code had been committed on 2026-12-07 without ticking. Local e2e failures turned out to be the network: the router's DNS refused the Neon host (Wi-Fi DNS set to 1.1.1.1/8.8.8.8 by the owner) plus stale data from kept e2e runs; with both fixed the full signed-in e2e passes 156/156, including the Test-step “Run tests” that timed out on 12-07. B7: `shots.mjs --all` axe-clean with no overflow (38 shots). Keyboard pass went from 9 failures to 0: the script used fixed pauses (now waits for loading to finish and for each step's primary action) and expected the skip link as the first Tab stop although pages focus their heading on load (now checks Shift+Tab reaches it); **real fixes:** `useRouteFocus` gave up when the previous page's hidden heading swallowed focus on lazy routes, so focus stayed on the sidebar link (now retries until focus sits on a connected heading and the page isn't busy); visible focus rings on the extra-step notes and link fields, the demo chat input and the economics number inputs (`--cta-ring`). B8: recorder dry run, 9 clips. Typecheck, frontend tests (17) green. | Owner: run the C1 prod migration + deploy, push the local commits (CI hasn't run on C1). Then M27. |
