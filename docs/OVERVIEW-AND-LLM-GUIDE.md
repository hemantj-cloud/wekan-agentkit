# WeKan AI Studios (`agentkit`) — Functionality, LLM Calls & Route Guide

This document summarizes the current `agentkit` codebase (v34 + Agency Kit): what the product does, all 9 LLM tasks and their guardrails, the practical value they provide, and the complete frontend and backend route map.

---

## 1. What `agentkit` (WeKan AI Studios) Does — in Simple Terms

`agentkit` is a **sales-to-delivery workbench for digital agencies** selling AI assistants built from a catalogue of **10 Agency Kit templates** (`packages/domain/src/catalogue.ts`):

1. **Database Connector** (`database-connector`)
2. **API Connector** (`api-connector`)
3. **Approved Actions pack** (`approved-actions`)
4. **SaaS App Starter** (`saas-app`)
5. **Read-only SaaS App** (`saas-readonly`)
6. **Insurance Servicing Desk** (`insurance-servicing`)
7. **Insurance Carrier Connector pack** (`insurance-carrier`)
8. **Operations Desk** (`ops-desk`)
9. **Quote and Proposal Desk** (`quote-desk`)
10. **Legal Intake-to-Matter Desk** (`legal-intake`)

Each client project moves through **4 stages**:

- **Discovery (`discover`)**: Reads the client's public website (homepage plus up to 4 subpages via the SSRF-guarded `backend/src/services/siteReader.ts`), ranks matching solutions strictly from evidence ("no evidence, no recommendation"), provides an interactive demo and sandbox playground, and locks in requirements and confirmed scope (`scopeFingerprint`).
- **Proposal (`sell`)**: Computes pricing, hours, and agency margins; produces a versioned proposal (frozen once shared); records the client's decision (`approved`, `partial`, `changes`, `declined`, `postponed`) with evidence; and runs a guided revision flow that creates the next proposal version.
- **Implementation (`deliver`)**: Unlocks only after client approval (`implementationLocked`). Handles setup/access, build checks, configuration-fingerprinted tests (all critical tests must pass before Deploy unlocks), review, staged deployments (`development` → `staging` → `production`), and verification.
- **Operations (`live`)**: Tracks live solution health, analytics, deployment versions, monitoring/incidents, configuration, access/permissions, AI usage, and billing (only verified live releases are billed).

### Real vs. Simulated Today

| Layer | Current Status | Where in Code |
|---|---|---|
| Authentication & Sessions | **Real** (Google OAuth + Postgres sessions) | `backend/src/auth/google.ts`, `backend/src/auth/session.ts` |
| Persistence | **Real** (Neon Postgres via Drizzle ORM) | `backend/src/db/schema.ts`, `backend/src/db/client.ts` |
| Website Reading | **Real** (multi-page fetch, DNS/IP SSRF guard, cache) | `backend/src/services/siteReader.ts`, `backend/src/services/siteCache.ts` |
| Proposals, Revisions & Billing | **Real** (versioned snapshots, decisions, expenses) | `packages/domain/src/proposal.ts`, `revision.ts`, `billing.ts` |
| LLM Layer (9 tasks) | **Real** (OpenRouter JSON completions; fake in tests) | `backend/src/ai/service.ts`, `provider.ts`, `tasks.ts` |
| Sandbox Connections, Builds, Tests & Deploys | **Simulated** (deterministic domain state machines awaiting Phase 3 NitroCloud/connector integration) | `backend/src/routes/work.ts`, `packages/domain/src/desks.ts`, `conversation.ts` |

---

## 2. Every LLM Call in the Codebase (9 Tasks Total)

All model calls pass through a single gateway in `backend/src/ai/service.ts` calling OpenRouter (`backend/src/ai/provider.ts`) with `temperature: 0.2`, `response_format: { type: 'json_object' }`, `reasoning: { enabled: false }`, a 20-second timeout, and 1 automatic retry. Automated tests use `fakeProvider` with recorded outputs so no network calls or spend occur in CI.

Every task is defined in `backend/src/ai/tasks.ts`:

