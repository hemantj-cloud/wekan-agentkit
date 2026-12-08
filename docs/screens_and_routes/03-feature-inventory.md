# Feature inventory: what each feature needs and where it comes from

Checked on 2026-12-04 against `Ui-inspiration/src/product/*` and `persona-ai/` (backend, mcp-template).

**2026-12-08:** this inventory describes the v18 port. The v34 product (projects, Discovery, scope, proposals, revisions, Operations views, LLM layer) is mapped in [../v34/00-scope-change.md](../v34/00-scope-change.md) §2; this file is rewritten in M32.

**Source:**
- **Prototype**: UI and rules ported from `Ui-inspiration` (simulated there).
- **Persona**: backend code ported from `persona-ai`.
- **New**: written for agentkit; neither reference has it.

**Status:** ✅ done and live · ⏳ planned in Phase 2 (milestone shown) · 🧪 stays a labelled simulation after Phase 2 (Phase 3 makes it real).

## 1. Platform and infrastructure

| # | Feature | Source | Status | Notes |
|---|---|---|---|---|
| P1 | Monorepo, shared domain package, typed API schemas | New | ✅ M00/M01 | |
| P2 | Neon Postgres + Drizzle + generated migrations | Persona (DB setup), New (schema) | ✅ M02 | Persona's hardcoded fallback URL not copied |
| P3 | Anonymous server-side sessions, rotation on sign-in | New | ✅ M02 | Persona used NitroCloud JWTs |
| P4 | Google sign-in (OAuth + PKCE) | Persona (client id/secret), New (flow) | ✅ M03 | Verified live 2026-12-04 |
| P5 | CSRF header, rate limits, no-store, error shape | New | ✅ M04 | Rate limits on mutations: ✅ M16 |
| P6 | Workspace scoping on every query | New | ✅ M10 | Tests for cross-workspace access → 404 |
| P7 | Vercel deploy, first-party `/api` rewrite | New | ✅ M08 | |
| P8 | Expired session/draft cleanup | New | ✅ M16 | On sign-in (~5%) and a daily Vercel cron |
| P9 | CI (typecheck, tests, e2e) | New | ✅ M17 | Green on GitHub Actions; branch protection needs GitHub Pro |
| P10 | Background queue (inline fallback without Redis) | Persona `services/rag/queue.ts`, `email.queue.ts` | 🧪 Phase 3 | Needed once RAG/email are ported |
| P11 | Machine API keys for deployed MCP servers (`mcp_live_…`) | Persona `auth/api-key.guard.ts` | 🧪 Phase 3 | Needed for real deploy |

## 2. Onboarding (Phase 1)

| # | Feature | Source | Status |
|---|---|---|---|
| O1 | Client step (name + website) | Prototype | ✅ M05 |
| O2 | Homepage reader with SSRF guards | Prototype `site-reader.mjs` + Persona `crawler/ssrf.ts` | ✅ M04 (reads cached 10 min: M17) |
| O3 | Adaptive questions (1–3) | Prototype `intake.ts` | ✅ M05 |
| O4 | Anything else: note, links, text files | Prototype | ✅ M05 (PDF/binary extraction 🧪 Phase 3, Persona `rag/extract.ts`, `ocr.ts`) |
| O5 | Evidence-based opportunity ranking | Prototype `discovery.ts` | ✅ M06 |
| O6 | Opportunity page: problem, diagram, demo, canvas, walkthrough, Q&A | Prototype | ✅ M06 (demo + advisor are labelled simulations) |
| O7 | Economics calculator | Prototype `pricing.ts`, `Earnings.tsx` | ✅ M07 |
| O8 | Save → Google → workspace, client, solution | New | ✅ M07 |
| O9 | Resume where you left off (same browser, 30 days) | New | ✅ M05 |
| O10 | Restart onboarding | Prototype | ✅ M05 |
| O11 | Public share link (no economics) | Prototype | ✅ M08 (OG preview tags: M17). Share kit (pricing, video, Markdown doc) and client branding: M31 (D16) |
| O12 | Email the draft / reminder for abandoned onboarding | New, uses Persona email | Not planned: PM chose to keep onboarding as is (D13, 2026-12-07) |
| O13 | Funnel report (where people stop) | New | Not planned. Proposed for M16 |

## 3. Workspace (Phase 2)

