# GEMINI.md

This file provides guidance to Antigravity when working in `agentkit/` (**WeKan AI Studios**).

## This repo and its three read-only reference folders

`agentkit/` is the only active project repo. All new code, assets and docs go here. When you add a script, add it to **Commands** below (and keep `CLAUDE.md` aligned if still used). The migration plan and progress tracker live in `docs/screens_and_routes/` (start at its `README.md`).

Three sibling folders are **read-only references**. Copy what you need into `agentkit/` and adapt it. Never edit them, import from them, or symlink to them, and don't add build or runtime dependencies on them.

| Folder | What it is | What to take from it |
|---|---|---|
| `../wekan-ai-studios-v34` | Prototype **v34** ("WeKan AI Studios"), read-only clone of `github.com/abhishekd-afk/wekan-ai-studios` at `4a03724`. The target product from M32 on (D18). | Domain modules, screens, tests and brand for the v34 rebuild. |
| `../Ui-inspiration` | The UI developer's React 18 + Vite prototype ("WeKan AI Kit"). Everything in it is local and simulated. | UI, screens, user flows, product rules, design tokens and all media/brand assets. |
| `../persona-ai` | An older product (creator AI personas): a Next.js frontend, a Fastify + Neon backend and a NitroStack MCP service. | Backend modules and integrations that make the prototype's simulated parts real. |

Each reference has its own `CLAUDE.md` (`../wekan-ai-studios-v34/CLAUDE.md`, `../Ui-inspiration/CLAUDE.md`, `../persona-ai/CLAUDE.md`) with a code map. Read the relevant one before porting from it.

## Antigravity Working Conventions

- **Resume workflow:** Check `docs/screens_and_routes/README.md`, open the first milestone whose status is not `Done`, continue from the first unchecked `- [ ]` task, tick `- [x]` once verified, and update that milestone's **Session log** and **Current pointer** before stopping.
- **Safety gates:** Never run `--prod` migrations, `--prod` backfills, or `vercel deploy --prod` without explicit user confirmation. Never touch persona's `neondb`. Never expose `.env` values or secrets in code, docs, logs, or commits.
- **Verification:** Run `npm run typecheck`, `npm run build`, and `npm test` from `agentkit/`. For frontend changes, verify every changed screen at `1440×900`, `1280×720`, and `390×844` with zero horizontal overflow, axe WCAG 2.2 AA clean, and a keyboard pass using the Playwright scripts (`shots.mjs`, `keyboard.mjs`, `e2e.mjs`) and/or Antigravity's `browser` subagent.

## Commands

Run from `agentkit/` unless noted. Node 20+ (developed on 24).

```bash
npm install                      # all workspaces: packages/domain, backend, frontend
npm run dev                      # API on :3100 (tsx watch) + web on :5180 (Vite, proxies /api → :3100)
npm run typecheck                # domain, backend, frontend
npm test                         # domain (vitest), backend (vitest against the agentkit_test Neon DB), frontend
npm run build                    # backend esbuild bundle (dist/ + .deploy/) and frontend vite build
npm run db:generate              # drizzle-kit: new SQL migration from backend/src/db/schema.ts
npm run db:migrate               # apply migrations to agentkit_dev (local)
cd backend && npx tsx --env-file=.env scripts/migrate.ts --prod   # apply migrations to the live agentkit DB (before deploying a schema change; `npm run db:migrate -- --prod` from the root drops the flag and migrates agentkit_dev)
cd backend && npx tsx --env-file=.env scripts/migrate.ts --test   # apply migrations to agentkit_test
npm run db:wipe-user -- <email> [--prod|--test] [--dry-run]        # wipe a user, owned workspace, cascaded data, and ai_calls (default: agentkit_dev)
cd frontend && node tests/e2e.mjs                                  # Playwright + Chrome e2e: onboarding, workspace (E2E_SIGNIN=1, local only), share (BASE=… to target prod)
cd frontend && SID=… node tests/shots.mjs /home /clients            # screenshots of signed-in routes at both viewports (SID printed by E2E_SIGNIN=1 E2E_KEEP=1)
cd frontend && SID=… node tests/shots.mjs --all                    # every route at both viewports + axe-core WCAG 2.2 AA scan (report in OUT/axe.json); exits 1 on overflow or any violation
cd frontend && SID=… node tests/keyboard.mjs                       # keyboard-only pass: onboarding → deploy/verify → billing, focus indicator on every stop
cd frontend && SITE=… NOTE='…' BASE=http://localhost:5190 node tests/ai-onboarding.mjs   # onboarding in AI_MODE=full with the real model: AI findings, AI order, capability suggestions, both viewports, axe (API with AI_MODE=full; API_PORT=3110 npx vite --port 5190 runs a second web server against it)
cd frontend && npx vitest run src/app/__tests__                    # component tests (jsdom + Testing Library, mocked API): onboarding guard, load/sync errors, shell, AI labels/suggestions
cd backend && npx tsx --env-file=.env scripts/dev-session.ts       # local only: signed-in session + empty workspace on agentkit_dev, prints SID=… (--cleanup removes it)
cd backend && npx tsx --env-file=.env scripts/backfill-projects.ts # store a project for every pre-v34 solution (--dry-run, --prod); prints what's left
cd backend && npx tsx --env-file=.env scripts/backfill-templates.ts # Phase 2b: map solutions and drafts on retired template ids to kit ids (--dry-run, --prod); proposals untouched
cd backend && AI_MODEL=… npx tsx --env-file=.env scripts/ai-eval.ts   # 30-site website-interpretation evaluation (eval/sites.txt → eval/results/); --limit=N --pace=MS (free models) --detail=FILE (kept findings)
cd frontend && SID=… npx tsx scripts/record-walkthroughs.mjs       # re-record template walkthroughs (needs `npx playwright-core install ffmpeg`; ONLY=quote-desk,legal-intake; OUT=dir for a dry run)
```