| # | Task ID (`feature`) | Private / Max Tokens | Triggered By (Backend Routes) | What the LLM Does | Strict Rule Check & Repair | Deterministic Fallback |
|---|---|---|---|---|---|---|
| 1 | `findings` (`website-interpretation`) | Public (`private: false`), `700` | `POST /api/onboarding/site-read`, `POST /api/clients/intake/site-read`, `POST /api/clients/:id/site-read` (via `backend/src/ai/interpret.ts`) | Summarizes up to 3 business findings from homepage + up to 4 subpages | Drops any finding whose quote is not **verbatim** on the site or adds a number not on the page (`repair`); maps quote to source page URL | `[]` (domain rule-based `findingsFor` applies) |
| 2 | `ranking` (`opportunity-ranking`) | Private (`private: true`), `300` | `POST /api/onboarding/ai/ranking`, `POST /api/clients/intake/ai/ranking`, `POST /api/projects/:id/ai/ranking` | Reorders already-matched solutions from most to least useful | Must return an **exact permutation** of `discover(facts)` template IDs (cannot add or omit solutions) | Domain evidence-score order |
| 3 | `requirements` (`requirement-discovery`) | Private (`private: true`), `700` | `POST /api/projects/:id/ai/requirements` | Extracts up to 10 requirements or constraints from agency notes, problem/process fields, and uploaded client files | Every item must include a **verbatim quote** found in the agency's notes | `[]` (manual requirement entry) |
| 4 | `configuration` (`solution-configuration`) | Private (`private: true`), `300` | `POST /api/onboarding/ai/configuration`, `POST /api/clients/intake/ai/configuration`, `POST /api/projects/:id/ai/configuration` | Recommends optional template capabilities matching known client evidence | Rejects any ID not in the template; `withCore` enforces all core capabilities remain enabled | `capabilitiesFor` default template rules |
| 5 | `scope-wording` (`scope-wording`) | Private (`private: true`), `1200` | `POST /api/projects/:id/ai/scope-wording` | Rewrites internal requirement lines into clear, client-friendly English | Must keep the exact line count and **identical sorted digits** on every line | Original requirement text unchanged |
| 6 | `brief-intro` (`sales-narrative`) | Private (`private: true`), `400` | `POST /api/projects/:id/ai/intro` | Writes a warm 2–3 sentence opening paragraph for the proposal | Rejects any digit (`\d`), currency symbol (`$€£¥`), or `%` | `defaultIntro(s, p)` |
| 7 | `revision-analysis` (`revision-analysis`) | Private (`private: true`), `200` | `POST /api/projects/:id/ai/revision` | Tags which proposal areas a client's change request touches | Strict Zod enum over the 10 allowed `Area` values (`capabilities`, `rules`, `systems`, `approval`, `pricing`, `volume`, `delivery`, `assistance`, `proposal`, `deliverables`) | `[]` (agency selects areas manually) |
| 8 | `chat-intent` (`demo-chat`) | Private (`private: true`), `60` | `POST /api/demo/ai/chat` (`backend/src/routes/demoAi.ts`) | Maps a free-typed demo chat message to one predefined desk action ID (or `"none"`); the conversation engine writes the reply | Must equal `"none"` or a valid action ID on that template's desk | `""` (keyword matching / starter prompts) |
| 9 | `advice` (`solution-advice`) | Private (`private: true`), `350` | `POST /api/demo/ai/ask` (`backend/src/routes/demoAi.ts`) | Answers agency "Explore further" questions in 1–3 sentences using only known template specs and enabled capabilities | Rejects currency symbols, any number not present in the input JSON, or prompt-internal leaks (`specification`, `app answer`, `soFar`) | `""` (deterministic spec answer) |

---

## 3. Built-in Controls & Guardrails

1. **Three-Level `AI_MODE` Switch (`backend/src/ai/modes.ts`)**:
   - `rules` — No LLM tasks run; 100% deterministic rules.
   - `partial` *(code default)* — Only `findings` calls the model.
   - `full` *(production setting)* — All 9 tasks are enabled.
   - Frontend screens check `GET /api/ai/mode` via `useAiFeature` (`frontend/src/v34/Ai.tsx`) and only show AI capabilities that are enabled for the visitor.

