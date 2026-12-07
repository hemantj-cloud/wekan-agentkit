# WeKan AI Kit migration tracker: Ui-inspiration → agentkit (frontend + backend)

We port the prototype in `Ui-inspiration/` (React + Vite, hash routes, localStorage, sample data) into a production app in `agentkit/`:

- `agentkit/frontend`: the UI, ported one screen and one route at a time, with **no static, sample or demo data**.
- `agentkit/backend`: a real API on **Neon Postgres**, with server-side sessions and Google sign-in.
- `agentkit/packages/domain`: the product rules, shared by both.

Deployed on Vercel as **https://wekan-agentkit.vercel.app** (frontend) and **https://wekan-agentkit-api.vercel.app** (API). `agentkit.vercel.app` was already taken by another account.

## How to resume (read this first every session)

1. Find the **first milestone in the table below whose status is not `Done`**.
2. Open its file. Continue from the **first unchecked `- [ ]` task**.
3. Tick tasks (`- [x]`) as soon as each one is finished and verified.
4. Before stopping, add a line to that milestone's **Session log** (date, what was done, what's next), then update the status and the **Current pointer** below.
5. A milestone is `Done` only when every box in its **Done when** list is ticked.

The tracker lives in the `agentkit` repo (`agentkit/docs/screens_and_routes/`) since 2026-12-05, so it's versioned with the code.

Every milestone follows [00-migration-rules.md](00-migration-rules.md). Routes are mapped in [01-route-map.md](01-route-map.md) and the frontend↔backend API in [02-api-contract.md](02-api-contract.md). Every feature, its source (prototype, persona-ai or new) and its phase is in [03-feature-inventory.md](03-feature-inventory.md).
## Status legend

`Not started` · `In progress` · `Blocked (reason)` · `Done`

## Phase 1: current focus (frontend + backend + onboarding, live on Vercel)

| # | Milestone | Scope | Status |
|---|---|---|---|
| M00 | [Monorepo foundation](M00-foundation.md) | npm workspaces, frontend shell + design system, backend skeleton, `/api` proxy, health check | Done |
| M01 | [Shared domain package](M01-domain-package.md) | product rules without sample data, shared API types | Done |
| M02 | [Database and sessions](M02-database-and-sessions.md) | Neon (persona creds), Drizzle schema + migrations, session cookies | Done |
| M03 | [Authentication](M03-authentication.md) | Google sign-in (persona creds), `/api/auth/*`, frontend auth context | Done |
| M04 | [Onboarding API](M04-onboarding-api.md) | onboarding session API, site reader, save → workspace | Done |
| M05 | [Onboarding UI I: client, reading, questions, extra](M05-onboarding-ui-intake.md) | `/`, `/start/reading`, `/start/questions`, `/start/extra` | Done |
| M06 | [Onboarding UI II: opportunities, preview](M06-onboarding-ui-opportunities-preview.md) | `/start/opportunities`, `/start/preview` | Done |
| M07 | [Onboarding UI III: economics, save + sign-in](M07-onboarding-ui-economics-save.md) | `/start/economics`, `/start/save` | Done |
| M08 | [Share page and Vercel deploy](M08-share-and-vercel.md) | `/share/:templateId`, agentkit.vercel.app + agentkit-api.vercel.app | Done |

## Phase 2: workspace screens (after Phase 1 is live)

Full write-up of what Phase 2 delivered, what stays simulated and what's open: [../phase2.md](../phase2.md).

| # | Milestone | Routes | Status |
|---|---|---|---|
| M09 | [Workspace home](M09-workspace-home.md) | `/home` | Done |
| M10 | [Clients](M10-clients.md) | `/clients`, `/clients/new/*`, `/clients/add`, `/clients/:clientId` | Done |
| M11 | [Templates](M11-templates.md) | `/templates`, `/templates/:templateId` | Done |
| M12 | [Solution I: economics, build, test](M12-solution-economics-build-test.md) | `/solutions/:workId/economics\|build\|test` | Done |
| M13 | [Solution II: preview, deploy, verify, maintain](M13-solution-preview-deploy-verify-maintain.md) | `/solutions/:workId/preview\|deploy\|verify\|maintain` | Done |
| M14 | [Billing](M14-billing.md) | `/billing`, `/billing/:clientId` | Done |
| M15 | [Account](M15-account.md) | `/account` | Done |
| M16 | [Release hardening](M16-release-hardening.md) | all | In progress |
| M17 | [Close Phase 2, Phase 3 readiness](M17-closeout-and-phase3-readiness.md) | – | Not started |

## Phase 2b: more opportunities from the Agency Templates PDF (before Phase 3)

Plan: [../templates-expansion/00-plan.md](../templates-expansion/00-plan.md). Technical debt register: [../tech-debt.md](../tech-debt.md). Numbered after M26 but **runs before M18** (D12).