Single test: `cd backend && npx vitest run test/onboarding.test.ts -t "stage guard"`.

Port 5173 is left free for the prototype's own dev server.

### Databases, Deploy & CI

Databases (all on persona's Neon endpoint, never persona's own `neondb`): `agentkit` = production (Vercel only; local `.env` reaches it only via `PROD_DATABASE_URL_UNPOOLED` for migrations), `agentkit_dev` = local `npm run dev`, `agentkit_test` = local backend tests (truncated by the tests), `agentkit_ci` = CI backend tests via `TEST_DATABASE_URL`. `assertAgentkitDatabase` in `backend/src/db/client.ts` refuses any other database.

**Deploy (Vercel, team `hemant-defe`):**
- API: `cd backend && npm run build && cd .deploy && vercel deploy --prod` → `https://wekan-agentkit-api.vercel.app`
- Web: `cd frontend && VITE_PUBLIC_APP_URL=https://wekan-agentkit.vercel.app npx vite build && npx tsx scripts/prepare-deploy.mjs && cd .deploy && vercel deploy --prod` → `https://wekan-agentkit.vercel.app` (rewrites `/api/*` to the API so cookies are first-party)
- Migrations are run from the CLI (`cd backend && npx tsx --env-file=.env scripts/migrate.ts --prod`), never on cold start.
- Vercel Cron calls `GET /api/cron/cleanup` daily (configured by `backend/scripts/build.mjs`); it needs `CRON_SECRET` in the API project's env and returns 404 without it.
- CI: `.github/workflows/ci.yml` (typecheck, build, unit tests, backend tests against `agentkit_ci`, signed-out e2e). Needs repository secrets `TEST_DATABASE_URL` (pointing to `agentkit_ci`) and `SESSION_SECRET`.

### Layout

- `packages/domain`: product rules ported from the prototype (no sample data) plus zod API schemas. No I/O.
- `backend/src`: `server.ts` (`buildServer`, all routes), `config/env.ts`, `auth/` (sessions, Google OAuth), `routes/` (`ai`, `billing`, `clients`, `demoAi`, `draftAi`, `projectAi`, `projects`, `work`, `workspace`), `services/` (onboarding, site reader/cache, workspace mapping incl. projects/proposals/decisions/revisions via `projectSync`, rate limit), `ai/` (M34: `provider`, `tasks` with schemas, rule checks and fallbacks, `service`, `interpret`, caps and the `ai_calls` ledger; M42: `modes.ts`, the `AI_MODE` switch), `db/` (Drizzle schema, migrations, `assertAgentkitDatabase`). Secrets come only from `.env`/Vercel env.
- `frontend/src`: `app/` (router, shell, OnboardingRoute, IntakeRoute, SolutionRoute, SharePage, WorkspaceContext/Layout, `__tests__`), `api/`, `auth/`, `v34/` (v34 onboarding, Discover, Sell, Deliver, Solution, Live, RevisionPage, Experience, Demo, Playground, Ai, `aiLabel.ts`, `pace.ts`, etc.), `screens/` (`Brand.tsx`, `Craft.tsx`, `Video.tsx`, `ui.tsx`, `project/Project.tsx`, `workspace/*`), `styles/`.

