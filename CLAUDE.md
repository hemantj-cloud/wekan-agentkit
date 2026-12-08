# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## This repo and its two reference folders

`agentkit/` is the only project repo. All new code, assets and docs go here. When you add a script, add it to **Commands** below. The migration plan and progress tracker live in `docs/screens_and_routes/` (start at its README).

Two sibling folders are **read-only references**. Copy what you need into `agentkit/` and adapt it. Never edit them, import from them, or symlink to them, and don't add build or runtime dependencies on them.

| Folder | What it is | What to take from it |
|---|---|---|
| `../wekan-ai-studios-v34` | Prototype **v34** ("WeKan AI Studios"), read-only clone of `github.com/abhishekd-afk/wekan-ai-studios` at `4a03724`. The target product from M32 on (D18). | Domain modules, screens, tests and brand for the v34 rebuild. |
| `../Ui-inspiration` | The UI developer's React 18 + Vite prototype ("WeKan AI Kit"). Everything in it is local and simulated. | UI, screens, user flows, product rules, design tokens and all media/brand assets. |
| `../persona-ai` | An older product (creator AI personas): a Next.js frontend, a Fastify + Neon backend and a NitroStack MCP service. | Backend modules and integrations that make the prototype's simulated parts real. |

Each reference has its own CLAUDE.md (`../Ui-inspiration/CLAUDE.md`, `../persona-ai/CLAUDE.md`) with a code map. Read the relevant one before porting from it.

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
npm run db:migrate -- --prod     # apply migrations to the live agentkit DB (do this before deploying a schema change)
cd backend && npx tsx --env-file=.env scripts/migrate.ts --test   # apply migrations to agentkit_test
cd frontend && node tests/e2e.mjs                                  # Playwright + Chrome e2e: onboarding, workspace (E2E_SIGNIN=1, local only), share (BASE=… to target prod)
cd frontend && SID=… node tests/shots.mjs /home /clients            # screenshots of signed-in routes at both viewports (SID printed by E2E_SIGNIN=1 E2E_KEEP=1)
cd frontend && SID=… node tests/shots.mjs --all                    # every route at both viewports + axe-core WCAG 2.2 AA scan (report in OUT/axe.json); exits 1 on overflow or any violation
cd frontend && SID=… node tests/keyboard.mjs                       # keyboard-only pass: onboarding → deploy/verify → billing, focus indicator on every stop
cd frontend && npx vitest run src/app/__tests__                    # component tests (jsdom + Testing Library, mocked API): onboarding guard, load/sync errors, shell
cd frontend && SID=… npx tsx scripts/record-walkthroughs.mjs       # re-record template walkthroughs (needs `npx playwright-core install ffmpeg`; ONLY=id,id; OUT=dir for a dry run)
```

Single test: `cd backend && npx vitest run test/onboarding.test.ts -t "stage guard"`.

Port 5173 is left free for the prototype's own dev server.

Databases (all on persona's Neon endpoint, never persona's own `neondb`): `agentkit` = production (Vercel only; local `.env` reaches it only via `PROD_DATABASE_URL_UNPOOLED` for migrations), `agentkit_dev` = local `npm run dev`, `agentkit_test` = backend tests (truncated by the tests). The server refuses any other database.

### Deploy (Vercel, team hemant-defe)

- API: `cd backend && npm run build && cd .deploy && vercel deploy --prod` → https://wekan-agentkit-api.vercel.app
- Web: `cd frontend && VITE_PUBLIC_APP_URL=https://wekan-agentkit.vercel.app npx vite build && npx tsx scripts/prepare-deploy.mjs && cd .deploy && vercel deploy --prod` → https://wekan-agentkit.vercel.app (rewrites `/api/*` to the API so cookies are first-party)
- Migrations are run from the CLI (`npm run db:migrate -- --prod`), never on cold start.
- Vercel Cron calls `GET /api/cron/cleanup` daily (configured by `backend/scripts/build.mjs`); it needs `CRON_SECRET` in the API project's env and returns 404 without it.
- CI: `.github/workflows/ci.yml` (typecheck, build, unit, backend tests against `agentkit_test`, signed-out e2e). Needs repository secrets `TEST_DATABASE_URL` and `SESSION_SECRET`.

### Layout

- `packages/domain`: product rules ported from the prototype (no sample data) plus zod API schemas. No I/O.
- `backend/src`: `server.ts` (`buildServer`, all routes), `auth/` (sessions, Google OAuth), `services/` (onboarding, site reader, workspace mapping, rate limit), `db/` (Drizzle schema + migrations). Secrets come only from `.env`/Vercel env; the server refuses to run against any database other than `agentkit`/`agentkit_test`.
- `frontend/src`: `app/` (router, shell, OnboardingRoute, share page), `api/`, `auth/`, `screens/` (ported prototype components), `styles/`.

## Product (as defined by Ui-inspiration)

> **Scope change (2026-12-08, D18–D20):** the PM's roadmap moves the target to prototype **v34**: projects (one solution each), Discovery → Proposal → Implementation → Operations, versioned proposals with recorded approval and revisions, and an LLM layer that only proposes (D19). Plan: `docs/v34/00-scope-change.md`, milestones M32–M40. The text below describes v18, which the code still follows until M32 lands; M32 rewrites this section. The product is now named **WeKan AI Studios** (D1, 2026-12-08; renamed in code, `frontend/src/brand.ts` and `screens/Brand.tsx`). The UI must not name NitroStack or NitroCloud (Earnings still does until M37, TD-D5), and the agency gets one Studios bill (D23); the PM wants the Agency Templates PDF's 10 templates (D22).