| # | Milestone | Scope | Status |
|---|---|---|---|
| M27 | [Template foundations](M27-template-foundations.md) | per-template completeness tests, discovery fixtures, no hardcoded "7", split demo scripts | Not started |
| M28 | [Collections and Self-Service](M28-collections-and-self-service.md) | new templates `collections`, `selfservice` | Not started |
| M29 | [Template extensions](M29-template-extensions.md) | `leads` services/reschedule, `requests` configurator, `briefing` dashboard | Not started |
| M30 | [Document Review and Sales](M30-documents-and-sales.md) | new templates `documents`, `sales`; update Phase 3 docs for 11 templates | Not started |
| M31 | [Client share kit and branding](M31-share-kit-and-branding.md) | client branding in demos; share pricing, video, demo link, Markdown doc (D16). Can run any time after M27 | Not started |

## Phase 3: make the simulations real (design: [../phase3/00-design.md](../phase3/00-design.md))

**Deferred until Phase 2b is done (D12).** Order proposed in M17 A4, waiting for PM confirmation: R2 → R1 → R5/R6 → R10 → R9 → R3/R4 → R7 → R8 → R11. Tasks marked **(PM)** wait on the PM's answers.

| # | Milestone | Feature (03-feature-inventory §5) | Status |
|---|---|---|---|
| M18 | [MCP server runtime per template](M18-mcp-runtime.md) | R2 | Not started |
| M19 | [Real deploy on NitroCloud, release tables](M19-real-deploy.md) | R1 + releases/usage/incidents tables | Not started |
| M20 | [Google Calendar and Drive](M20-google-calendar-drive.md) | R5/R6 | Not started |
| M21 | [Real usage and health](M21-usage-and-health.md) | R10 | Not started |
| M22 | [Live AI model in test chat](M22-live-model-chat.md) | R9 | Not started |
| M23 | [Knowledge, crawl, client files](M23-knowledge-and-crawl.md) | R3/R4 | Not started |
| M24 | [Email](M24-email.md) | R7 | Not started |
| M25 | [Other integrations](M25-other-integrations.md) | R8 | Not started |
| M26 | [Invoicing](M26-invoicing.md) | R11 | Not started |