## Product (v34, from M32)

The target is prototype **v34** (D18): read `../wekan-ai-studios-v34/PRODUCT.md`, `CLAUDE.md` and `tests/browser.mjs` (36 journeys). Its `QA_ACCEPTANCE.md` is stale. Our deliberate differences from v34 are in `docs/v34/00-scope-change.md` §3b. Plan: milestones M32–M40 and M41–M53 in `docs/screens_and_routes/`. The product is **WeKan AI Studios** (D1). Nothing a user sees names NitroStack or NitroCloud, and the agency gets one Studios bill (D23).

WeKan AI Studios helps an agency find which AI solution to sell each client, demo it, scope and price it, get a versioned proposal approved, then build, deploy and run it.

- **Project:** one client, one solution (`Project.componentIds` → work records). Four stages: **Discovery → Proposal → Implementation → Operations** (phases `discover`/`sell`/`deliver`/`live`; v34 step ids, see M33/M36).
- **Discovery:** client and website → reading the website (homepage plus up to four pages, M53) → the problem → opportunities (evidence-ranked; no evidence, no recommendation) → the experience (interactive demo, sandbox playground) → requirements and the confirmed scope (`scopeFingerprint`).
- **Proposal (in scope since v34):** economics → a versioned proposal; a shared version is frozen. The agency records the client's decision (approved, partial, changes, declined, postponed) with evidence; `approved`/`agreementStale` hold the agreement to the scope and totals it was given for. Requested changes go through a revision (describe → clarify → guided review) that produces the next version.
- **Implementation:** opens only after approval (`implementationLocked`). Build (`runBuild`), tests bound to the configuration fingerprint, a journey finish line (`scenarioOf`), deploy per environment with resume.
- **Operations:** health, incidents, usage, billing on verified live releases.
- **Workspace:** Home · Clients · Projects · Templates · Billing · Settings (rebuilt in M39).
- **LLM layer (M34, D19):** it only proposes; every rule and number comes from `packages/domain`.
- **AI modes (M42, D32):** `AI_MODE` in the API's env: `rules` (no model calls), `partial` (website findings only; the code default) or `full` (every AI feature; production switched to `full` on 2026-12-09). In `full`, display-only output (solution order, revision areas) is applied and labelled (`aiLabel.ts`); anything that changes the scope or the proposal is an "AI suggestion" the agency accepts one at a time (`frontend/src/v34/Ai.tsx`). Gating lives only in `aiService` (`ai/modes.ts`); screens read `GET /api/ai/mode`. AI text never reaches a client-facing page unless the agency accepted it.

**Where the code is (M50–M53):** `packages/domain` follows v34 since M32, and screens are v34 since M33–M39: onboarding, Discover, Sell, Deliver, Solution, Live and RevisionPage in `frontend/src/v34/`, workspace pages in `frontend/src/screens/workspace/`, project shell in `frontend/src/screens/project/Project.tsx`. Since Phase 2b (M44–M48) the catalogue is the ten Agency Kit templates (D26), and Templates, Share and client detail use v34's Demo/Experience too. M50–M53 added obvious sample placeholders/notices in demo desks and walkthroughs, AI labels on every model call and accepted AI wording (`aiLabel.ts`), live AI demo chat under `AI_MODE=full` (`routes/demoAi.ts`, `v34/pace.ts`), and multi-page website reading without a sample business. `v18.ts`, `screens/Demo.tsx`, `screens/Opportunity.tsx` and the v18 routes are deleted; use v34 names (`saveDraft`, `stageFor`, `nextStep`, `stageLabel`).

### Domain modules (`packages/domain/src`)

Screens only call these and never duplicate their logic. Port v34 rules found in screen files into the domain with tests.

