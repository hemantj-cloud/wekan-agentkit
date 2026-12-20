# WeKan AI Studios (formerly WeKan AI Kit) migration tracker: Ui-inspiration → agentkit (frontend + backend)

We port the prototype in `Ui-inspiration/` (React + Vite, hash routes, localStorage, sample data) into a production app in `agentkit/`:

- `agentkit/frontend`: the UI, ported one screen and one route at a time, with **no static, sample or demo data**.
- `agentkit/backend`: a real API on **Neon Postgres**, with server-side sessions and Google or email sign-in.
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

What Phase 2 delivered, what stays simulated and what's open: [M17](M17-closeout-and-phase3-readiness.md) (Phase 2 close-out) and the simulated-on-purpose list in [../tech-debt.md](../tech-debt.md) §S.

| # | Milestone | Routes | Status |
|---|---|---|---|
| M09 | [Workspace home](M09-workspace-home.md) | `/home` | Done |
| M10 | [Clients](M10-clients.md) | `/clients`, `/clients/new/*`, `/clients/add`, `/clients/:clientId` | Done |
| M11 | [Templates](M11-templates.md) | `/templates`, `/templates/:templateId` | Done |
| M12 | [Solution I: economics, build, test](M12-solution-economics-build-test.md) | `/solutions/:workId/economics\|build\|test` | Done |
| M13 | [Solution II: preview, deploy, verify, maintain](M13-solution-preview-deploy-verify-maintain.md) | `/solutions/:workId/preview\|deploy\|verify\|maintain` | Done |
| M14 | [Billing](M14-billing.md) | `/billing`, `/billing/:clientId` | Done |
| M15 | [Account](M15-account.md) | `/account` | Done |
| M16 | [Release hardening](M16-release-hardening.md) | all | Done |
| M17 | [Close Phase 2, Phase 3 readiness](M17-closeout-and-phase3-readiness.md) | – | Done |

## v34 rebuild: the product layer on prototype v34 (next; D18, D20)

Plan and comparison: [../v34/00-scope-change.md](../v34/00-scope-change.md). Source: the PM's roadmap of 2026-12-08 ([PDF](../v34/roadmap-2026-12-08.pdf)). The platform (M00–M04, M08, M16, M17) stays; the product layer is rebuilt around **projects** and four stages: Discovery → Proposal → Implementation → Operations.