2. **Spending Caps, Usage Ledger & Alerts (`backend/src/ai/service.ts`, `backend/src/config/env.ts`, `backend/src/routes/ai.ts`)**:
   - Every invocation (model success, cache hit, fallback, or error) is logged in `ai_calls` with `task`, `feature`, `model`, `inputTokens`, `outputTokens`, `cachedTokens`, `costUsd`, `latencyMs`, `outcome`, and `reason`.
   - **Workspace monthly cap**: defaults to `$20/month` (`AI_WORKSPACE_MONTHLY_USD`), or `$200/month` (`AI_PREVIEW_MONTHLY_USD`) for emails listed in `PREVIEW_EMAILS`.
   - **Anonymous visitor caps**: off unless `AI_ANON_ENABLED=1` (and refused on Vercel production unless `AI_EVAL_PASSED=1`). Defaults: 3 calls per session (`AI_ANON_SESSION_CALLS`), 20 calls/IP/day (`AI_ANON_IP_DAILY_CALLS`), and `$5/day` total anonymous spend (`AI_ANON_DAILY_USD`).
   - **Alerts & reporting**: Threshold alerts at `50%`, `80%`, and `100%` of monthly budget are recorded in `ai_alerts` once per period; workspaces inspect spend via `GET /api/ai/usage`.

3. **Privacy & Shared Cache Isolation (`backend/src/ai/tasks.ts`, `service.ts`)**:
   - Only `findings` operates on public website text (`private: false`), so it is eligible for `:free` OpenRouter models and stored in `ai_cache`.
   - The other 8 tasks handle client/agency material (`private: true`), so `:free` models are blocked (`reason: 'free-model-private'`) and results never enter `ai_cache`.

4. **Human-in-the-Loop & Honesty Labels (`frontend/src/v34/Ai.tsx`, `frontend/src/v34/aiLabel.ts`)**:
   - Display-only outputs carry explicit provenance labels (`"Summarised by AI from the website"`, `"Ordered by AI from the evidence"`, `"Written by AI"`). If an agency edits a website finding, `editedBy` clears `by: 'ai'`.
   - Anything modifying scope or proposal copy renders inside `<AiSuggestions>` as an `"AI suggestion"` with per-item **Accept** / **Dismiss** buttons. Unaccepted AI output never persists and never reaches a client-facing share page.

---

## 4. What Effect & Value Do These LLM Calls Actually Provide?

The architecture follows a strict separation: **"the LLM only proposes; deterministic domain code decides."**

- **Faster, evidence-backed discovery (`findings`, `ranking`, `requirements`)**: Condenses multi-page websites and messy discovery notes into verified, source-linked findings and prioritized template matches in seconds—without letting the model hallucinate unsupported solutions or fabricated stats.
- **Cleaner client proposals (`scope-wording`, `brief-intro`)**: Polishes internal engineering/delivery notes into plain client English while strictly preserving every numeric figure and keeping guarantees/pricing under domain control.
- **Natural demos & faster scoping (`chat-intent`, `advice`, `configuration`, `revision-analysis`)**: Lets prospects type naturally in interactive desks instead of clicking only preset prompts, answers spec questions accurately without inventing prices or safeguards, pre-selects optional capabilities, and triages client revision feedback into the right proposal sections.
- **Zero-risk reliability**: Pricing, hours, margins, test verdicts, deployment gates, and role/access boundaries never depend on an LLM. If OpenRouter times out, errors out, violates a schema/rule check, or hits a budget cap, the app silently falls back to deterministic rules with no user-facing downtime.

---

## 5. Complete Route Reference

### 5A. Frontend UI Routes (`frontend/src/app/App.tsx`)