- `catalogue.ts` (the ten Agency Kit templates, D26; `legacyTemplateIds` maps the seven retired ids, `templateById` follows it, `templateIds`/`TemplateIdSchema` accept only kit ids), `legacy.ts` (`mapLegacyWork`, `mapLegacyDraft`: retired ids → kit ids, used by the backfill and `putDraft`), `pricing.ts` (published vs illustrative rates), `discovery.ts` (evidence ranking: 3+ match, 5+ strong; the site read; findings), `intake.ts` (questions), `advisor.ts`, `walkthroughs.ts`.
- `model.ts`: workspace, clients (C1/D15: same client = same website host **and** same name), projects, drafts, work, tests, fingerprints, deploy state machine, health, `nameOf`.
- `scope.ts` (requirements, scope fingerprint), `proposal.ts` (versions, sharing, decisions, agreement), `revision.ts` (requested changes), `brief.ts` (the proposal document), `billing.ts`.
- Experience: `desks.ts` (the ten staff desks as data: greeting, starters, intents, tool calls, approval gates with their approver, guided tour, finish lines, sandbox checks; every sample name fictional and labelled), `conversation.ts` (the engine: `startDemo`, `act`, `guideFor`, `deskCopy`, traces, `requestOf`, `responseOf`), `sandbox.ts` (`sandboxChecks`, `failedStep`), `playground.ts` (chat-only: `configKey`, `fresh`, `tracesOf`, `heroOf`), `scenarios.ts` (finish lines from memory flags), `story.ts` (`archetypeOf`), `artifacts.ts` (`outcomeOf`, `artifactRan`), `clientBrand.ts` (colours from the homepage's `theme-color` only, contrast-gated; only inside the simulated app, D16), `suite.ts`.
- `api/schemas.ts`: zod request/response shapes, including the v34 records (`ProjectSchema`, `ProposalVersionSchema`, `RecordDecisionRequest`, `RevisionDraftSchema`, …).
- Not ported from v34: `session.ts`, v34's `legacy.ts` (ours is the Phase 2b id map), `samples.ts` (prototype storage and sample data). Sample prompts and fictional reads live only in `packages/domain/test/fixtures.ts`.

### Product invariants

- No sample data in production code (`docs/screens_and_routes/00-migration-rules.md` §2): no real companies as examples, no Fill demo data, no demo workspace. There is no sample business (removed in M53): onboarding starts from a client's website. `client.sample` only marks drafts made before that.
- Keep real, estimated, fictional and simulated data separate and labelled. Honesty labels (simulated, fictional, estimate, sample data, recorded simulation) are content: don't remove them to tidy a screen. When a simulated piece becomes real, remove its label only then.
- Test results are bound to a configuration fingerprint. Price edits don't invalidate them; capability, connection or model changes do. Every critical test must pass before Deploy unlocks.
- A shared proposal version never changes; any change to scope or totals after approval makes the agreement stale until a new version is approved.
- Billing counts only verified live releases.
- Client-facing views (share/demo/proposal pages) never show agency cost, profit, margin, rates or hours.
- Time shown to users is measured, never invented. No invented facts, logos, testimonials or adoption numbers.

### Older references

`../Ui-inspiration` (v18) is the base the current screens were ported from; its media are listed below (its `DESIGN.md` no longer binds since M32b). Its product docs (`docs/PRODUCT_TRANSFORMATION.md` etc.) describe v18 and lose to v34 where they differ.

## Design system

`docs/design/DESIGN-v34.md` (v34's `DESIGN.md` with our deliberate differences at the top) is binding for every frontend change since M32b. The stylesheets are v34's, in `frontend/src/styles/`, loaded by `main.tsx` in v34's order: `product.css`, `wekan.css`, `refinement.css`, `onboarding28.css`, `workspace28.css`, `revision.css`, `studio.css` (the canonical layer: ink, mark, wash, focus, type, spring and motion tokens, and the single definition of buttons, fields, stamps, tables, the proposal pack and the integration hub), `v34.css`, then agentkit's `base.css` (app states, top-bar mark, focus fixes). Extend the tokens; don't add one-off values or `!important`. Shared React primitives (`SuccessMark`, `Hl`, `useReadToEnd`, `useTyping`, `SceneArt`, `Glyph`) are in `frontend/src/screens/Craft.tsx`. Key rules:

- **Primary action:** the ember `--cta` (`#CF3F14`) is filled only on the primary action, one per screen: full-width in forms, bottom-right in the `<Dock>` for steps. Galleries use ghost buttons.
- **Warm marks:** selection, progress and focus are ember tints (`--mark-soft`, `--mark-ink`, selected tint and line), never black. Focus is a 2px ember outline on every interactive element.
- **Two rooms:** the client's colours (client blue, or `clientBrand.ts`) live only inside the simulated app frame, never in the shell.
- **Type:** the system UI stack, no web fonts; the `--fs-*` ramp; sentence case; one headline per screen.
- **Layout:** no cards inside cards. Chats and playgrounds have a fixed height, and async content reserves its final space.
- **Motion:** 150–250ms (`--t-fast`, `--t`, `--t-slow`) with transform/opacity; springs (`--spring`, `--spring-soft`) for selection and arrival; everything off under `prefers-reduced-motion`.
- **Verification:** check every changed screen at `1440×900`, `1280×720` and `390×844` with no horizontal overflow; axe clean; keyboard pass.

## Assets to copy from `../Ui-inspiration/public/`

| Path | Contents |
|---|---|
| `fonts/geist-latin.woff2` (+ `geist-OFL.txt`) | v18's typeface. Not loaded since M32b (v34 uses the system UI stack); the file stays in `frontend/public/fonts/` until it's deleted (TD-V8). |
| `brand/wekan.svg`, `brand/awl.png` | Wordmark and the AWL demo-client logo. |
| `brand/integrations/*.svg` | 15 integration logos (Claude, Gmail, Google Calendar/Drive/Sheets, HubSpot, Shopify, Slack, WhatsApp, Zendesk, Odoo, Calendly, MySQL, PostgreSQL, Google). Logos must never imply a live connection. |
| `walkthroughs/*.webm` + `*.jpg` | About 24 MB of template walkthrough videos with poster frames. `src/product/walkthroughs.ts` holds each clip's measured start and length. |

- **No audio files exist.** The walkthrough videos have no audio track.
- **Walkthrough videos are recordings of the simulated demo,** made by `scripts/record-walkthroughs.mjs` (Playwright + Chrome against the dev server). When agentkit's demo for a template changes, port that script and re-record rather than reusing stale clips. Keep the "Recorded simulation · sample data" label.

## Backend modules to migrate from `../persona-ai`

What the prototype simulates, persona-ai partly implements for real:

| Prototype need | persona-ai source |
|---|---|
| Real sign-in (prototype simulates Google) | `backend/src/auth/` (NitroCloud JWT guard, `mcp_live_` API-key guard), `frontend/src/middleware.ts`, Google/GitHub callback routing in `backend/src/server.ts` |
| Database | `backend/src/db/` (Drizzle on Neon via `@neondatabase/serverless`), `neon.ts` branch config |
| Knowledge / context ingestion and search | `backend/src/services/rag/` (connectors, chunker, embeddings, retrieval, per-tenant scoping) |
| Website reading at scale | `backend/src/adapters/crawler/` (Crawl4AI client + `ssrf.ts`). Unify it with the prototype's `site-reader.mjs` guards rather than keeping two. |
| Integrations | `backend/src/adapters/calendar/google-calendar.driver.ts`, `routes/integrations.routes.ts`, Drive/GitHub connectors |
| Email | `backend/src/services/email/` + `adapters/email/` (MailerSend, Zoho fallback, BullMQ) |
| Real deploy of a solution | `backend/src/services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts` |
| A template running as an MCP server | `mcp-template/` (`@nitrostack/core` with `CodeModeTransform`, flag-gated controllers that call the backend over HTTP and never touch the DB directly) |

Things to fix rather than copy:

- `persona-ai/backend/src/db/index.ts` and `db/migrate.ts` hardcode a Neon connection string with its password as a fallback, and `auth/jwt-auth.guard.ts` has a default `JWT_SECRET`. Require these from the environment instead.
- persona-ai's queues fall back to inline execution when Redis is missing. Keep that behaviour if you port them.
- Auth callbacks redirect to NitroCloud at a hardcoded `http://localhost:4000`. Make it configurable.
- Migrations there are hand-written SQL kept in sync with the Drizzle schema by hand. Prefer generated migrations here.
- persona-ai's domain is creators, personas and visitors. Port the infrastructure, not that data model. AgentKit's model is agency → clients → opportunities/solutions → releases (see `model.ts`).