AgentKit helps an agency founder find which AI solutions to sell each client, demo them, work out the economics, then build, test, deploy and maintain them. Solutions run as MCP servers hosted on NitroStack. The product answers five founder questions:

| Question | Surface |
|---|---|
| What can I sell? | Onboarding opportunities, Clients, client detail |
| How can I sell it? | Opportunity page: problem, diagram, interactive demo with execution canvas, walkthrough, Q&A, share link |
| How much can I make? | Economics calculator, Home, Billing |
| How can I build it? | Build, Test |
| How can I ship it? | Deploy, Maintain |

- **Onboarding flow:** client (name + website) → reading the homepage → 1–3 adaptive questions → anything else → opportunities → preview → economics → save. Sign-in comes at the save step, after the founder has seen value.
- **Workspace:** Home · Clients · Templates · Active solutions · Billing.
- **Solution lifecycle:** Economics → Build → Test → Preview → Deploy → Verify → Maintain.
- **Out of scope:** proposals, pitch decks, agreements and negotiation are deliberately not in the app. The client says yes outside it, and the founder clicks "Client said yes: start building".

### Which Ui-inspiration docs are current

- **Current:** `README.md`, `CLAUDE.md`, `DESIGN.md`, `docs/PRODUCT_TRANSFORMATION.md` (v9: architecture, routes, business rules, research basis).
- **Older iterations, ideas only:** `DESIGN_RULES.md` (NitroStack-blue palette), `docs/JOURNEY.md` and `docs/DECISIONS.md` (proposal/agreement stages, CRM-style navigation), `QA_ACCEPTANCE.md` and `docs/WEKAN_AWL_DEMO.md` (AWL demo scenario). Where they conflict with the current docs, the current docs win. The non-conflicting rules still apply, for example DESIGN_RULES' anti-slop list, the visual-to-information mapping, and "client-facing views never show agency cost or margin".
- **Visual reference:** screenshots in `review/v8`, `review/v9` and `review/awl` show the intended rendered result.

### Domain logic to port (`../Ui-inspiration/src/product/`)

These modules hold the product rules. The screens only read them and never duplicate their logic. Keep that split in agentkit.

- `catalogue.ts`: the seven template definitions. This is the single source of truth for capabilities, integrations, value model and build/maintenance steps.
- `pricing.ts`: economics, published vs illustrative rates.
- `discovery.ts`: evidence-based ranking. A score of 3 or more is a match and 5 or more is strong; with no evidence there is no recommendation.
- `intake.ts`: the adaptive questions.
- `conversation.ts`: demo scripts and traces.
- `advisor.ts`: the scripted helper.
- `model.ts`: records, the test runner, fingerprinting, the deployment state machine and health.
- `billing.ts`: ledgers.
- `samples.ts`: Fill demo data.
- `suite.ts`: scenario tests.
- `server/site-reader.mjs`: homepage reader with SSRF guards.

`docs/PRODUCT_TRANSFORMATION.md` "Key rules" has the exact rules for discovery, economics, test fingerprints, deployment resume and billing.

### Product invariants

- Keep real, estimated, fictional and simulated data separate and labelled. Honesty labels (simulated, fictional, estimate, recorded simulation) are content: don't remove them to tidy a screen. When a simulated piece becomes real, remove its label only then.
- Test results are bound to a configuration fingerprint. Price edits don't invalidate them; capability, connection or model changes do. Every critical test must pass before Deploy unlocks.
- Billing counts only verified live releases.
- Client-facing views (share/demo pages) never show agency cost, profit, margin, rates or hours.
- Time shown to users is measured, never invented. No invented facts, logos, testimonials or adoption numbers.

## Design system

From M32b on, `../wekan-ai-studios-v34/DESIGN.md` (v34) is binding and replaces Ui-inspiration's; until M32b lands, `../Ui-inspiration/DESIGN.md` is binding for every frontend change. Tokens are in the `v16`/`v17`/`v18` blocks at the end of `src/product/wekan.css`. Port them as the token layer and extend them rather than adding one-off values. Key rules:

- **Primary action:** the red-orange `--cta` (#CF3F14) is reserved for the primary action, one per screen. It is full-width in forms and bottom-right in the floating `<Dock>` for sequential steps.
- **Brand gradient:** `--grad` is for small marks only, never on buttons or large surfaces.
- **Layout:** no cards inside cards. Chats have a fixed height, and async content reserves its final space.
- **Motion:** 150–250ms using transform/opacity, disabled under `prefers-reduced-motion`.
- **Diagrams:** the solution diagram and the execution trace share one canvas look (the `v18` block).
- **Verification:** check every changed screen at 1440×900 and 390×844 with no horizontal overflow.

The anti-slop skill in `../persona-ai/.agents/skills/anti-ui-slop` covers the same ground if you want a review gate.

## Assets to copy from `../Ui-inspiration/public/`

| Path | Contents |
|---|---|
| `fonts/geist-latin.woff2` (+ `geist-OFL.txt`) | Geist, the only typeface. Keep the OFL licence file next to it. |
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