| # | Feature | Source | Status |
|---|---|---|---|
| W1 | Dashboard: What's next, In progress / Live / New opportunities, progress | Prototype `Workspace.tsx` | ✅ M09 |
| W2 | Sidebar layout + sign-in guard | Prototype + New | ✅ M09 |
| W3 | Clients list, empty state | Prototype | ✅ M10 |
| W4 | Add client: full intake (reuses onboarding) and short form | Prototype | ✅ M10 |
| W5 | Import clients from CSV/XLSX, duplicate detection; export CSV | Prototype `tabular.ts` | ✅ M10. Duplicate = same website **and** same name; another name on the same website is a separate client with a non-blocking hint (D15, done in M17 C1, 2026-12-07) |
| W6 | Client detail: site summary + re-read, opportunities, solutions, note | Prototype | ✅ M10 |
| W7 | Template gallery and detail pages (7 templates; 11 after Phase 2b) | Prototype `catalogue.ts` | ✅ M11 |
| W8 | Walkthrough videos | Prototype (recorded) | ✅ M11 (re-record when demos change) |
| W9 | Billing: totals, per-client ledger, pipeline, basis legend | Prototype `billing.ts` | ✅ M14 |
| W10 | Expenses (add/remove) | Prototype | ✅ M14 |
| W11 | Real invoicing / "Actual" revenue | New (payments provider) | 🧪 Phase 3 |
| W12 | Account: agency, owner, Google account, sign-out | Prototype + New | ✅ M15 |
| W13 | Delete workspace and all its data | New | ✅ M15 |
| W14 | Team members / invites | Persona `team.routes.ts` (pattern only) | Not in the prototype. Not planned |

## 4. Solution lifecycle (Phase 2)

| # | Feature | Source | Status | After Phase 2 |
|---|---|---|---|---|
| S1 | 7-stage stepper (stages gate themselves), remove solution | Prototype `Solution.tsx` | ✅ M12 | Real |
| S2 | Economics + "Client said yes: start building" | Prototype | ✅ M12 | Real |
| S3 | Build: capabilities, customise, tool inspector | Prototype | ✅ M12 | Real config |
| S4 | Integrations connect | Prototype (sandbox) | ✅ M12 | 🧪 "Sandbox · simulated" |
| S5 | Test suite run on the server, results tied to the config fingerprint | Prototype `suite.ts`, `model.ts` | ✅ M12 | Real rules; runs against the simulated assistant |
| S6 | Simulation chat + execution trace | Prototype `conversation.ts` | ✅ M12 | 🧪 Scripted, not a live model |
| S7 | Preview + share link | Prototype | ✅ M13 | 🧪 Simulation |
| S8 | Deploy (environments, 4 steps, failure + resume, history) | Prototype state machine | ✅ M13 | 🧪 Labelled simulated deploy |
| S9 | Verify release | Prototype | ✅ M13 | Real rule, simulated target |
| S10 | Maintain: health, incidents, log, maintenance steps | Prototype | ✅ M13 | Usage starts empty; no simulators |
| S11 | Billing counts only verified live releases | Prototype rule | ✅ M14 | Real rule |

## 4a. v34 product layer (M32–M40)

Source for all rows: prototype v34 (`../wekan-ai-studios-v34`, D18). Status ✅ = built and tested; otherwise the milestone that builds it.

| # | Feature | v34 source | Status |
|---|---|---|---|
| V1 | Domain re-sync: projects, scope, proposals, decisions, revisions, sandboxes, finish lines | `src/product/*.ts` | ✅ M32 |
| V2 | Design system v34 (tokens, primitives, CSS layers) | `DESIGN.md`, `studio.css`, `v34.css` | ✅ M32b |
| V3 | Projects storage: projects, proposal versions (frozen once shared), append-only decisions and revisions, rates | New (v34 keeps them in the browser) | ✅ M33 |
| V4 | Projects list, New project, project shell with four stages, `legacyPhase` links | `Workspace.tsx`, `Project.tsx` | ✅ M33 |
| V5 | LLM service: findings, ranking, scope wording, revision analysis, brief prose; caps, `ai_calls`, fallbacks | Roadmap W3 (v34 has no AI) | ✅ M34 (only website findings are wired; the other tasks wait for PM Q6) |
| V6 | Onboarding: website only, findings, editor, picker, four-act experience, Why, reveal, Path A/B | `Onboarding.tsx`, `Experience.tsx`, `Explore.tsx`, `Stationery.tsx` | ✅ M35 |
| V7 | Discovery: client, questions, understanding, solutions, scope (read-to-end confirm, fingerprint) | `Discover.tsx`, `scope.ts` | ✅ M36 |
| V8 | Proposal: economics, four assets, share, decision with evidence, partial approval | `Sell.tsx`, `proposal.ts`, `brief.ts` | ✅ M37 |
| V9 | Requested changes: describe, clarify, before/after, one write, guided review | `RevisionPage.tsx`, `revision.ts` | ✅ M37 |
| V10 | Implementation: setup & access, build, test, review, deploy, verify; Production needs the current approval | `Deliver.tsx`, `Solution.tsx` | ✅ M38 |
| V11 | Operations: eight views, Update solution | `Live.tsx` | ✅ M39 |
| V12 | Workspace: Home, Clients, Templates, Billing, Settings tabs, Help | `Workspace.tsx` | ✅ M39 |
| V13 | The 36 browser journeys as acceptance | `tests/browser.mjs` | ✅ M40 (28 covered, 4 not applicable, 3 partly covered: 31–33) |