| # | Milestone | Scope (roadmap workstream) | Status |
|---|---|---|---|
| M32 | [Domain re-sync to v34](M32-domain-resync-v34.md) | W1: port v34 domain modules and tests | Done (merged in PR #1, live 2026-12-08) |
| M32b | [Design system v34](M32b-design-system-v34.md) | v34 `DESIGN.md`, tokens and shared primitives (`studio.css`, `v34.css`); added 2026-12-08 from the v34 UI check | Done (merged in PR #1, live 2026-12-08) |
| M33 | [Projects: schema, API, routes](M33-projects-schema-and-api.md) | W2: `work` → `projects`, proposals, decisions, revisions, rates | Done (merged in PR #1; production migrations 0002–0005 applied 2026-12-08) |
| M34 | [LLM service](M34-llm-service.md) | W3: `ai/` service, spend caps, evaluation (absorbs M22's model plumbing) | Done (merged in PR #1; evaluation passed on Claude Haiku 5.5; only website findings are wired, see M34) |
| M35 | [Onboarding rebuild](M35-onboarding-v34.md) | W4: findings, picker, experience, Path A/B | Done (merged in PR #1, live 2026-12-08) |
| M36 | [Discovery and scope](M36-discovery-and-scope.md) | W5 part 1 | Done (merged in PR #1, live 2026-12-08) |
| M37 | [Economics, proposal, approval, revisions](M37-economics-proposal-revisions.md) | W5 part 2 (supersedes most of M31) | Done (merged in PR #1, live 2026-12-08; CEO session dropped, D31) |
| M38 | [Implementation](M38-implementation-v34.md) | W6: setup, build, review, production gate | Done (merged in PR #1, live 2026-12-08; real MCP verification waits for M19) |
| M39 | [Operations and Update solution](M39-operations-v34.md) | W7: eight Live views, navigation, Settings, Help | Done (merged in PR #1, live 2026-12-08) |
| M40 | [v34 verification and release](M40-v34-verification-and-release.md) | W12: roadmap §8 scenarios, release | In progress: released 2026-12-08; 3 v34 journeys partly covered (31–33) |
| M41 | [Close the review-pack gaps](M41-review-gaps.md) | Gaps from [../PM-REVIEW.md](../PM-REVIEW.md) §6–§8: fix now, after the PM's answers, or inside the D26 catalogue | Phase A done (PR #3); Phase C done inside Phase 2b (M45, M48, PR #7); the rest waits for the PM's answers |
| M42 | [AI modes and the six unwired AI features](M42-ai-modes.md) | D32: `AI_MODE` rules/partial/full; ranking, requirements, capabilities, scope wording, proposal intro, revision analysis on their screens | Done (PR #5, deployed 2026-12-09; production `partial`) |
| M43 | [AI summaries on Home, Operations and Billing](M43-ai-summaries.md) | D32: new summary tasks with rule checks, fallbacks and an evaluation | Not started |

## Phase 2b: the Templates Agency Kit catalogue (D26; replaces the seven templates)

**2026-12-09:** the catalogue becomes the 10 templates of [Templates_Agency_Kit.pdf](../templates/Templates_Agency_Kit.pdf): 1 Database Connector, 2 API Connector, 3 Approved Actions pack, 4 SaaS App Starter, 5 Read-only SaaS App, 6 Insurance Servicing Desk, 7 Insurance Carrier Connector pack, 8 Operations Desk, 9 Quote and Proposal Desk, 10 Legal Intake-to-Matter Desk. M41 Phase C (C1–C5) moved into M45 and M48. Branch `phase2b-agency-kit`.

| # | Milestone | Scope | Status |
|---|---|---|---|
| M44 | [The Agency Kit catalogue in the domain](M44-agency-kit-catalogue.md) | 10 templates, discovery, intake, one desk engine for the 10 conversations, finish lines, story; `insurance.ts` retired | Done (PR #7, deployed 2026-12-09) |
| M45 | [The kit templates on every screen, and M41 Phase C](M45-kit-experience-and-screens.md) | Experience (scene → try → outcome → compare) with approval cards; Templates, Share and client detail on v34; `v18.ts` and the v18 routes deleted | Done (PR #7, deployed 2026-12-09) |
| M46 | [AI tasks on the kit catalogue](M46-kit-ai.md) | Ranking, configuration, findings icons, revision areas on kit ids; fixtures; 30-site evaluation; `AI_MODE=full` browser check | Done (PR #7, deployed 2026-12-09) |
| M47 | [Existing records on retired template ids](M47-template-data-mapping.md) | Legacy id map, backfill (`--dry-run`, `--prod`), shared proposals untouched; closes TD-T6 | Done (PR #7; production backfill 2026-12-09) |
| M48 | [Walkthroughs, verification, docs and release](M48-kit-verification-and-release.md) | Re-recorded walkthroughs, tests, e2e, axe, keyboard, docs, release | Done (PR #7 merged as `017bcd7`, deployed 2026-12-09; docs PR #8) |
| M50 | [Sample data that can't be mistaken for real data](M50-sample-data-cleanup.md) | Placeholder names in the demo desks and walkthroughs, sample notices in chat, production data check (billing and proposals out of scope) | In progress: on branch `m50-sample-data`, not deployed |
| M51 | [Text written by the model says so](M51-ai-labels.md) | AI labels on accepted requirements, wording and the proposal opening | Done |
| M52 | [AI in the product experience](M52-ai-demo-chat.md) | Typed demo messages read by the model, questions answered, paced chat | Done (AI parts need `AI_MODE=full`) |
| M53 | [Better findings from the website](M53-website-pages.md) | A few more pages read for the AI findings; sample business removed (see M50) | Done |
| M54 | [Evidence and sign-up in onboarding](M54-onboarding-copy.md) | Four business points, supported ideas, email verification and accessibility | Implemented locally, provider verification pending |

**Void (history only, do not use):** the seven v18/v34 templates, `docs/phase3/Agency_Templates.pdf`, [../templates-expansion/00-plan.md](../templates-expansion/00-plan.md) and M27–M30 ([M27](M27-template-foundations.md), [M28](M28-collections-and-self-service.md), [M29](M29-template-extensions.md), [M30](M30-documents-and-sales.md)). M31 was superseded by M32 and M37.

## Phase 3: make the simulations real (design: [../phase3/00-design.md](../phase3/00-design.md))

**Deferred until the v34 rebuild and Phase 2b are done (D12, D20).** Changes from the v34 roadmap: M19 uses NitroCloud's undocumented Studio API that persona-ai already used, pending a production URL and the 10-app cap from NitroStack; M18 adds a `sandbox` data driver shared with the demo; M22's model plumbing moves into M34 ([v34 plan §5](../v34/00-scope-change.md)). Order proposed in M17 A4, waiting for PM confirmation: R2 → R1 → R5/R6 → R10 → R9 → R3/R4 → R7 → R8 → R11. Tasks marked **(PM)** wait on the PM's answers.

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

**Current pointer** (2026-12-20) — [M54](M54-onboarding-copy.md) is implemented locally. Provider checks and release configuration remain.

**Previous release** (2026-12-09) **Phase 2b is merged and live** (PR #7, merge `017bcd7`): the catalogue is the ten Agency Kit templates (D26). A `pg_dump` backup was taken, there were no new migrations, and the template backfill mapped 1 solution and 45 drafts (0 left). API and web are deployed, production e2e passes 46/46, and `/api/ai/mode` is still `partial`. Before that (2026-12-08): M32–M40 live (PR #1). Still open: the PM questions in M44–M47 and PM-REVIEW §6/§8 #13; NitroCloud production access (Phase 3); 2 partly covered v34 journeys (32, 33) in [../v34/m40-journey-map.md](../v34/m40-journey-map.md). **Next:** M43 (AI summaries) or Phase 3, after the PM's answers. The app never names NitroStack or NitroCloud (D23). Technical debt: [../tech-debt.md](../tech-debt.md).

## Work queue (re-planned 2026-12-08 for the v34 roadmap)

Do these in order. Each item's details are in its milestone file.

1. ~~**M17 C1**~~ (done 2026-12-07) and ~~**M17 B4–B8**~~ (done 2026-12-08). M16 and M17 Done.
2. ~~**Brand rename to "WeKan AI Studios"**~~ (done 2026-12-08, branch `brand-wekan-ai-studios`, not committed; see the session log below): `PRODUCT_NAME`, v34 `Brand.tsx` logo in the top bar and on the onboarding start, page title, share-page `og:site_name`, Account/Billing copy, site-reader User-Agent. NitroStack named in the diagram and opportunity copy removed (D23); Earnings' three NitroStack mentions wait for M37 (TD-D5).
3. ~~**Owner:** v34 prototype source~~ (done 2026-12-08: `../wekan-ai-studios-v34`, from `github.com/abhishekd-afk/wekan-ai-studios`).
4. ~~**M32** domain re-sync~~ (done locally 2026-12-08, review pending) → ~~**M32b** design system~~ (done locally 2026-12-08) → **M33** projects → **M35** onboarding → **M36** Discovery and scope → **M37** proposal, approval, revisions → **M38** Implementation → **M39** Operations → **M40** verification and release. **M34** (LLM service) runs alongside from M32 on.
5. ~~**Phase 2b** (M44–M48): the Agency Kit catalogue (D26).~~ Done and live 2026-12-09 (PR #7).
6. **Phase 3** (M18–M26), with the v34 changes noted in its section.

Waiting on others: the NitroStack team (via the PM) for NitroCloud's production URL, Studio API support and app cap (Q-V7). The other questions are decided (D21); the Slack message in [v34 plan §7](../v34/00-scope-change.md) tells the PM what was decided. Owner: C1 prod migration, push, branch protection, start Google Drive verification.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The product name is **WeKan AI Studios** (renamed from "WeKan AI Kit" by the owner on 2026-12-08, matching the PM's roadmap), kept in one constant (`frontend/src/brand.ts`). The wordmark is copied from `Ui-inspiration/public/brand/wekan.svg`. | Your decision. |
| D2 | The frontend uses **React 18 + Vite + TS + React Router** with real paths. The backend uses **Fastify 4 + TS + Drizzle + `@neondatabase/serverless`**, the same stack as persona-ai, so its modules port over directly. The repo is an npm workspace (`frontend`, `backend`, `packages/domain`). | The prototype's components move over almost unchanged, and the backend matches persona-ai. |
| D3 | **No localStorage data layer.** Every read and write goes through the backend API from the start. The frontend keeps only UI state locally. | Production app; your decision to have a real backend now. |
| D4 | **Onboarding is a server-side session.** The first visit gets an anonymous session cookie, and the onboarding draft is stored in Neon under that session. At the save step the user signs in with Google; the session is then upgraded (its id rotated) and the draft becomes the user's workspace. | The product rule is "sign-in at the save step, after value". The draft survives refreshes, tabs and the Google round-trip. |
| D5 | **Sign-in is Google OAuth handled by our backend**, using `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` from `persona-ai/backend/.env`. Sessions are our own (an httpOnly cookie plus a `sessions` row). There is no NitroCloud dependency. We generate a **new** `SESSION_SECRET`; persona's `JWT_SECRET` is not reused. | You asked for persona's credentials. Persona's own login is delegated to NitroCloud on localhost, which agentkit can't depend on. |
| D6 | **Database:** the Neon endpoint and credentials come from `persona-ai/backend/.env`. That URL points at persona's **`production` branch**, so agentkit gets its **own databases on that endpoint, `agentkit` and `agentkit_test`**, and persona's tables are never read or written. If the role can't `CREATE DATABASE`, the fallback is a dedicated `agentkit` Postgres schema. Migrations are generated by drizzle-kit. | Real Neon as you asked, without any risk to persona's production data. |
| D11 | (2026-12-05) Three databases on the same Neon endpoint: **`agentkit`** = production (live site only), **`agentkit_dev`** = local development, **`agentkit_test`** = automated tests. Local `.env` keeps the production URL only as `PROD_DATABASE_URL_UNPOOLED`, for `npm run db:migrate -- --prod`. | Phase 2 adds deletes; local work must not touch the real account data. |
| D7 | **One origin for the browser.** Locally, Vite proxies `/api` to the backend. On Vercel, `agentkit.vercel.app` rewrites `/api/*` to `agentkit-api.vercel.app`. | `vercel.app` is on the public-suffix list, so cookies set directly by the API domain would be third-party and blocked. The rewrite keeps them first-party. |
| D8 | **Share links** have the form `https://agentkit.vercel.app/share/:templateId?n=&h=&k=&c=&a=`. Their base URL comes from `PUBLIC_APP_URL`. They are stateless, as in the prototype, and are public pages with no economics. | You chose Vercel. Stateless links need no backend write. |
| D9 | **Product simulations stay, with their honesty labels**: the interactive sales demo, the execution canvas, sandbox connections, and the simulated deploy (Phase 2). **Sample data and developer simulators go.** | Product invariant. |
| D12 | (2026-12-07) **Real deploy (Phase 3) waits.** First add the Agency Templates PDF use cases as templates for discovery, demo and economics (Phase 2b, M27–M30). Deploy stays simulated and labelled. Template details still open with the PM (plan §6). **Order superseded by D20 (2026-12-08): after the v34 rebuild.** | The owner's call: widen what the founder can sell before making deploys real. The template list must also be settled before M18 builds one runtime controller per template. |
| D13 | (2026-12-07, PM) **Anonymous onboarding stays as is.** No "Email me this", no reminders. Revisit later. | PM answer to [Q1](../qna/open-business-questions.md). |
| D14 | (2026-12-07, PM) **Agencies are fully isolated.** The homepage-reading cache is shared across agencies (public data). The same inputs may give the same opportunities, with no artificial randomness. | PM answer to Q2.1–2.3. Matches today's code. |
| D15 | (2026-12-07, PM) **Each branch is a separate client** (7-Eleven US ≠ 7-Eleven Japan). No parent/child or company model. | PM answer to Q2.4. Built in M17 C1 (2026-12-07): same client = same host + same name; same host, other name → new client with a hint. |
| D16 | (2026-12-07, PM) **Client-facing demos carry the client's branding, never the agency's.** The agency name may appear in the URL only, with no agency logo or watermark. Shareable resources: pricing, demo video, demo link, Markdown documentation. Identical context may give identical demos. | PM answer to Q2.5. Built in M31. |
| D17 | (2026-12-07, PM) **The agency pays hosting and AI usage** for its clients' solutions. Spending limits and threshold alerts are required. Price model and currency still open (Q3.4). | PM answer. Settles the phase 3 design's open "who pays" question (one platform model key, costs attributed per workspace). |
| D18 | (2026-12-08, PM roadmap) **The target product is prototype v34.** Keep the platform (M00–M04, M08, M16, M17); rebuild the product layer: projects (one solution each), Discovery → Proposal → Implementation → Operations, versioned proposals with recorded approval and revisions. Proposals and approval are now **in scope** (they were out of scope in `CLAUDE.md`). | PM roadmap of 2026-12-08, [v34 plan](../v34/00-scope-change.md). |
| D19 | (2026-12-08, PM roadmap) **The LLM proposes, the domain decides.** Every model output is a schema-validated input to an `@agentkit/domain` function, with a deterministic fallback; never used for prices, test verdicts, deploy gating, approval, authorisation, billing or access. Provider: OpenRouter. Demo engine: hybrid (scripted default, live model on sandbox tools behind a flag). | Roadmap §5–6. |
| D20 | (2026-12-08) **Order: v34 rebuild (M32–M40) first, then Phase 2b re-planned on v34, then Phase 3.** M31 superseded by M32/M37. Decided by the owner on 2026-12-08 (v34 plan §7 Q-V2). | The roadmap starts with the domain re-sync; adding templates to the v18 catalogue now would be redone. |
| D21 | (2026-12-08, owner) **The open v34 questions are decided** ([v34 plan §7](../v34/00-scope-change.md)): v34 source cloned to `../wekan-ai-studios-v34` (Q-V1); Agency Templates after M32 (Q-V2); anonymous visitors on the deterministic fallback with spend caps (Q-V3); one fictional, labelled, unsaved sample client (Q-V4); brand "WeKan AI Studios" (Q-V5, D1); single-owner workspaces, team later (Q-V6); NitroCloud deploys via the Studio API persona-ai used, production URL and app cap pending (Q-V7); Markdown + browser PDF assets (Q-V9); sandbox-only connections before approval (A4-3); start Drive verification now (Q4); alerts at 50/80/100% with fallback at the cap. | The owner accepted the recommended answers. Still external: NitroCloud's production URL, Studio API support and app cap (NitroStack). v34 repo and wordmark found 2026-12-08. If the PM disagrees, record it in §7 and here. |
| D22 | (2026-12-08, PM via owner) **Templates: use the 10 from the Agency Templates PDF** ([PDF](../phase3/Agency_Templates.pdf)), answering Q-V10. Phase 2b goes ahead after M32 on the v34 catalogue (D20 order unchanged). **Default until the PM confirms the mapping:** keep the seven v34 templates and cover all ten PDF use cases as in [plan §2](../templates-expansion/00-plan.md) (four new templates, three extended); PDF #10 "AI-Native SaaS Integration" stays out until the PM says it's a client opportunity. Follow-up question in [v34 plan §7](../v34/00-scope-change.md). | PM answer, relayed by the owner on 2026-12-08. |
| D23 | (2026-12-08, PM via owner) **The app never names NitroStack or NitroCloud, and the agency gets one bill from WeKan AI Studios** covering hosting and AI usage (answers Q-V11; refines D17: the agency pays Studios). NitroStack/NitroCloud stay internal (deploy adapter, env names, docs). **Default until the PM gives Studios' prices:** keep today's figures as Studios rates, labelled illustrative, not "published" (M37 `rates` table). Diagram and opportunity copy already neutral; Earnings changes in M37 (TD-D5). | PM answer, relayed by the owner on 2026-12-08. Naming the supplier and its price page conflicts with a single Studios bill. |
| D24 | (2026-12-08, owner; **dropped 2026-12-08, D31**) **CEO preview for Pablo (WeKan's CEO), to approve the product.** Lift the *cost* limits, keep the *product* rules. Lifted: his workspace's spend cap (higher, e.g. $200, alerts still logged), the anonymous fallback and the demo-chat flag. Kept: "AI suggests, rules decide" (prices, approvals, tests, deploys, billing, access), honesty labels, gates, verbatim quotes. How: `PREVIEW_EMAILS` (server env, never in code) marks his Google account on sign-in and is re-checked on every call; a separate preview deployment with `AI_ANON_ENABLED=1` so the model is on from the first screen without touching production caps; every call still in `ai_calls`. Demo: Pablo enters a real WeKan client's website and goes findings → live demo → Discovery and scope → proposal → approval → build and tests → simulated deploy → Operations, from a written 15-minute script. Target: end of M37. Deploy stays simulated and labelled until Q-V7. | The owner wants Pablo to see the product's full power. If the rules were switched off he'd approve a product that won't ship. Slack paragraph in [v34 plan §7](../v34/00-scope-change.md). |
| D25 | (2026-12-08, owner) **Model use during development.** Nothing calls a model today (`OPENROUTER_API_KEY` is read by nothing). From M34: unit, backend, e2e and CI tests use a **fake provider** with recorded answers (no key, no cost, repeatable); building screens and rules runs on the deterministic fallback. The model is a setting (`AI_MODEL`, per task if needed): **free OpenRouter models (`:free`) for local development, only on public homepage text** (some free providers log or train on prompts; never agency notes, client files or proposal content). Prompt tuning may start on a free model, but the **30-site evaluation, the CEO preview (D24) and production use the paid model**, since an evaluation only holds for the model it ran on. Key: persona-ai's OpenRouter key (memory: OK to reuse). Check OpenRouter's current free-tier rate limits before relying on them. | Keeps development free and tests deterministic without judging quality on a weaker model or leaking private input. |
| D26 | (2026-12-08, owner) **Templates: only [Templates_Agency_Kit.pdf](../templates/Templates_Agency_Kit.pdf)**, replacing D22's mapping. Its 10 templates are the catalogue: 1 Database Connector, 2 API Connector, 3 Approved Actions pack, 4 SaaS App Starter, 5 Read-only SaaS App, 6 Insurance Servicing Desk, 7 Insurance Carrier Connector pack, 8 Operations Desk, 9 Quote and Proposal Desk, 10 Legal Intake-to-Matter Desk. Forget the seven v18/v34 templates and the older `phase3/Agency_Templates.pdf` (superseded, kept for history). The plan in `templates-expansion/00-plan.md` and M27–M30 are void; Phase 2b is re-planned as a catalogue replacement. | Owner answer to Q-V10 and the follow-up, 2026-12-08. The kit's templates are staff-facing connectors and desks in Claude/ChatGPT with approval cards, not customer-facing website assistants, so discovery signals, demos and walkthroughs are redone, not extended. |
| D27 | (2026-12-08, owner) **Studios prices: not built yet. Record AI token usage everywhere**, per agency workspace, with user, project, session, feature, model and input/output tokens per call, from the first model call (M34). No price, invoice or markup on top until the owner says so; Earnings keeps today's illustrative figures. | Owner answer to Q-V11. Usage history must exist before prices can be set. |
| D28 | (2026-12-08, owner) **The agency's name appears on proposals** (Q-V14: yes). Client-facing demos still carry only the client's branding (D16). | Owner answer. M37. |
| D29 | (2026-12-08, owner) **No agency notifications at launch** (Q-V15). M39 ships no Notifications tab; spending alerts (D17/D21) stay logged on the server only. | Owner answer. |
| D30 | (2026-12-08, from the NitroCloud code on this Mac) **NitroCloud (Q-V7):** production API `https://api.nitrostack.ai/api/v1` (staging `https://api.staging.nitrocloud.ai/api/v1`); the Studio API has every route persona-ai's deploy uses (organizations, apps, presign, upload-complete, confirm, reject, status, current) plus usage routes; it takes only a Bearer JWT, which an `nsk_live_` API key exchanges for (30 days) at `POST /api/v1/api-keys/auth`; **app cap: 3 apps per NitroCloud organisation** (one MCP + one chat each), raised only by an admin-approved `appLimitOverride`. | Read from `nitroblog/nitrocloud` (branch of 2026-11-30) and `codemode/nitrocloud`. Not confirmed against the live service. The key agentkit reuses is a user session JWT (no `apiKeyId`, expires 2027-11-02) for an unknown environment, not an `nsk_live_` key: see TD-P5. |
| D31 | (2026-12-08, owner) **The CEO preview (D24) is dropped.** No preview deployment, demo session or Neon branch. The preview mode built in M34 stays in the code but is inert while `PREVIEW_EMAILS` and `AI_ANON_ENABLED` are unset (they are, in production). The optional live model conversation (M37-5) loses its trigger and waits for a product decision. | Owner answer. |
| D32 | (2026-12-09, owner) **AI modes.** `AI_MODE` in the API's env switches between `rules` (no model calls), `partial` (website findings only; the default) and `full` (all AI features). In `full`, display-only output (ordering, revision areas) is applied and labelled; anything that changes the scope or the proposal is a labelled suggestion the agency accepts one at a time. Scope: the six built tasks (M42), then new AI summaries on Home, Operations and Billing (M43). D19 holds in every mode. Answers PM-REVIEW §6 Q6 on the owner's side; production stays `partial` until the owner switches. |
| D10 | Secrets live only in `agentkit/backend/.env` (gitignored) and in Vercel env vars. Never in code, docs or commits. `.env.example` lists the names only. | `agentkit/` is a git repo. |

## Things only you can do (each blocks the milestone shown)

- [x] **Google Cloud Console** (added 2026-12-04) (the OAuth client from persona's `GOOGLE_CLIENT_ID`): add these authorised redirect URIs: `http://localhost:5180/api/auth/google/callback` and `https://wekan-agentkit.vercel.app/api/auth/google/callback`. *(Blocks the M03 manual test and M08.)* If the client is restricted to test users, add your Google account.
- [x] Vercel deploy done (projects `wekan-agentkit`, `wekan-agentkit-api` in team hemant-defe).
- [x] **v34 prototype source** (added and done 2026-12-08: cloned to `../wekan-ai-studios-v34`): the v34 repo or ZIP (commit `4a03724`) in a read-only folder next to `Ui-inspiration`. *(Blocks M32 and every v34 milestone.)*
- [ ] **NitroCloud production access** (added 2026-12-08, D30): create an `nsk_live_` API key on a dedicated NitroCloud production organisation for Studios, put it in `backend/.env` and Vercel as `NITROCLOUD_API_KEY` with `NITROCLOUD_API_URL=https://api.nitrostack.ai`, and ask a NitroCloud admin to raise that organisation's app cap above 3. *(Blocks Phase 3 real deploys, not M32b–M40.)*
- [x] **Production migrations C1 + M33 + M34 + M39** (added 2026-12-08; done 2026-12-08: `pg_dump` backup in `../backups/` outside the repo, 0002–0005 applied, backfill stored 1 project, 0 left, API and web deployed): back up (Neon branch), then `npm run db:migrate -- --prod` (applies 0002, 0003 projects, 0004 AI usage), then `cd backend && npx tsx --env-file=.env scripts/backfill-projects.ts --prod --dry-run` and the same without `--dry-run` (expect "0 left"), then deploy the API and web. *(Blocks releasing M33–M35.)*
- [x] **AI env in Vercel (API project)** (added 2026-12-08, M34; done 2026-12-08: `AI_MODEL` and `AI_EVAL_PASSED` set, API redeployed; `PREVIEW_EMAILS` still unset): `OPENROUTER_API_KEY` (already in `.env` and in Vercel), `AI_MODEL=anthropic/claude-haiku-5.5`, `AI_EVAL_PASSED=1` (the evaluation passed on 2026-12-08), optionally `PREVIEW_EMAILS=<the CEO's email>`; leave `AI_ANON_ENABLED` unset until the PM answers M34-4. For the nightly evaluation: repo secret `OPENROUTER_API_KEY` and repo variable `AI_MODEL`. *(Without them the app uses the deterministic fallbacks.)*

## Backend capabilities and where they come from

| Milestone | Capability | persona-ai reference |
|---|---|---|
| M02 | Neon + Drizzle client | `backend/src/db/index.ts` (remove the hardcoded fallback connection string) |
| M03 | Google OAuth | `backend/src/server.ts:78-94`, `routes/auth.routes.ts`. Rewritten without NitroCloud. |
| M04 | Homepage reader | `Ui-inspiration/server/site-reader.mjs` merged with `persona-ai/backend/src/adapters/crawler/ssrf.ts` |
| Phase 2 | File extraction, integrations, deploy, email | `services/rag/`, `adapters/calendar/`, `services/deploy.service.ts`, `services/email/` |

## Session log for work-queue items without a milestone file

| Date | Item | Done | Next |
|---|---|---|---|
| 2026-12-08 | 2. Brand rename | Branch `brand-wekan-ai-studios` (not committed). `PRODUCT_NAME` = "WeKan AI Studios"; v34 `Brand.tsx` ported to `frontend/src/screens/Brand.tsx` (official WeKan logo + "AI Studios", `useId` gradient ids, label from `PRODUCT_NAME`; `WeKanMark` moved there) in the top bar (bare mark on ≤640px when a flow's progress fills the bar) and on the onboarding start; page title, share-page `og:site_name`, Account/Billing copy via `PRODUCT_NAME`, site-reader User-Agent `WeKanAIStudios/1.0`. PM answers relayed by the owner: D22 (10 PDF templates), D23 (no NitroStack/NitroCloud in the app, one Studios bill); diagram and opportunity copy made neutral, Earnings deferred (TD-D5); follow-up Slack in v34 plan §7. Tests: typecheck ✓, unit 55 + 63 + 17 ✓, `shots.mjs --all` 38 shots, no overflow, axe clean ✓, keyboard all passed ✓. Signed-in e2e: two test fixes: `E2E_KEEP=1` left the test user's workspace behind and broke the next run (now cleaned before sign-in), and the stale-results step now waits for the save instead of a fixed 1.5 s. 78 checks pass; it then fails at "retry reuses version 1 and goes live" (60 s limit) because Neon was taking 2–6 s per request from this machine (`/api/health` 5.8 s); master fails the same way under the same conditions. | Owner review; rerun the signed-in e2e when Neon latency is normal; then **M32**. |
| 2026-12-08 | CEO preview (D24) | Recorded the preview plan for Pablo: decision D24, tasks in M34 (preview mode, `PREVIEW_EMAILS`, `AI_ANON_ENABLED`) and M37 (preview deployment, demo script, session), names in `backend/.env.example`, Slack paragraph in v34 plan §7. Nothing built. | PM to confirm timing and which client; build with M34/M37. |
| 2026-12-08 | Model use in development (D25) | Recorded: no model calls today; fake provider in tests; free OpenRouter models for local work on public text only; paid model for the evaluation, preview and production; `AI_MODEL` in `backend/.env.example`; task in M34. Nothing built. | Build with M34. |
| 2026-12-08 | v34 UI check | Compared v34's screens and flows with M32–M40: domain and four stages covered; the new UI layer wasn't. Added milestone M32b (design system) and tasks to M32, M33, M35, M37, M39, M40 (website-only start, onboarding craft, Experience parts, workspace Add client, walkthrough re-record, workspace pages, Settings tabs, Live view names, client colours, browser-suite checklist); questions Q-V14, Q-V15 in v34 plan §7. | M32 + M32b. |
| 2026-12-08 | v34 alignment check | Whole plan checked against v34 (code, `PRODUCT.md`, 36 browser journeys): flow aligned. Recorded: M32 moves rules out of v34 screen files and drops stale `QA_ACCEPTANCE.md`; deliberate differences in v34 plan §3b; v34 step ids (M33, M36); feature inventory update (M33); missing journeys (M35, M37, M38, M39); M40 acceptance = the 36 journeys. | M32 + M32b. |
| 2026-12-08 | Owner answers (D26–D30) | Templates = `docs/templates/Templates_Agency_Kit.pdf` only (copied from Downloads; M27–M30 void, TD-V7); token usage recorded per agency from M34 with no prices (D27); agency name on proposals (D28); no notifications at launch (D29); NitroCloud prod API, Studio API routes and the 3-app cap found in the NitroCloud code on this Mac (D30, TD-P5). | Owner: review M32; NitroCloud prod key and app cap. Me: M32b, then M33, then the new catalogue plan. |
| 2026-12-09 | Phase 2b released (M44–M48) | The ten Agency Kit templates replace the seven. PR #7 (`017bcd7`); production: backup, backfill (1 solution, 45 drafts), API and web deployed, e2e 46/46, AI mode `partial`. | Post the M44–M47 questions to Dutta |
| 2026-12-09 | PM-REVIEW accuracy pass; PM questions collected | PR #9 (`71c436d`) re-checked PM-REVIEW against `master`. The 18 open questions for Dutta (6 from Phase 2b, 12 from PM-REVIEW §6/§8 #13) are in [../qna/open-business-questions.md](../qna/open-business-questions.md) § Q-P2b. | Send them on Slack; record answers there |
| 2026-12-09 | Production switched to `AI_MODE=full` | Owner's call. Env var added to the API project, API redeployed from `master`; `/api/ai/mode` → `full` (seven tasks); production e2e 46/46. Rollback: remove the var and redeploy. | Watch `ai_calls` spend |
