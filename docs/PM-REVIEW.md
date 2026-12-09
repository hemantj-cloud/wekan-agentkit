# WeKan AI Studios (AgentKit): PM review pack

**For:** Abhishek Dutta (PM) and his coding agent
**Written:** 2026-12-09, from the code on `master` at commit `aa15aca` (the source of truth) and the docs in this repo; last checked against `master` at `7ab8833`. **Updated:** 2026-12-09 after M41 Phase A (PR #3: the AI label on findings and the doc gaps in §8; §8 says which rows are closed) and after **M42** (PR #5, deployed 2026-12-09: the `AI_MODE` switch and AI suggestions on the Discovery, Proposal and Revision screens, §2.7; production stays `partial`) and after **Phase 2b** (PR #7, merged as `017bcd7` and deployed 2026-12-09): the catalogue is now the ten Agency Kit templates (D26); §3, §6 Q1, §7, §8 #3, §9 and §10 are updated
**Repository (public):** https://github.com/hemantj-cloud/wekan-agentkit
**Live app:** https://wekan-agentkit.vercel.app (API: https://wekan-agentkit-api.vercel.app, health check `GET /api/health`)

This document is self-contained. You don't need any earlier chat or planning session to follow it. Where the code and the planning docs disagree, the code wins, and the difference is listed in §8.

**How to use it:** read §1–§3 for the product, §5 and §6 for the decisions we need you to check, and §7 for what is real, simulated and still to do. Hand §10 to your coding agent so it can check every claim here against the code.

---

## Contents

1. [Project overview](#1-project-overview)
2. [End-to-end user journey](#2-end-to-end-user-journey)
3. [Implemented features](#3-implemented-features)
4. [Architecture and technical overview](#4-architecture-and-technical-overview)
5. [Shout if you disagree: decisions we made](#5-shout-if-you-disagree-decisions-we-made)
6. [Open questions and recommended answers](#6-open-questions-and-recommended-answers)
7. [What's real, partial, simulated and pending](#7-whats-real-partial-simulated-and-pending)
8. [Where the code differs from the plan](#8-where-the-code-differs-from-the-plan)
9. [GitHub repository](#9-github-repository)
10. [Instructions for the reviewing coding agent](#10-instructions-for-the-reviewing-coding-agent)

---

## 1. Project overview

**What it is.** WeKan AI Studios (repo and package name: *AgentKit*) is a web app for **AI agencies**. It helps an agency work out which AI solution to sell each client, demo it, scope and price it, get a versioned proposal approved, then build, deploy and run it.

**The problem it solves.** Agencies selling AI solutions lose time and deals in the same places: guessing what a client needs, building custom demos, pricing by gut feel, losing track of what the client actually approved, and shipping things that drift from the agreed scope. Studios turns that into one guided flow with fixed rules: evidence before recommendations, prices from a formula, a recorded approval tied to an exact scope and price, and nothing reaching Production without passing tests and a current approval.

**Target users.**
- **Primary:** the founder or sales lead of a small AI agency (single owner per workspace today).
- **Indirect:** the agency's client, who only sees client-facing pages: the interactive demo/share page and the proposal brief. These never show the agency's cost, margin, rates or hours.

**Business objectives.**
- Shorten the agency's path from "first look at a client's website" to "approved proposal".
- Make every recommendation, price and approval traceable (evidence quotes, a scope fingerprint, a versioned proposal).
- Become the single bill for the agency's hosting and AI usage (decision D23). Pricing for that isn't set yet (§6).

**Where it came from.** The product follows the PM's clickable prototype **v34** (`github.com/abhishekd-afk/wekan-ai-studios`, commit `4a03724`), which ran entirely in the browser with simulated data. AgentKit is the production version: real Google sign-in, a real Postgres database, server-enforced rules and a real website reader. Our deliberate differences from v34 are in §5.

**Brand rule.** Nothing a user sees names NitroStack or NitroCloud (the hosting supplier). The agency gets one WeKan AI Studios bill (D23).

---

## 2. End-to-end user journey

The unit of work is a **project**: one client, one solution. Every project moves through four stages: **Discovery → Proposal → Implementation → Operations** (route ids `discover`, `sell`, `deliver`, `live`).

### 2.1 Public onboarding (no account needed)

Routes `/` and `/start/:step`. An anonymous server-side session stores the draft, so a refresh or a Google round-trip loses nothing (30-day cookie).

1. **Website only.** The visitor enters a client's website. An invalid address is refused with a message.
2. **Reading the homepage.** The server fetches the public homepage (SSRF and DNS-rebinding guards, 10-minute cache shared across agencies because it's public data). The client's name is inferred and can be edited.
3. **What we found.** Up to three findings, each with a title, one sentence and a source quote. An editor has three tabs: Client · What we found · Add information (notes, links, and text files read in the browser; links are never opened). Findings the AI wrote say "Summarised by AI from the homepage" next to their source; edited findings say "Edited by you" instead.
4. **Opportunities.** Templates ranked by evidence from the homepage (3+ signals = match, 5+ = strong). **No evidence, no recommendation:** an unreadable site gets an honest empty state, not a guess. The visitor picks one.
5. **Experience.** A four-act interactive demo (scene, product, outcome, comparison) in a sandbox with sample data, labelled simulated. Completion is read from validated sandbox state, never assumed.
6. **Why this solution.** A six-section explainer plus a scripted "Ask about this solution".
7. **Reveal and sign-in.** Google sign-in. **Path A:** one project per kept opportunity, opened at `projects/:id/discover/client?welcome`. **Path B** ("No client in mind? Try a sample business"): a fixed, fictional, labelled sample defined on the server and never saved. Saving it creates only the workspace and opens `projects/new?first`.

No economics or questions in onboarding (moved into the project, as in v34).

### 2.2 Discovery (`projects/:id/discover/...`)

- **client:** confirm name, website and details.
- **questions:** asked only while an answer still changes the recommendation, scope or price (`openQuestions`). Skipped when none is open.
- **understanding:** evidence by source (website, agency, inferred, to confirm). Inferred items are never shown as fact.
- **solutions:** exactly one solution per project (server-enforced, 409 `ONE_SOLUTION`). "Start a separate project" copies the client context. Unknown systems become custom connectors estimated at 16 hours, never built.
- **scope:** acceptance criteria, rules, systems, responsibilities and custom requirements (with a feasibility verdict, unpriced). **Confirm scope** unlocks only after reading to the end. The confirmed scope gets a **scope fingerprint**. Changing configuration afterwards resets the confirmation and marks Economics and Proposal stale. A price-only edit doesn't change the fingerprint.

### 2.3 Proposal (`projects/:id/sell/...`)

- **economics:** setup and monthly price from a formula (`economics()` in `packages/domain/src/pricing.ts`). Paid extras and implementation assistance are never preselected. Hosting and AI figures are labelled "WeKan AI Studios rates, illustrative, checked 2 Dec 2026".
- **proposal:** a versioned proposal with four assets: recorded walkthrough, interactive experience link (the public share page), solution brief (Markdown plus browser print-to-PDF, "Prepared by <agency>") and estimate. Before sharing, a version regenerates in place. **Once shared it's frozen**, enforced by the server (409) and by database triggers. Studios never emails the client; assets are shared by link or download.
- **approval:** the agency records the client's decision: approved, approved in part, changes requested, postponed or declined, with evidence and a follow-up date. Decisions are append-only. A decision on an unshared version is refused. On approval **the server** records the agreement (proposal version, scope fingerprint, components, capabilities, setup and monthly totals) and ignores anything the browser sends. Partial approval makes the approved part a new version and the rest its own project. Declined projects can be deleted with typed confirmation, but not while live.
- **revision:** requested changes go describe → clarify → before/after → one atomic write → guided review (Solution → Scope → Economics → Proposal) → next version. Implementation stays locked until the new version is approved. Anything live keeps serving. Cancelling discards the draft and changes nothing.

### 2.4 Implementation (`projects/:id/deliver/...`)

Opens only after approval of the current version. Development and Staging stay open for rehearsal.

- **setup:** "Authorize" (simulated OAuth), "Request from the client" (a copyable request) or "They don't have one". No credential fields, ever.
- **build:** deterministic assembly on the server that names the failing step and its fix (`POST /api/work/:id/build`).
- **test:** the suite runs on the server. Results are bound to a **configuration fingerprint**: price edits keep them, capability, connection or model changes invalidate them. Every critical test must pass before deploy unlocks.
- **review:** a human review mark, bound by the server to the current fingerprint.
- **deploy:** per environment (Development, Staging, Production), with resume after a failed step, Staging first and then "Promote to Production". **Production needs passing tests, a review and approval of the current proposal** (409 `NOT_APPROVED`, `NOT_REVIEWED`). A deploy in progress stops if the approval goes stale. Simulated and labelled (§7).
- **verify:** post-deploy checks recorded by `verifyRelease()`. Only a live release can be verified. Simulated today.

### 2.5 Operations (`projects/:id/live/...`)

Eight views: overview, analytics, versions, monitoring, configuration, access, usage, history. Usage against estimate shows a flag at 125%. Incidents go through the server. **Update solution** creates a draft beside the live release (scope → approval if the price changes → build → test → deploy → verify). **Discard the update** restores the live configuration and leaves live untouched.

### 2.6 Workspace around the projects

Sidebar: **Home · Clients · Projects · Templates · Billing**, plus **Settings** and **Help** in the footer. It collapses to an icon rail and remembers the choice.

- **Home:** Needs attention, Waiting on clients (shared proposals with follow-up dates), In progress, Live, On hold.
- **Clients:** list, add (`/clients/new` runs the same onboarding journey without sign-up), CSV/XLSX import staged for review with duplicates flagged, CSV export, client detail with its projects. Same client = same website host **and** same name (branches are separate clients, D15).
- **Projects:** list with search, stage filter and archived; New project for an existing or new client.
- **Templates:** catalogue and detail pages with recorded walkthroughs; "start for this client".
- **Billing:** agency, client and project level. **Only a verified live Production release counts as actual**; everything else is shown as pipeline. Expenses can be added.
- **Settings:** five tabs: Profile, Agency, Branding, Commercial defaults (hourly rate, target margins, proposal validity; these seed new estimates), Security. `/account` redirects here. Workspace deletion removes all its data.
- **Public share page** `/share/:templateId?...`: the interactive demo for a client with "from <agency>" in the header and no economics.

### 2.7 AI on the screens: three modes (M42, D32)

One setting in the API's environment, `AI_MODE`, decides how much of the app uses AI. Changing it is an env change and an API redeploy, nothing else. **Production runs `full` since 2026-12-09** (owner's call; `AI_MODE=full` in the API project, production e2e 46/46 after the switch). Before that it ran `partial`.

| Mode | What the AI does | What the agency sees |
|---|---|---|
| `rules` | Nothing. No model calls at all. | Every screen uses its rule-based version. |
| `partial` (default) | Writes the homepage findings (signed-in users). | Findings labelled "Summarised by AI from the homepage". |
| `full` | Everything in `partial`, plus six features: | |
| | orders the solutions by the evidence | Discovery → solutions: "Ordered by AI from the evidence". It can only reorder options the rules already found (no evidence, no recommendation). |
| | reads requirements out of the agency's notes | Discovery → scope: "From your notes", each with the exact words it came from. |
| | suggests optional capabilities | Discovery → scope: "Worth adding for <client>". Adding one updates scope, tests and estimate like any change. |
| | rewrites requirements more clearly | Discovery → scope: "Clearer wording for the client", same meaning and numbers. |
| | drafts the proposal's opening paragraph | Proposal (unshared draft only): no numbers or prices allowed. |
| | reads which areas a client's change request touches | Revision → clarify: "The request may also affect". |

In `full`, each of these is an **"AI suggestion" the agency accepts or dismisses one at a time**; nothing is saved until accepted, and the client never sees AI text the agency didn't accept. Prices, totals, tests, approvals, deploy gates and billing never come from the model in any mode (D19). If the model is off, capped, slow or gives an answer that breaks a rule, the screen simply shows the rule-based version. AI summaries on Home, Operations and Billing are planned next (M43).

---

## 3. Implemented features

Status key: **Live** = built, tested and deployed to production · **Built, not wired** = code and tests exist, no screen uses it · **Simulated** = works end to end but against a labelled simulation, not real infrastructure.

| Area | Feature | Status | Main code |
|---|---|---|---|
| Platform | Google sign-in (OAuth + PKCE), server sessions, id rotation on sign-in | Live | `backend/src/auth/` |
| Platform | Anonymous onboarding draft stored server-side, carried into the workspace on sign-in | Live | `backend/src/services/onboarding.ts` |
| Platform | Workspace isolation on every query (cross-workspace = 404, tested) | Live | `services/workspace.ts`, `routes/*` |
| Platform | CSRF header, per-IP rate limits, no-store, security headers | Live | `server.ts`, `services/rateLimit.ts` |
| Platform | Daily cleanup cron for expired sessions and drafts | Live (needs `CRON_SECRET`) | `GET /api/cron/cleanup` |
| Onboarding | Homepage reader with SSRF/DNS-rebinding guards and shared cache | Live | `services/siteReader.ts`, `siteCache.ts` |
| Onboarding | Findings (≤3, verbatim quotes), editor, picker, experience, Why, reveal, Path A/B | Live | `frontend/src/v34/Onboarding.tsx`, `Experience.tsx`, `Explore.tsx` |
| Onboarding | Fictional sample business, server-defined, never saved | Live | `backend/src/services/sample.ts` |
| Discovery | Client, questions, understanding, one solution per project, scope with read-to-end confirm and fingerprint | Live | `frontend/src/v34/Discover.tsx`, `packages/domain/src/scope.ts`, `services/projectSync.ts` |
| Proposal | Economics formula, illustrative Studios rates | Live (figures illustrative) | `pricing.ts`, `v34/Earnings.tsx`, `v34/Sell.tsx` |
| Proposal | Versioned proposals frozen once shared (server and DB triggers) | Live | `proposal.ts`, migration `0003_projects.sql` |
| Proposal | Append-only decisions; server-recorded agreement; staleness on scope or price change | Live | `model.ts` (`approved`, `agreementStale`), `projectSync.ts` |
| Proposal | Revisions with atomic apply and guided review | Live | `revision.ts`, `v34/RevisionPage.tsx` |
| Proposal | Brief as Markdown + browser PDF with the agency's name | Live | `brief.ts` |
| Implementation | Setup without credentials, server build, fingerprint-bound tests, review, Production gate | Live (rules real; target simulated) | `routes/work.ts`, `v34/Deliver.tsx`, `v34/Solution.tsx` |
| Implementation | Deploy per environment with resume, promote, verify | Simulated | `model.ts` state machine, `routes/work.ts` |
| Operations | Eight live views, incidents, Update solution with Discard | Live UI; data from the simulated release | `v34/Live.tsx`, `model.ts` (`discardUpdate`) |
| Workspace | Home, Clients (import/export), Projects, Templates, Billing, Settings (5 tabs), Help | Live | `frontend/src/screens/workspace/` |
| Billing | Actual = verified live Production only; pipeline separate; expenses | Live (no real invoicing) | `packages/domain/src/billing.ts`, `routes/billing.ts` |
| AI | Provider (OpenRouter, model `anthropic/claude-haiku-5.5`), spend caps, `ai_calls` token ledger, shared cache for public text only | Live | `backend/src/ai/` |
| AI | Website interpretation (findings) on the onboarding read and a client's re-read, signed-in users only; each AI finding is labelled "Summarised by AI from the homepage" (M41). The Add client intake read (`POST /api/clients/intake/site-read`) doesn't call the model yet (§8 #13) | Live | `ai/interpret.ts`, `server.ts:195`, `routes/clients.ts:163`; label in `frontend/src/v34/aiLabel.ts` |
| AI | Ranking, requirements, configuration, scope wording, revision analysis, proposal intro (§2.7) | Built and deployed behind `AI_MODE=full` (M42, D32) as labelled suggestions; active in production since 2026-12-09 (`full`) | `ai/tasks.ts`, `routes/projectAi.ts`, `frontend/src/v34/Ai.tsx` |
| AI | `AI_MODE` switch: `rules` (no model calls), `partial` (findings only, the default), `full` | Live since 2026-12-09 (production: `full`, switched the same day) | `backend/src/ai/modes.ts`, `GET /api/ai/mode` |
| AI | Summaries on Home, Operations and Billing | Planned (M43) | `docs/screens_and_routes/M43-ai-summaries.md` |
| AI | Usage totals per workspace/day/project | API only, no screen | `GET /api/ai/usage` |
| AI | 30-site evaluation + nightly workflow | Built; passed 2026-12-08, re-run 2026-12-09 (100% schema-valid, $0.007) | `backend/scripts/ai-eval.ts`, `.github/workflows/ai-eval.yml` |
| Templates | Catalogue of the ten Agency Kit templates (D26): staff desks inside Claude or ChatGPT with approval cards naming the approver, guided walkthroughs, finish lines, re-recorded walkthrough videos. Old records on the seven retired ids were mapped to their replacement (production: 1 solution, 45 drafts); old links and shared proposals still open | Live since 2026-12-09 (Phase 2b, M44–M48) | `packages/domain/src/catalogue.ts`, `desks.ts`, `legacy.ts`, `frontend/src/v34/Experience.tsx` |
| Quality | Accessibility (axe WCAG 2.2 AA on every route, both viewports), keyboard pass | Passing, re-run 2026-12-09 after Phase 2b (62 screenshots, axe clean, keyboard pass green) | `frontend/tests/shots.mjs`, `keyboard.mjs` |

**The ten templates live today (2026-12-09):** Database Connector, API Connector, Approved Actions pack, SaaS App Starter, Read-only SaaS App, Insurance Servicing Desk, Insurance Carrier Connector pack, Operations Desk, Quote and Proposal Desk, Legal Intake-to-Matter Desk. The seven earlier templates are retired; their ids map to these (M47).

---

## 4. Architecture and technical overview

### 4.1 Stack

| Layer | Technology |
|---|---|
| Monorepo | npm workspaces: `packages/domain`, `backend`, `frontend`; TypeScript 5.9; Node 20+ (developed on 24) |
| Frontend | React 18.3 + Vite 5 + React Router 6, real paths (no hash routes); v34's CSS layers, system font stack |
| Backend | Fastify 4 + zod; bundled with esbuild into a Vercel serverless function |
| Database | Postgres on Neon, Drizzle ORM (`pg` driver) with generated SQL migrations |
| Shared rules | `@agentkit/domain`: pure TypeScript, no I/O; used by the backend (authoritative) and the frontend (display and instant feedback) |
| AI | OpenRouter, JSON mode, zod output schemas, deterministic fallbacks; `AI_MODE` (rules / partial / full) |
| Tests | vitest (domain, backend against a real test DB, frontend components); Playwright + Chrome e2e; axe-core; keyboard script |
| Hosting | Vercel (two projects: web and API); GitHub Actions CI |

### 4.2 How it fits together

```
Browser ──► wekan-agentkit.vercel.app (static React app)
              │  /api/* rewritten to the API, so cookies stay first-party
              ▼
           wekan-agentkit-api.vercel.app (Fastify on Vercel)
              ├─ auth/ (Google OAuth, sessions)
              ├─ routes/ (workspace, clients, projects, work, billing, ai)
              ├─ services/ (onboarding, siteReader, projectSync, workspace, rateLimit, sample)
              ├─ ai/ (provider → task → schema check → rule check → fallback; ledger + caps)
              └─ @agentkit/domain (every rule, price and gate)
              ▼
           Neon Postgres: agentkit (prod) · agentkit_dev · agentkit_test · agentkit_ci
              ▲
           OpenRouter (model calls, signed-in only today)
```

**Key principle (D19): "the LLM proposes, the domain decides."** A model output is only ever a schema-validated input to a domain function, with a deterministic fallback. It never sets a price, a test verdict, a deploy gate, an approval, billing or access.

**Saving project pages (M36-1).** v34's screens edit the whole workspace in the browser. We kept those screens and send the changed records of one project's client to `POST /api/projects/:id/sync` (debounced). The server is the authority: it refuses records of other clients or workspaces, keeps its own fields (site reads, tests, releases, builds, usage, incidents, the agreement), enforces one solution per project and the client rule, and leaves shared proposals, decisions and revisions as they are. Gate actions (build, tests, releases, verify) have their own endpoints.

### 4.3 Database (`backend/src/db/schema.ts`, migrations `0000`–`0005`)

| Table | Holds |
|---|---|
| `users`, `sessions` | Google users; server sessions (hashed ids) |
| `workspaces` | One agency per owner; `settings` jsonb (migration 0005) |
| `onboarding_drafts` | Anonymous drafts keyed by session |
| `clients` | Per workspace; index on (workspace, host), same host + same name = same client |
| `projects` | One client, one solution; stage, step, `scope_fp` |
| `proposals`, `proposal_decisions`, `revisions` | Versions (frozen once shared), append-only decisions, revisions; protected by triggers |
| `rates` | Versioned Studios rates. **Empty** until prices exist (D27) |
| `work` | The project's solution record (v34 `componentIds`); releases, tests, builds, usage and incidents in `data` jsonb |
| `expenses` | Agency expenses for Billing |
| `site_reads_cache` | Homepage reads by host (shared, public data) |
| `rate_limits` | Per-IP counters |
| `ai_calls`, `ai_cache`, `ai_alerts` | Token and cost ledger per call; cache for public text only; spend alerts (50/80/100%) |

The server refuses any database not named `agentkit`, `agentkit_dev`, `agentkit_test` or `agentkit_ci` (`backend/src/db/client.ts`).

### 4.4 API (all under `/api`; full contract in `docs/screens_and_routes/02-api-contract.md`)

- **Health and auth:** `GET health`, `GET auth/me`, `GET auth/google/start`, `GET auth/google/callback`, `POST auth/logout`, `GET cron/cleanup`
- **Onboarding:** `GET|PUT onboarding`, `POST onboarding/restart|sample|site-read|save`
- **Workspace:** `GET|PATCH|DELETE workspace`
- **Clients:** `GET|POST clients` (`POST` takes no template since Phase 2b), `POST clients/import`, `GET clients/export.csv`, `GET|PUT clients/intake`, `POST clients/intake/restart|sample|site-read|save`, `GET|PATCH|DELETE clients/:id`, `POST clients/:id/site-read`
- **Projects:** `POST projects`, `GET|PATCH|DELETE projects/:id`, `POST projects/:id/sync`
- **Work (solution and release engine):** `GET|PATCH|DELETE work/:id`, `POST work/:id/build|tests|releases`, `POST work/:id/releases/:version/advance|verify`, `PATCH work/:id/incidents/:incidentId` (the legacy `POST work` was removed in Phase 2b; solutions start with `POST projects`)
- **Billing:** `GET billing`, `GET billing/:clientId`, `POST expenses`, `DELETE expenses/:id`
- **AI:** `GET ai/usage`, `GET ai/mode` (M42), `POST projects/:id/ai/:feature` (M42: `ranking`, `requirements`, `configuration`, `scope-wording`, `intro`, `revision`; builds its input from the stored project, saves nothing)

### 4.5 Integrations

| Integration | State |
|---|---|
| Google OAuth (sign-in) | Real |
| Neon Postgres | Real |
| OpenRouter (AI) | Real. Production (`AI_MODE=full` since 2026-12-09): website findings of signed-in users plus the six features in §2.7 |
| NitroCloud (hosting/deploy) | **Not connected.** Env names exist (`NITROCLOUD_API_URL`, `NITROCLOUD_API_KEY`), no code calls it |
| MailerSend (email) | **Not connected.** Env names only |
| Client systems (Calendar, Drive, Gmail, HubSpot, Shopify, Slack, …) | **Sandbox only**, labelled simulated. Logos never imply a live connection |

### 4.6 Deployment

- Vercel team `hemant-defe`: web project `wekan-agentkit`, API project `wekan-agentkit-api`. Deploy commands are in `CLAUDE.md` → Deploy.
- Migrations run from the CLI (`cd backend && npx tsx --env-file=.env scripts/migrate.ts --prod`; `npm run db:migrate -- --prod` from the root drops the flag), never on cold start. Production migrations 0002–0005 were applied on 2026-12-08 after a `pg_dump` backup; Phase 2b (2026-12-09) needed none.
- CI (`.github/workflows/ci.yml`): typecheck, build, domain and frontend unit tests, backend tests on `agentkit_ci`, signed-out e2e. Nightly AI evaluation (`ai-eval.yml`) runs only when the repo has the `OPENROUTER_API_KEY` secret and the `AI_MODEL` variable.
- Secrets live only in `backend/.env` (gitignored) and Vercel. `backend/.env.example` lists the names.

---

## 5. Shout if you disagree: decisions we made

These are in the code today. Each is cheap to change now and expensive later. "D" numbers refer to the decision log in `docs/screens_and_routes/README.md`; "M" numbers to milestone files in the same folder.

### 5.1 Product

| # | Decision | Why | Behaviour in the app |
|---|---|---|---|
| D1 | Name: **WeKan AI Studios**, v34 logo | Matches your roadmap | One constant, `frontend/src/brand.ts` |
| D23 | Never name NitroStack/NitroCloud; one Studios bill | Your answer | No supplier name in any screen; no "NitroStack customers" logo reel |
| D13 | Anonymous onboarding unchanged: no "email me this", no reminders | Your answer (2026-12-07) | Drafts last 30 days in the same browser |
| D14 | Agencies fully isolated; homepage read cache shared; same inputs give the same opportunities | Your answer | No cross-agency visibility; no artificial randomness |
| D15 | Each branch is a separate client: same client = same site **and** same name | Your answer | Same site + other name = new client with a hint |
| D16, D28 | Client-facing demos carry only the client's branding; the agency's name appears on the proposal brief and in the share page header | Your answers | "Prepared by <agency>"; "Interactive demo for <client> · from <agency>" |
| D18 | Prototype v34 is the target; proposals and recorded approval are in scope | Your roadmap | Four stages; "Client said yes" is gone |
| Q-V4, M35-1 | Path B sample = v34's medical-supply scenario under the fictional name "Sample business" (`sample-business.example`), labelled, never saved. Star Health and Medline are real companies, so they're out | No real companies in sample data | Saving the sample creates only the workspace |
| M35-2 | "Try a sample business" sits under the website box | The prototype's top-bar utilities don't exist in the product | Start screen and Add client |
| M35-7 | The try-it Experience stays scripted (as in v34) | Deterministic finish lines; no journey needs a live model | Live model conversation not built |
| Q-V6, M39-2 | Single-owner workspaces; Settings has 5 tabs (no Team, no Notifications) | Team changes access checks on every route | Profile, Agency, Branding, Commercial defaults, Security |
| D29 | No agency notifications at launch | Your answer | Spending alerts only logged on the server |
| D27 | No Studios prices yet; token usage recorded per call from day one | Usage history must exist before prices | `ai_calls` ledger; Earnings shows illustrative figures |
| M37-3 | Hosting/AI figures shown as "WeKan AI Studios rates, illustrative, checked 2 Dec 2026" | Same numbers as before, honestly labelled | `rates` table ready but empty |
| Q-V9 | Brief = Markdown + browser print-to-PDF; walkthrough = recorded video; assets frozen once shared | Server-side PDF on Vercel hits size and time limits | No server PDF |
| Out of scope | Studios never emails or messages the client; no contracts, e-signature, CRM, payments, client portal or client-side approval | Your product scope §5 | The agency records the client's decision |
| M33 | Decisions are append-only (a correction is a new decision, not an edit) | Audit trail for approvals | DB trigger refuses updates |
| M36-3, D32 | Discovery is rule-based by default; the AI suggestions (ranking, requirements, capabilities, scope wording) show only in `AI_MODE=full` (M42), as suggestions accepted one at a time | v34 has none there; the owner chose to build them behind a switch | Wired, off in production (`partial`) |
| M38-2, A4-3 | Client connections are sandbox only (labelled) until real hosting exists; live connections will open only after approval | Nothing real to connect yet | "Authorize" is simulated |
| M38-3 | Old `/solutions/:id/...` links redirect to the project | Bookmarks and Billing links keep working | Redirect in `SolutionRoute.tsx` |
| M38-4 | One server action per solution at a time; double clicks are ignored | A double click built seven times in testing | `serverFor` in `v34/Deliver.tsx` |
| M39-1 | "Discard the update" restores live config and model and logs it | v34 had no explicit discard | `discardUpdate` in `model.ts` |
| M39-4 | Branding colour is saved but not applied anywhere | Same as v34; client pages keep the client's colours | Field only |
| M39-5 | Starting a project from a client page keeps that page's capabilities, estimate and problem | Otherwise the agency's edits are lost | `POST /api/projects` with `seed` |
| v34 diffs | Left out: prototype menu, demo workspace, "Fill demo data" (now "Suggest a message"), failure injection ("Simulate a timeout") | Developer tools; no sample data in production | Not present |

### 5.2 Technical

| # | Decision | Why | Behaviour |
|---|---|---|---|
| D2–D5 | React/Vite frontend, Fastify/Drizzle backend, our own Google OAuth and sessions (no NitroCloud login) | Port prototype screens directly; no dependency on NitroCloud auth | httpOnly session cookie + `sessions` row |
| D6, D11 | Our own databases (`agentkit`, `agentkit_dev`, `agentkit_test`) on persona-ai's Neon endpoint; persona's data never touched | Reuse the account safely | Server refuses other DB names |
| D7 | One origin: web rewrites `/api/*` to the API | `vercel.app` is a public suffix, so cross-site cookies would be blocked | First-party cookies |
| D8 | Share links are stateless and unsigned (`/share/:templateId?n=&h=&k=&c=&a=&by=`) | No backend write needed | Anyone can edit the URL; no prices are in it (see §6) |
| M33-1 | `projects` added **beside** `work`, not a rename | v34 has both records (a project holds its solution) | `work` = the solution and release engine |
| D19 | LLM proposes, domain decides | Prices, gates and approvals must be deterministic | See §4.2 |
| Q-V3, M34-3 | Anonymous visitors get the rule-based fallback. Caps: 3 calls per anonymous session, 20 per IP per day, $5/day for all anonymous use, $20/month per workspace (alerts at 50/80/100%, fallback at the cap) | Platform pays for anonymous calls | All env-configurable; a cap never shows an error |
| M34-1, D25 | Model `anthropic/claude-haiku-5.5`; tests use a fake provider; free models only for public text locally | Cheapest model that passed the evaluation (~$0.0003 per homepage) | Changing model requires re-running the evaluation |
| M34-4 | Model before sign-in stays **off** in production (`AI_ANON_ENABLED` unset), although the evaluation passed | It's a cost decision for you | See §6 Q4 |
| D30, M19 | Real deploys will use NitroCloud's Studio API (as persona-ai did): create app → presigned ZIP upload → confirm → poll | Reuses a working integration | Not built; waiting on access |
| D31 | CEO preview (for Pablo) dropped | Owner decision | Preview code inert while `PREVIEW_EMAILS` is unset |
| D32 | `AI_MODE` switch (rules / partial / full); in `full`, AI output that changes scope or the proposal is a suggestion accepted one at a time | Owner decision, 2026-12-09 (answers §6 Q6) | Production stays `partial`; see §2.7 |

---

## 6. Open questions and recommended answers

Ordered by impact. Each has our recommendation and what it changes.

| # | Question | Recommendation | Why | Alternatives | Impact |
|---|---|---|---|---|---|
| Q1 | ~~**The 10-template catalogue (D26).**~~ **Done (Phase 2b, PR #7, live 2026-12-09).** The ten templates are built as data in the domain with a completeness test each; every guided walkthrough reaches its finish line in the browser. The choices we made where the PDF was silent are in the M44–M47 files (“Decided here”), with questions for you. | Answer the Phase 2b questions (packs sold alone, Read-only SaaS App gating, value assumptions, per-client hours, which approvals can be switched off, the mapping of old solutions). | The PDF doesn't decide these. | – | Small data changes in `catalogue.ts` / `desks.ts`. |
| Q2 | **Studios prices** for hosting and AI usage (D23, D27): per app or per workspace, USD, markup? | Until you set them: keep the illustrative, labelled figures (current behaviour). Set prices after ~4 weeks of `ai_calls` data. | Prices should come from measured cost. | Hide the hosting/AI lines until real prices exist. | Changes Economics, the estimate and the brief; the `rates` table is ready. |
| Q3 | **Real hosting access (NitroCloud).** We need a Studios-owned production organisation, an `nsk_live_` API key and an app cap above 3 (one app per Production solution). | You ask the NitroStack team for these three things. | The key we have is a copied user session token for an unknown environment. | Git-based deploys through NitroStack's GitHub App. | Blocks every real deploy (Phase 3). Until then, deploy stays simulated and labelled. |
| Q4 | **AI before sign-in.** The evaluation passed on 2026-12-08 (95.8% well-formed, every kept quote exact, $0.007 for 24 sites) and again on 2026-12-09 (100% well-formed, every kept quote exact, $0.007 for 25 sites). Switch it on for anonymous visitors? | **Yes, with the current caps** ($5/day total, 3 calls per visitor, 20 per IP). | Findings matter most on the first screen; worst-case cost is capped. | Keep off until launch traffic is known. | One env var (`AI_ANON_ENABLED=1`); production already has `AI_EVAL_PASSED=1`. |
| Q5 | ~~**AI label on findings.**~~ **Done (M41 A1, 2026-12-09).** AI-written findings now show "Summarised by AI from the homepage" next to their source, in onboarding, Discovery and "Why this solution". Editing one replaces the label with "Edited by you" / "Corrected by you". | Shout if you'd rather have no label. | Honesty labels are a product rule. | No label (quotes are verbatim anyway). | Done. |
| Q6 | **AI suggestions in Discovery.** **The owner decided (D32, 2026-12-09):** built behind `AI_MODE`. `full` shows AI ordering of solutions, requirements from notes, capabilities worth adding, clearer scope wording, a suggested proposal intro and revision areas, each a labelled suggestion the agency accepts one at a time (M42); AI summaries on Home, Operations and Billing follow (M43). Production switched to `full` on 2026-12-09 (owner's call). | Tell us if you'd want any of these off in production. | Your recommendation (labelled chips, accepted one by one) is how it's built. | Keep `partial` in production for the first release. | One env change (`AI_MODE=full`) and a redeploy of the API. |
| Q7 | **Live solution after a scope change post-approval.** | Keep serving the approved version (current behaviour) **and** add a "needs re-approval" row on Home. | The client keeps a working service; the agency sees the gap. | Only one of the two. | Small Home change. |
| Q8 | **Share link integrity.** Share links are unsigned URL parameters. | Sign them (HMAC) before anything price-related goes into a link. Today they carry no prices, so it's low risk. | Prevents edited links. | Store links server-side (tracked, revocable). | Backend + share page. |
| Q9 | **Settings:** show Team as "Coming soon"? Use the brand colour anywhere? | No Team tab until members exist; keep the brand colour unused until there's an agency-branded page. | Don't advertise what isn't built. | Show "Coming soon". | Cosmetic. |
| Q10 | **Live model in the interactive demo** (M37-5). | Not for this release. | The scripted sandbox is deterministic and validates finish lines. | Behind a flag for selected workspaces. | Cost and quality risk. |
| Q11 | **Branch protection.** The repo is now public, so GitHub branch protection is free (TD-Q5 updated in M41). | Turn it on for `master`: require CI and one review. | CI is advisory today. | – | Owner action, 2 minutes. |
| Q12 | **Google Drive verification** (for the Drive integration later). | Start Google's restricted-scope review now. | It takes weeks; starting costs nothing. | Wait until Phase 3. | Owner action. |
| Q13 | **Decision corrections.** Decisions are append-only. Should a typo in the evidence be editable? | No. Record a new decision. | Audit trail. | Allow edits within 10 minutes. | None if kept. |

---

## 7. What's real, partial, simulated and pending

### 7.1 Fully implemented (real)

Google sign-in and sessions; anonymous drafts; workspace isolation; homepage reading with guards and cache; findings (rule-based for anonymous users, AI for signed-in users, labelled as AI); the `AI_MODE` switch and the six AI suggestions (behind `full`); evidence-ranked opportunities; Discovery with scope fingerprint; economics formula; versioned, frozen proposals; append-only decisions and server-recorded agreement; revisions; the Production gate (tests + review + current approval); billing rule (verified Production only); Settings; client import/export; AI ledger and caps; accessibility and keyboard checks; CI; production deploy on Vercel.

### 7.2 Partially implemented

| Item | What's missing |
|---|---|
| AI layer | Production runs `AI_MODE=full` (since 2026-12-09): findings plus the six suggestions. The Add client intake read still uses the rule-based findings (§8 #13); the new summaries are M43. No usage screen (API only). |
| Proposal assets | ~~The interactive experience link opened the v18-era demo~~ Fixed in Phase 2b (§8 #3): Share, Templates and the client page use v34's experience; walkthroughs re-recorded from it. |
| Studios rates | Figures are illustrative; `rates` table empty. |
| Clean-up of v18 code | Done in Phase 2b: `v18.ts`, the v18 demo screens and `POST /api/work` are deleted (TD-V1, TD-V9). |
| M40 acceptance | 29 of v34's 35 browser journeys covered, 4 not applicable, 2 partly covered (32 illustration motion, 33 guided takeover/reduced motion). Journey 31 is covered for the ten desks since Phase 2b. |
| Releases data model | Releases, usage and incidents live in `work.data` jsonb; they need their own tables before real deploys (TD-P3). |

### 7.3 Simulated on purpose (labelled in the app)

- The interactive demo, execution canvas and sandbox playground (sample data).
- Client system connections ("Authorize" is simulated; logos never imply a live connection).
- Build output, deploy pipeline, post-deploy verification.
- Operations data (health, usage, incidents) coming from the simulated release.
- Billing "actual" revenue is computed, not invoiced.

### 7.4 Pending (not built)

| Item | Blocked by / plan |
|---|---|
| ~~10-template catalogue (D26)~~ | Done 2026-12-09 (Phase 2b); open choices are questions in M44–M47 |
| Real deploy to hosting (M18 runtime, M19 deploy) | NitroCloud access (§6 Q3) |
| Real integrations (Calendar, Drive, email, others) | Phase 3 (M20, M24, M25); Drive needs Google verification |
| Real usage and health metrics (M21) | Real deploys |
| Knowledge ingestion, multi-page crawl, PDF/binary file reading (M23) | Phase 3 |
| Invoicing / payments (M26) | Studios prices |
| Team members and roles | Separate milestone after this release |
| Agency notifications | Not at launch (D29) |

---

## 8. Where the code differs from the plan

Found while checking the code for this document (2026-12-09). **M41 Phase A** (PR #3) closed the rows marked "Fixed in M41", and **Phase 2b** (PR #7) closed #3; the rest are deliberate or wait for your answers (see [M41](screens_and_routes/M41-review-gaps.md)).

| Status after M41 Phase A and Phase 2b | Rows |
|---|---|
| Fixed in M41 | #1, #2, #4, #5, #6, #7, #10 (doc; the setting itself is the owner's), #11, #12 |
| Fixed in Phase 2b (PR #7) | #3 |
| Open | #13 |
| Deliberate, no action | #8, #9 |

| # | Plan or doc says | Code does | Severity |
|---|---|---|---|
| 1 | M34-5: AI findings are labelled "Summarised by AI from the homepage" | The backend marks them `by: 'ai'`, but no screen reads that field. They show source "Homepage" with no AI label | **Fixed in M41** (A1): `frontend/src/v34/aiLabel.ts`, used by `Onboarding.tsx`, `Discover.tsx`, `Explore.tsx`; tests in `frontend/src/app/__tests__/aiLabel.test.tsx` |
| 2 | M34 lists eight AI tasks used across the product | One task (website findings) is used; six are built and tested but not called; the demo conversation task wasn't built | **Fixed in M41** (A4): M34 now says only website findings are used and the rest wait for §6 Q6. The behaviour is deliberate (M36-3) |
| 3 | M37: the proposal's interactive experience is v34's experience | The share page, the Templates page and the client detail page's opportunity panel (`screens/workspace/Clients.tsx` → `screens/Opportunity.tsx`) use the older v18 demo component (`frontend/src/screens/Demo.tsx`); walkthrough videos were recorded from it (M35-6) | **Fixed in Phase 2b** (M45, PR #7): Share, Templates and the client page's opportunity panel use v34's experience; `screens/Demo.tsx`, `screens/Opportunity.tsx` deleted; walkthroughs re-recorded (M48) |
| 4 | Tracker table (`docs/screens_and_routes/README.md`) lists M40 "Not started" and M32–M39 "Done locally" | All merged to `master` and live since 2026-12-08 (PR #1, merge `d18280f`); M40 is in progress. The "Current pointer" line in the same file is correct | **Fixed in M41** (A2): M32–M39 Done, M40 and M41 In progress |
| 5 | `CLAUDE.md` "Where the code is": screens are still v18 | Screens are v34 (`frontend/src/v34/`); only Templates, Share and the client detail page still use v18 helpers | **Fixed in M41** (A3) |
| 6 | `03-feature-inventory.md` §4a: V5–V13 show milestone numbers, not done | Built and live | **Fixed in M41** (A2): V5–V13 ✅ with their milestone |
| 7 | M33: production migration unchecked | Applied 2026-12-08 (`pg_dump` backup, 0002–0005, backfill 0 left) | **Fixed in M41** (A2): ticked in M33 |
| 8 | M33 plan: rename `work` → `projects` | `projects` added beside `work` (M33-1) | None: deliberate |
| 9 | M39: Settings with six tabs | Five tabs (Team and Notifications both out) | None: deliberate (M39-2) |
| 10 | Tech-debt TD-Q5: branch protection needs GitHub Pro | The repo is public now, so it's free | **Doc fixed in M41** (A5). Owner action still open: require CI on `master` (§6 Q11) |
| 11 | Last CI run on `master` (merge of PR #2, docs only) | **Cancelled**, not failed. The previous `master` run (PR #1 merge, all code) passed | **Fixed in M41** (A6): the PR #3 merge run on `master` (`e2ba127`) is green: check, backend, e2e ([run](https://github.com/hemantj-cloud/wekan-agentkit/actions/runs/48150522979), attempt 2; attempt 1 was cancelled by the shared test-database queue, TD-Q8) |
| 12 | Tracker README links `docs/phase2.md` | File doesn't exist (TD-Q7) | **Fixed in M41** (A2): the link points to M17 and the tech-debt list |
| 13 | §3 said website interpretation runs on "both site reads" | Found in M41 while checking the AI label: the model runs on the onboarding read (`server.ts:195`) and a client's re-read (`routes/clients.ts:163`), but not on the Add client intake read (`POST /api/clients/intake/site-read`), which gets rule-based findings | Low: a signed-in agency adding a client gets the older findings. A one-line change; not in Phase A, so it waits for your OK |

---

## 9. GitHub repository

**https://github.com/hemantj-cloud/wekan-agentkit** (public, default branch `master`; verified 2026-12-09)

- The v34 rebuild is merged: PR #1 (`d18280f`, "v34 rebuild: projects, proposals, implementation and operations (M32–M40)") and PR #2 (`aa15aca`, docs).
- M41 Phase A (the AI label and the doc fixes from §8): PR #3, merged as `e2ba127` and deployed to the web app on 2026-12-09; production e2e 45/45. Release notes: PR #4.
- M42 (the `AI_MODE` switch and the six AI suggestions): PR #5, merged as `c5c92dc` and deployed (API and web) on 2026-12-09. Production runs `partial` (`GET /api/ai/mode` → findings only); production e2e 45/45. Switching to `full` is one env var (`AI_MODE=full` in the API project) and an API redeploy.
- 2026-12-09, later: production switched to `AI_MODE=full` (owner's call): env var added to the API project, API redeployed from `master` (`f7f2cc1`), `GET /api/ai/mode` → `full` with all seven tasks, production e2e 46/46. To go back: remove the variable (or set `partial`) and redeploy the API.
- Phase 2b, the Agency Kit catalogue (M44–M48): PR #7, merged as `017bcd7` on 2026-12-09. CI: the `push` run on the PR head `28779c7` is green (check, backend, e2e); the `pull_request` run's backend job was cancelled by the shared test-database queue (TD-Q8), not failed. Production run: `pg_dump` backup, no new migrations, template backfill (1 solution `briefing → database-connector`, 45 drafts; 0 left), API and web deployed, production e2e **46/46** (the third run; two earlier runs stalled at the sample business's first step, TD-Q6), `/api/ai/mode` → `partial`. Docs: PR #8, and an accuracy pass of this file against `master`: PR #9 (`71c436d`). The questions for you are also tracked in `docs/qna/open-business-questions.md` § Q-P2b.
- The v34 prototype this follows: https://github.com/abhishekd-afk/wekan-ai-studios at `4a03724`.

---

## 10. Instructions for the reviewing coding agent

You are reviewing **WeKan AI Studios** (repo name AgentKit). Your job: check that this document's claims match the code, and report anything that doesn't. Treat the code as the source of truth.

### 10.1 Read first (in this order)

1. `CLAUDE.md` (repo root): commands, layout, product invariants, design rules. Its "Where the code is" paragraph was brought up to date in M41 (§8 #5).
2. `docs/screens_and_routes/README.md`: decision log (D1–D32) and tracker (status table updated through Phase 2b, M44–M48).
3. `docs/v34/00-scope-change.md`: plan and the deliberate differences from v34 (§3b).
4. `docs/v34/m40-journey-map.md`: v34's browser journeys mapped to our tests.
5. `docs/tech-debt.md`: known shortcuts.
6. `docs/screens_and_routes/01-route-map.md` and `02-api-contract.md`.

### 10.2 Code map

| Area | Entry point | What to look at |
|---|---|---|
| Product rules | `packages/domain/src/index.ts` | `model.ts` (projects, fingerprints, `approved`, `agreementStale`, `deployable`, `runBuild`, `runTests`, `verifyRelease`, `discardUpdate`, `findClient`), `scope.ts`, `proposal.ts` (`generateProposal`), `revision.ts` (`applyRevision`, `implementationLocked`), `pricing.ts` (`economics`, `published`), `billing.ts`, `discovery.ts` (`evidenceFor`, `rank`), `intake.ts` (`openQuestions`), `catalogue.ts` |
| API schemas | `packages/domain/src/api/schemas.ts` | zod request/response shapes |
| Server | `backend/src/server.ts` (`buildServer`) | auth, onboarding routes; registers `routes/*.ts` |
| Vercel entry | `backend/src/vercel.ts`; local: `backend/src/index.ts` | |
| Gates | `backend/src/routes/work.ts` | `NOT_DEPLOYABLE`, `NOT_APPROVED`, `NOT_REVIEWED`, `NOT_LIVE` |
| Project sync | `backend/src/services/projectSync.ts`, `routes/projects.ts` | `ONE_SOLUTION`, `NOT_SHARED`, server-recorded agreement |
| Storage | `backend/src/services/workspace.ts`, `backend/src/db/schema.ts`, `backend/src/db/migrations/0003_projects.sql` (triggers) | |
| AI | `backend/src/ai/{provider,tasks,service,interpret,modes}.ts`, `backend/src/config/env.ts` | `AI_MODE`, caps, fallbacks, production guard on `AI_ANON_ENABLED` |
| Site reader | `backend/src/services/siteReader.ts`, `siteCache.ts` | SSRF/DNS guards |
| Sample business | `backend/src/services/sample.ts` | never written to the DB |
| Frontend router | `frontend/src/app/App.tsx` | all routes |
| Screens | `frontend/src/v34/*` (onboarding, Discover, Sell, Deliver, Solution, Live, RevisionPage, Experience), `frontend/src/screens/workspace/*`, `frontend/src/screens/project/Project.tsx` | |
| Share page | `frontend/src/app/SharePage.tsx` | v34's `Demo` (fixed in Phase 2b, §8 #3); a retired id opens its replacement |
| Templates (Phase 2b) | `packages/domain/src/catalogue.ts`, `desks.ts`, `legacy.ts`; `backend/scripts/backfill-templates.ts` | the ten templates, their desks and approval gates, the retired-id map and backfill |
| AI label | `frontend/src/v34/aiLabel.ts` | `byAI`, `AI_LABEL`; used by `Onboarding.tsx`, `Discover.tsx`, `Explore.tsx` |
| AI modes and suggestions (M42) | `backend/src/ai/modes.ts`, `backend/src/routes/projectAi.ts`, `frontend/src/v34/Ai.tsx` | `enabledTasks`, the mode check in `aiService` (`blocked`), `useProjectAi`, `AiSuggestions`; used by `Discover.tsx`, `Sell.tsx`, `RevisionPage.tsx` |

### 10.3 Setup

Requirements: Node 20+, Chrome (for e2e), and a Postgres you control. The server only accepts databases named `agentkit_dev`, `agentkit_test` or `agentkit_ci` locally, so create those names (any Postgres works; it uses the plain `pg` driver).

```bash
git clone https://github.com/hemantj-cloud/wekan-agentkit.git && cd wekan-agentkit
npm install
cp backend/.env.example backend/.env
# Fill in: DATABASE_URL (…/agentkit_dev), TEST_DATABASE_URL (…/agentkit_test),
# SESSION_SECRET (32+ random chars), GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (your own OAuth client),
# GOOGLE_REDIRECT_URI=http://localhost:5180/api/auth/google/callback, PUBLIC_APP_URL=http://localhost:5180
# Leave OPENROUTER_API_KEY / AI_MODEL empty: every AI task uses its rule-based fallback.
npm run db:migrate                                                  # agentkit_dev
cd backend && npx tsx --env-file=.env scripts/migrate.ts --test && cd ..   # agentkit_test
npm run dev                                                         # API :3100, web :5180
```

No secrets are in the repo. Without Google credentials you can still run everything except real sign-in: `cd backend && npx tsx --env-file=.env scripts/dev-session.ts` prints a signed-in `SID=…` for the local dev DB.

### 10.4 Validation steps

```bash
npm run typecheck                              # all three workspaces
npm test -w packages/domain                    # expect 204 passed (2026-12-09, Phase 2b)
npm test -w frontend                           # expect 31 passed
npm test -w backend                            # needs TEST_DATABASE_URL; 105 expected (101 on agentkit_test + 4 pure AI tests in aiKit.test.ts), 2026-12-09
npm run build
cd frontend && node tests/e2e.mjs              # signed-out e2e (onboarding, guard, share)
cd frontend && BASE=https://wekan-agentkit.vercel.app node tests/e2e.mjs   # against production
```

Re-run on 2026-12-09 while writing this: typecheck passed, domain 183/183, frontend 18/18, backend 93/93 (17 files; about 19 minutes because Neon is slow from our machine). Re-run on 2026-12-09 after M41 Phase A: typecheck passed, domain 183/183, frontend 25/25, backend 93/93, signed-out e2e 45/45, axe on every route at both viewports clean, keyboard pass 23/23. Re-run on 2026-12-09 for M42: typecheck passed, domain 183/183, frontend 31/31, backend 102/102 (19 files), signed-out e2e 45/45 locally and in production, full signed-in e2e (`E2E_SIGNIN=1`, local) 189/189; the AI suggestions checked in a browser with the real model in `full` at both viewports (axe clean, no overflow, keyboard accept). Re-run on 2026-12-09 for Phase 2b: typecheck passed, domain 204/204, frontend 31/31, backend 101/101 plus the 4 new AI tests (run separately; the CI push run on the PR head ran the whole backend suite green), full signed-in e2e (`E2E_SIGNIN=1`, local, on `master`) 201/201 including the ten template walkthroughs reaching their finish lines, `shots --all` 62 screenshots with no overflow and axe clean, keyboard pass green; production e2e 46/46. The full signed-in e2e (169/169 on 2026-12-08) needs `E2E_SIGNIN=1` and the local test helper (`backend/scripts/e2e-signin.ts`).

### 10.5 Claims to verify (suggested checklist)

| Claim (section) | How to check |
|---|---|
| Production needs tests + review + current approval (§2.4) | `backend/test/deploy.test.ts` "Production needs the current approval and a reviewed build"; `routes/work.ts` |
| Shared proposal versions and decisions can't change (§2.3) | `0003_projects.sql` triggers; `backend/test/projects.test.ts`, `projectSync.test.ts` |
| Agreement recorded by the server, browser copy ignored (§2.3) | `services/projectSync.ts` |
| Price edit keeps the scope fingerprint; capability change resets confirmation (§2.2) | `backend/test/projectSync.test.ts` |
| Revision is atomic (§2.3) | `packages/domain/test/v34-revision.test.ts` (injected failure applies nothing) |
| One solution per project (§2.2) | `ONE_SOLUTION` in `projectSync.ts` |
| Billing counts only verified Production (§2.6) | `packages/domain/src/billing.ts`, `backend/test/billing.test.ts` |
| Cross-workspace access returns 404 (§3) | `backend/test/projects.test.ts`, `clients.test.ts`, `workspace.test.ts` |
| Website findings run on two reads only (§3, §8 #13) | `grep -rn "interpret(" backend/src` finds the definition in `ai/interpret.ts` plus two callers, `server.ts` (onboarding read) and `routes/clients.ts` (a client's re-read), not the intake read |
| Which AI features may call the model is decided in one place (§2.7) | `grep -rn "enabledTasks" backend/src`: defined in `ai/modes.ts`, checked in `ai/service.ts`, reported by `routes/ai.ts`; `grep -rln "ai/tasks" backend/src` outside `ai/` finds only `routes/projectAi.ts`; `backend/test/aiModes.test.ts` (rules = no provider call for any task) |
| AI suggestions are only suggestions (§2.7) | `routes/projectAi.ts` doesn't write (`grep -n "mutate\|insert" backend/src/routes/projectAi.ts` finds nothing); `frontend/src/app/__tests__/aiSuggestions.test.tsx` (accept adds, dismiss hides, partial mode asks nothing); `backend/test/projectAi.test.ts` |
| Production runs `full` (§2.7) | `curl https://wekan-agentkit.vercel.app/api/ai/mode` → `"mode":"full"` with seven tasks |
| AI findings carry the AI label (§2.1, §8 #1) | `grep -rn "by === 'ai'" frontend/src` finds `byAI` in `v34/aiLabel.ts`; `grep -rn "byAI" frontend/src/v34` shows it used in `Onboarding.tsx`, `Discover.tsx`, `Explore.tsx`; `npx vitest run src/app/__tests__/aiLabel.test.tsx` (in `frontend/`) |
| Model never sets prices or gates (§4.2) | `ai/tasks.ts` rule checks; `economics()` and gates take no AI input |
| Anonymous AI refused in production unless evaluated (§5.2) | `backend/src/config/env.ts`, `backend/test/aiEnv.test.ts` |
| Sample business never saved (§2.1) | `services/sample.ts`, `backend/test/onboarding.test.ts` |
| No NitroStack/NitroCloud in user-facing text (§1) | `grep -rni nitro frontend/src packages/domain/src` (only a source comment in `pricing.ts`) |
| No real deploy or email code (§4.5) | `grep -rniE "nitrocloud|mailersend" backend/src` finds env names only |
| Share/Templates/client page use v34's demo (§8 #3, fixed) | `grep -rln "screens/Demo" frontend/src` finds nothing; `ls frontend/src/screens/Demo.tsx` fails |
| Ten Agency Kit templates in the catalogue (§3) | `packages/domain/src/catalogue.ts` (`templateIds`), `packages/domain/test/kit.test.ts` |
| Retired ids still open, new writes refuse them (§3) | `legacyTemplateIds` in `catalogue.ts`; `backend/test/clients.test.ts` (`templateId: 'knowledge'` → 400) |

### 10.6 What to report back

For each mismatch: the claim, the file and line, what the code actually does, and whether it's a bug, a doc error or a product question. We'd especially like a second opinion on the Phase 2b choices (M44–M47 “Decided here”) and §8 #13.