## 4b. Phase 2b: more opportunities (before Phase 3, D12)

Plan: [../templates-expansion/00-plan.md](../templates-expansion/00-plan.md). All simulated and labelled like the original templates.

| # | Feature | Source | Status |
|---|---|---|---|
| T1 | Per-template completeness tests, discovery fixtures, template count from the catalogue | New | M27 |
| T2 | New templates: Receivables & Collections, Customer Self-Service | Agency Templates PDF #7, #4 | M28 |
| T3 | Extensions: `leads` services + reschedule, `requests` configurator, `briefing` dashboard | PDF #2, #3, #6 | M29 |
| T4 | New templates: Document Review, Sales Pipeline | PDF #8, #5 | M30 |
| T5 | Client share kit (pricing, video, demo link, Markdown doc) and client branding in demos | PM decision D16 | M31 |

## 5. Phase 3: make the simulations real (from persona-ai or new)

Each row removes one "Simulated" label. None of these are in Phase 1 or 2.

| # | Real feature | Replaces | Persona source | Also new work |
|---|---|---|---|---|
| R1 | Deploy a solution as a real MCP server on NitroStack/NitroCloud | S8, S9 | `services/deploy.service.ts` (317 lines), `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts` (370 lines) | NitroCloud account/API key for agentkit; map templates to deployable bundles |
| R2 | MCP server runtime per template | S6, S7 | `mcp-template/` (`@nitrostack/core`, CodeModeTransform, flag-gated controllers: calendar, commerce, context, data, finance, inventory, support…) | One controller set per agentkit template (7 templates) |
| R3 | Knowledge ingestion + search (uploads, website crawl, Drive, GitHub, notes) | Knowledge template, O4 files | `services/rag/` (connectors, extract, OCR, chunker, embeddings, retrieval, tenant scoping) | Per-client tenants; blob storage |
| R4 | Website crawling at scale | O2 (homepage only) | `adapters/crawler/crawl4ai.client.ts` | Crawl4AI hosting |
| R5 | Google Calendar connection (real booking) | S4 for Lead & Booking | `adapters/calendar/google-calendar.driver.ts`, `routes/integrations.routes.ts` | Per-client OAuth tokens, encrypted (`utils/crypto.ts`) |
| R6 | Google Drive connection | S4 for Knowledge | `services/rag/connectors/drive.ts` | Same token storage |
| R7 | Email sending (follow-ups, reminders, invites) | Reactivation template, O12 | `services/email/` + `adapters/email/` (MailerSend, Zoho fallback) | Consent rules from the template |
| R8 | Other integrations: Gmail, Sheets, HubSpot, Shopify, Slack, WhatsApp, Zendesk, Odoo, Calendly, MySQL, Postgres | S4 | None in persona (only Calendar, Drive, GitHub) | New connector per integration |
| R9 | Live AI model in demo/test chat | S6, O6 | Persona embeddings provider pattern only | LLM provider + cost tracking |
| R10 | Real usage + health metrics from deployed servers | S10 | None | Metrics ingestion from NitroCloud; agency running costs, monthly spending limit and threshold alerts (the agency pays, D17) |
| R11 | Invoicing / actual revenue | W11 | None | Payments provider |

## Not taken from persona-ai

Its product domain (creators, personas, visitors, chat pages, commerce, hiring, directions, inbox, records) and NitroCloud-based login don't fit agentkit's model (agency → clients → solutions → releases). Only the infrastructure in section 5 is reused.