| Route Pattern | Screen / Component | Area & Notes |
|---|---|---|
| `/share/:templateId` | `SharePage` | Public shareable demo/template preview (`Shell publicPage`) |
| `/`, `/start`, `/start/:step` | `OnboardingRoute` → `Onboarding` | Initial onboarding funnel; `:step` ∈ `client`, `reading`, `extra`, `opportunities`, `save` |
| `/home` | `Home` | Agency workspace dashboard |
| `/clients` | `Clients` | Client list & CSV import/export |
| `/clients/add` | `AddClient` | Quick add client form |
| `/clients/new`, `/clients/new/:step` | `IntakeRoute` → `Onboarding` | Full-screen new client intake (`bare` layout without sidebar); same 5 draft steps |
| `/clients/:clientId` | `ClientDetail` | Client profile, website findings, projects & demos |
| `/projects` | `Projects` | All agency projects across stages |
| `/projects/new` | `NewProject` | Create a new project for a client |
| `/projects/:id`, `/projects/:id/:phase`, `/projects/:id/:phase/:step` | `ProjectRoute` → `Discover` / `Sell` / `Deliver` / `Live` | 4-phase project workspace (steps listed below) |
| `/templates` | `Templates` | 10 Agency Kit templates catalogue |
| `/templates/:templateId` | `TemplateDetail` | Single template walkthrough, interactive demo & spec |
| `/billing`, `/billing/:clientId` | `Billing`, `ClientBilling` | Agency billing (verified live releases) & expenses |
| `/settings`, `/settings/:tab`, `/account` | `Settings` | `/settings` & `/account` redirect to `/settings/profile`; `:tab` ∈ `profile`, `agency`, `branding`, `commercial`, `security` |
| `/help` | `Help` | Workspace documentation & help |
| `/solutions/:workId`, `/solutions/:workId/:stage` | `SolutionRoute` | Direct solution view; `/solutions` redirects to `/clients` |
| `*` | `NotFound` | Fallback 404 screen |

**Project Workspace Phases & Steps (`packages/domain/src/model.ts` → `phaseSteps`):**

| Phase (`:phase`) | Steps (`:step`) |
|---|---|
| `discover` | `client` · `questions` · `understanding` · `solutions` · `scope` |
| `sell` | `economics` · `proposal` · `approval` |
| `deliver` | `setup` · `build` · `test` · `review` · `deploy` · `verify` |
| `live` | `overview` · `analytics` · `versions` · `monitoring` · `configuration` · `access` · `usage` · `history` |

---

### 5B. Backend API Routes (`backend/src/server.ts` & `backend/src/routes/*.ts`)