**Current pointer:** M17 in progress (2026-12-07). Phase 2 is live; M16 waits only on items scheduled in M17. Done in M17: CI green on GitHub (own `agentkit_ci` DB), homepage-read cache, site-reader network tests, share-page link previews, A2 credentials, A3 Phase 3 design + M18–M26 files, B9, **C1** (branches are separate clients; TD-D1 paid; migration `0002` on dev + test, **prod migration pending the owner's go-ahead** before the next API deploy). PM answered the open business questions on 2026-12-07 (D13–D17, [qna](../qna/open-business-questions.md)). Open: **B4–B8 next** (work queue item 2); waiting on the owner (branch protection needs GitHub Pro, NitroCloud prod URL) and the PM (Phase 3 order, spending-alert and share-pricing follow-ups, templates plan §6). After M17: **M27** (Phase 2b), not M18 (D12). Technical debt: [../tech-debt.md](../tech-debt.md).

## Work queue (agreed 2026-12-07)

Do these in order. Each item's details are in its milestone file.

1. ~~**M17 C1**~~ (done 2026-12-07): branches are separate clients (fixes the silent client overwrite on the same website). Domain + DB migration + routes + tests.
2. **M17 B4–B8**: onboarding component tests, empty-state e2e, shell audit, accessibility pass, recorder dry run. Then mark M16 and M17 `Done` (branch protection and the NitroCloud URL stay with the owner; record them as moved).
3. **M27** template groundwork, then **M28**, **M31**, **M29**, **M30** (Phase 2b).
4. **Phase 3** (M18–M26) only after Phase 2b and the open PM/owner items listed in M17 and [../qna/open-business-questions.md](../qna/open-business-questions.md).

Waiting on others (don't block on them; use the documented defaults): PM follow-ups (spending-alert thresholds, pause at 100%, share-kit pricing shape, templates plan §6), owner (GitHub Pro for branch protection, NitroCloud prod URL).

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The product name is **WeKan AI Kit**, kept in one constant (`frontend/src/brand.ts`). The wordmark is copied from `Ui-inspiration/public/brand/wekan.svg`. | Your decision. |
| D2 | The frontend uses **React 18 + Vite + TS + React Router** with real paths. The backend uses **Fastify 4 + TS + Drizzle + `@neondatabase/serverless`**, the same stack as persona-ai, so its modules port over directly. The repo is an npm workspace (`frontend`, `backend`, `packages/domain`). | The prototype's components move over almost unchanged, and the backend matches persona-ai. |
| D3 | **No localStorage data layer.** Every read and write goes through the backend API from the start. The frontend keeps only UI state locally. | Production app; your decision to have a real backend now. |
| D4 | **Onboarding is a server-side session.** The first visit gets an anonymous session cookie, and the onboarding draft is stored in Neon under that session. At the save step the user signs in with Google; the session is then upgraded (its id rotated) and the draft becomes the user's workspace. | The product rule is "sign-in at the save step, after value". The draft survives refreshes, tabs and the Google round-trip. |
| D5 | **Sign-in is Google OAuth handled by our backend**, using `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` from `persona-ai/backend/.env`. Sessions are our own (an httpOnly cookie plus a `sessions` row). There is no NitroCloud dependency. We generate a **new** `SESSION_SECRET`; persona's `JWT_SECRET` is not reused. | You asked for persona's credentials. Persona's own login is delegated to NitroCloud on localhost, which agentkit can't depend on. |
| D6 | **Database:** the Neon endpoint and credentials come from `persona-ai/backend/.env`. That URL points at persona's **`production` branch**, so agentkit gets its **own databases on that endpoint, `agentkit` and `agentkit_test`**, and persona's tables are never read or written. If the role can't `CREATE DATABASE`, the fallback is a dedicated `agentkit` Postgres schema. Migrations are generated by drizzle-kit. | Real Neon as you asked, without any risk to persona's production data. |
| D11 | (2026-12-05) Three databases on the same Neon endpoint: **`agentkit`** = production (live site only), **`agentkit_dev`** = local development, **`agentkit_test`** = automated tests. Local `.env` keeps the production URL only as `PROD_DATABASE_URL_UNPOOLED`, for `npm run db:migrate -- --prod`. | Phase 2 adds deletes; local work must not touch the real account data. |
| D7 | **One origin for the browser.** Locally, Vite proxies `/api` to the backend. On Vercel, `agentkit.vercel.app` rewrites `/api/*` to `agentkit-api.vercel.app`. | `vercel.app` is on the public-suffix list, so cookies set directly by the API domain would be third-party and blocked. The rewrite keeps them first-party. |
| D8 | **Share links** have the form `https://agentkit.vercel.app/share/:templateId?n=&h=&k=&c=&a=`. Their base URL comes from `PUBLIC_APP_URL`. They are stateless, as in the prototype, and are public pages with no economics. | You chose Vercel. Stateless links need no backend write. |
| D9 | **Product simulations stay, with their honesty labels**: the interactive sales demo, the execution canvas, sandbox connections, and the simulated deploy (Phase 2). **Sample data and developer simulators go.** | Product invariant. |
| D12 | (2026-12-07) **Real deploy (Phase 3) waits.** First add the Agency Templates PDF use cases as templates for discovery, demo and economics (Phase 2b, M27–M30). Deploy stays simulated and labelled. PM confirmation pending (plan §6). | The owner's call: widen what the founder can sell before making deploys real. The template list must also be settled before M18 builds one runtime controller per template. |
| D13 | (2026-12-07, PM) **Anonymous onboarding stays as is.** No "Email me this", no reminders. Revisit later. | PM answer to [Q1](../qna/open-business-questions.md). |
| D14 | (2026-12-07, PM) **Agencies are fully isolated.** The homepage-reading cache is shared across agencies (public data). The same inputs may give the same opportunities, with no artificial randomness. | PM answer to Q2.1–2.3. Matches today's code. |
| D15 | (2026-12-07, PM) **Each branch is a separate client** (7-Eleven US ≠ 7-Eleven Japan). No parent/child or company model. | PM answer to Q2.4. Built in M17 C1 (2026-12-07): same client = same host + same name; same host, other name → new client with a hint. |
| D16 | (2026-12-07, PM) **Client-facing demos carry the client's branding, never the agency's.** The agency name may appear in the URL only, with no agency logo or watermark. Shareable resources: pricing, demo video, demo link, Markdown documentation. Identical context may give identical demos. | PM answer to Q2.5. Built in M31. |
| D17 | (2026-12-07, PM) **The agency pays hosting and AI usage** for its clients' solutions. Spending limits and threshold alerts are required. Price model and currency still open (Q3.4). | PM answer. Settles the phase 3 design's open "who pays" question (one platform model key, costs attributed per workspace). |
| D10 | Secrets live only in `agentkit/backend/.env` (gitignored) and in Vercel env vars. Never in code, docs or commits. `.env.example` lists the names only. | `agentkit/` is a git repo. |

## Things only you can do (each blocks the milestone shown)

- [x] **Google Cloud Console** (added 2026-12-04) (the OAuth client from persona's `GOOGLE_CLIENT_ID`): add these authorised redirect URIs: `http://localhost:5180/api/auth/google/callback` and `https://wekan-agentkit.vercel.app/api/auth/google/callback`. *(Blocks the M03 manual test and M08.)* If the client is restricted to test users, add your Google account.
- [x] Vercel deploy done (projects `wekan-agentkit`, `wekan-agentkit-api` in team hemant-defe).

## Backend capabilities and where they come from

| Milestone | Capability | persona-ai reference |
|---|---|---|
| M02 | Neon + Drizzle client | `backend/src/db/index.ts` (remove the hardcoded fallback connection string) |
| M03 | Google OAuth | `backend/src/server.ts:78-94`, `routes/auth.routes.ts`. Rewritten without NitroCloud. |
| M04 | Homepage reader | `Ui-inspiration/server/site-reader.mjs` merged with `persona-ai/backend/src/adapters/crawler/ssrf.ts` |
| Phase 2 | File extraction, integrations, deploy, email | `services/rag/`, `adapters/calendar/`, `services/deploy.service.ts`, `services/email/` |