> **CSRF & Rate Limiting:** All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-Requested-With: agentkit` and are rate-limited per session or IP (default `120` mutations/minute in Postgres).

#### Health & Cron (`backend/src/server.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/health` | Health check & Postgres connectivity (`SELECT 1`) | — |
| `GET` | `/api/cron/cleanup` | Daily Vercel Cron sweep for expired sessions, drafts & rate limits (`CRON_SECRET`) | — |

#### Authentication (`backend/src/server.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/auth/me` | Current user, workspace, and open onboarding draft summary | — |
| `GET` | `/api/auth/google/start` | Initiates Google OAuth PKCE/state flow | — |
| `GET` | `/api/auth/google/callback` | Exchanges Google OAuth code, rotates session cookie, redirects | — |
| `POST` | `/api/auth/logout` | Ends current user session (`204`) | — |

#### Onboarding & Demo AI (`backend/src/server.ts`, `routes/draftAi.ts`, `routes/demoAi.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/onboarding` | Fetch or create current session onboarding draft | — |
| `PUT` | `/api/onboarding` | Save draft updates and active time delta | — |
| `POST` | `/api/onboarding/restart` | Reset onboarding draft | — |
| `POST` | `/api/onboarding/site-read` | Crawl public website (cached) + interpret business findings | `findings` |
| `POST` | `/api/onboarding/ai/:feature` | Run draft AI (`:feature` ∈ `ranking`, `configuration`) | `ranking` / `configuration` |
| `POST` | `/api/demo/ai/:feature` | Interactive demo AI (`:feature` ∈ `chat`, `ask`) | `chat-intent` / `advice` |
| `POST` | `/api/onboarding/save` | Convert onboarding draft into signed-in workspace/client/project | — |

#### Workspace (`backend/src/routes/workspace.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/workspace` | Load signed-in workspace state DTO | — |
| `PATCH` | `/api/workspace` | Update workspace profile, agency settings, branding, commercial rates | — |
| `DELETE` | `/api/workspace` | Delete workspace | — |

#### Clients & Logged-in Intake (`backend/src/routes/clients.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/clients` | List workspace clients | — |
| `POST` | `/api/clients` | Create client | — |
| `POST` | `/api/clients/import` | Bulk import clients | — |
| `GET` | `/api/clients/export.csv` | Export clients as CSV | — |
| `GET` | `/api/clients/intake` | Get or create workspace-scoped client intake draft | — |
| `PUT` | `/api/clients/intake` | Update workspace client intake draft | — |
| `POST` | `/api/clients/intake/restart` | Reset workspace client intake draft | — |
| `POST` | `/api/clients/intake/site-read` | Crawl website + interpret findings for intake draft | `findings` |
| `POST` | `/api/clients/intake/ai/:feature` | Run draft AI on intake (`:feature` ∈ `ranking`, `configuration`) | `ranking` / `configuration` |
| `POST` | `/api/clients/intake/save` | Save intake draft into workspace client + project | — |
| `GET` | `/api/clients/:id` | Get single client detail | — |
| `PATCH` | `/api/clients/:id` | Update client details/findings/notes/files | — |
| `DELETE` | `/api/clients/:id` | Delete client | — |
| `POST` | `/api/clients/:id/site-read` | Re-read client website + interpret findings | `findings` |

#### Projects & Project AI (`backend/src/routes/projects.ts`, `backend/src/routes/projectAi.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/projects/:id` | Get project state | — |
| `POST` | `/api/projects` | Create new project | — |
| `POST` | `/api/projects/:id/sync` | Persist project edits, proposals, decisions & revisions (`projectSync`) | — |
| `PATCH` | `/api/projects/:id` | Update project metadata | — |
| `DELETE` | `/api/projects/:id` | Delete project | — |
| `POST` | `/api/projects/:id/ai/:feature` | Project AI suggestions (`:feature` ∈ `ranking`, `requirements`, `configuration`, `scope-wording`, `intro`, `revision`) | `ranking` / `requirements` / `configuration` / `scope-wording` / `brief-intro` / `revision-analysis` |

#### Work / Solution Delivery (`backend/src/routes/work.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/work/:id` | Get solution work record and client | — |
| `PATCH` | `/api/work/:id` | Patch solution config, estimate, problem, stage, or preview review | — |
| `DELETE` | `/api/work/:id` | Remove solution (blocked if a release is live) | — |
| `POST` | `/api/work/:id/build` | Run deterministic build check on current configuration | — |
| `POST` | `/api/work/:id/tests` | Run domain test suite bound to configuration fingerprint | — |
| `POST` | `/api/work/:id/releases` | Start/resume simulated deploy (`development` / `staging` / `production` approval-gated) | — |
| `POST` | `/api/work/:id/releases/:version/advance` | Advance deployment pipeline steps | — |
| `POST` | `/api/work/:id/releases/:version/verify` | Verify live release | — |
| `PATCH` | `/api/work/:id/incidents/:incidentId` | Update/resolve live incident | — |

#### AI Configuration & Usage (`backend/src/routes/ai.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/ai/mode` | Returns active `mode` (`rules` \| `partial` \| `full`), `model` configured flag, and enabled task IDs | — |
| `GET` | `/api/ai/usage` | Monthly token totals, calls vs. fallbacks, USD cost (by day, project, feature), cap, and alerts | — |

#### Billing & Expenses (`backend/src/routes/billing.ts`)
| Method | Path | Purpose | LLM Task |
|---|---|---|---|
| `GET` | `/api/billing` | Workspace billing summary across verified live releases & expenses | — |
| `GET` | `/api/billing/:clientId` | Client-specific billing summary | — |
| `POST` | `/api/expenses` | Record workspace/client expense | — |
| `DELETE` | `/api/expenses/:id` | Delete expense record | — |
