# More opportunities: templates from "Agency Templates" (before Phase 3)

**Written:** 2026-12-07 · **Status:** **paused (2026-12-08, D20)**: re-planned on the v34 catalogue after M32 ([v34 plan](../v34/00-scope-change.md)); order decided by the owner (Q-V2); template questions in §6 still open
**Source:** [`docs/phase3/Agency_Templates.pdf`](../phase3/Agency_Templates.pdf) (10 agency templates)
**Milestones:** [M27](../screens_and_routes/M27-template-foundations.md) → [M28](../screens_and_routes/M28-collections-and-self-service.md) → [M29](../screens_and_routes/M29-template-extensions.md) → [M30](../screens_and_routes/M30-documents-and-sales.md)
**Tech debt this touches:** [../tech-debt.md](../tech-debt.md)

## 1. Decision

Phase 3 (real deploys, M18–M26) waits. First, widen what AgentKit can **suggest, demo and cost** for a client, using the PDF's ten use cases. Everything stays inside today's simulated product:

| Part of the product | Changes? |
|---|---|
| Discovery (signals, needs), intake questions | Yes: signals and questions for each new template |
| Opportunity page, preview demo, walkthrough, share page | Yes: one demo script and one recording per new template |
| Economics, Build, Test (scenario suite) | Yes, automatically from the catalogue entry |
| Deploy, Verify, Maintain, Billing | No. Still simulated, still labelled. Real deploy comes later (Phase 3) |

Why now: today discovery can only point to 7 templates, so a business whose main pain is overdue invoices, customer support or paperwork gets a weak suggestion or none. Each new template is a catalogue entry now. After M18 it also needs a runtime controller, so the list should be settled before M18 starts.

## 2. Mapping the PDF to the catalogue

| # | PDF template | Action | AgentKit id |
|---|---|---|---|
| 1 | AI Shopping & Product Discovery | Already covered (Shopify only) | `shopify` |
| 2 | Service Discovery & Booking | **Extend**: service cards and reschedule/cancel | `leads` |
| 3 | Product Configurator & Instant Quotation | **Extend**: configurator step on the existing `quote` capability | `requests` |
| 4 | Customer Self-Service & Resolution | **New** | `selfservice` |
| 5 | Sales & CRM Workspace | **New** | `sales` |
| 6 | Business Intelligence & Reporting | **Extend**: interactive dashboard in the demo | `briefing` |
| 7 | Accounts Receivable & Collections | **New** | `collections` |
| 8 | Document Processing & Review | **New** | `documents` |
| 9 | Employee Self-Service & Operations | Already covered | `knowledge` + `requests` |
| 10 | AI-Native SaaS Integration | **Skip**: it's the platform's own pitch, not a client opportunity | – |

Result: 7 → **11 templates**, plus 3 extended.

## 3. What one new template needs (checklist)

Every new template touches the same places. M27 makes most of them checked by tests ([tech-debt TD-T1](../tech-debt.md)).

1. `packages/domain/src/catalogue.ts`: the full entry (problem, outcome, capabilities with `tool` names, integrations, usage, value model, prerequisites, limitations, build, maintenance, `howItRuns`). The PDF's "competitive limitation" goes into `limitations`.
2. `discovery.ts`: homepage/note signals and one `needs` entry ("told us").
3. `intake.ts`: an `effortOptions` row, `priors` per business kind, and one confirmation question.
4. `conversation.ts`: demo script (greeting, starters, intents, tour) and starter questions.
5. Walkthrough: recorded with `frontend/scripts/record-walkthroughs.mjs`, `walkthroughs.ts` regenerated, "Recorded simulation · sample data" label kept.
6. Tests: catalogue completeness, script and journey, and discovery fixtures (a site that should match and one that shouldn't).
7. Copy that counts templates ("seven", "7") reads the count from the catalogue (M27).

## 4. Rules that still apply

- **Evidence only.** A template is suggested only with evidence (score ≥ 3). New signals must be specific: the word "invoice" alone appears on most business sites, so it can't trigger `collections`.
- **No invented numbers.** The PDF's research figures (15% support productivity, EU late-payment survey) appear only with their source, and only if the PM agrees. Value-model defaults are inputs the founder edits, as today.
- **Honesty labels stay.** Demos are simulated with sample data. Widgets shown in demos (dashboard, invoice table, document viewer) are part of the simulation.
- **Client-facing views** (share/demo) never show cost, margin, rates or hours.
- **New capabilities on existing templates ship `on: false`.** A solution's fingerprint comes from its own saved config, so existing solutions keep passing. Only new solutions see the option.
- **Tool names are permanent** once Phase 3 starts: the runtime and released bundles use them. Choose them carefully now (verb_noun, matching the existing style).

## 5. Proposed new templates (drafts, PM to confirm)

| Id | Name | Who uses it | Core capabilities → tool | Optional → tool | Integrations | Value model (proposed) |
|---|---|---|---|---|---|---|
| `collections` | Receivables & Collections Desk | Finance team | overdue list → `list_overdue_invoices`; payment history → `get_payment_history` | dispute log → `log_dispute`; draft reminders → `draft_reminder`; send approved reminders → `send_reminders` (consequential); promise-to-pay tracking → `record_promise` | Accounting (QuickBooks, Xero), CRM, email | Finance staff hours saved chasing invoices |
| `selfservice` | Customer Self-Service Desk | Customers on the website/app | account lookup → `get_account`; order/request status → `get_order_status` | plan changes → `change_plan` (consequential); raise a request → `create_ticket` (consequential); answers from help content → `search_help` | Billing, order system, helpdesk (Zendesk, Freshdesk) | Contacts resolved without an agent × cost per handled contact |
| `documents` | Document Review Desk | Operations/back office | extract fields → `extract_fields`; validate against records → `validate_document` | flag exceptions → `list_exceptions`; create the record after approval → `create_record` (consequential) | Email/storage, ERP/accounting | Staff minutes saved per document |
| `sales` | Sales Pipeline Workspace | Sales team | pipeline review → `list_deals`; at-risk deals → `score_deal_risk` | account research → `research_account`; draft follow-ups → `draft_followup`; update CRM → `update_deal` (consequential); book a meeting → `book_meeting` (consequential) | CRM (HubSpot, Salesforce, Pipedrive), email, calendar | Rep admin hours saved |

Extensions (all `on: false`): `leads` adds `services` (service cards) → `list_services` and `reschedule` → `reschedule_booking` (consequential). `requests.quote` adds a configurator step → `configure_product`. `briefing` adds `dashboard` → `render_dashboard` (simulated widget).

## 6. PM questions (paste-ready)

> Proposal: pause the deploy work (Phase 3, M18+) and first expand client opportunity suggestions using the Agency Templates PDF.
> Plan: add 4 new templates (Receivables & Collections, Customer Self-Service, Document Review, Sales Pipeline) and extend Booking (service cards, reschedule), Quotation (configurator) and Reporting (dashboard). Skip "SaaS Integration" (it's our own platform pitch).
> Need your call on:
> 1. OK to postpone deploy (Phase 3) until these are in?
> 2. Order: I'd do Collections + Self-Service first, then the extensions, then Document Review + Sales. OK?
> 3. Value model per new template: we proposed staff/rep hours saved (Collections, Documents, Sales) and contacts resolved without an agent (Self-Service). Or do you want cash-flow numbers for Collections (e.g. days sooner paid)?
> 4. Can we show the PDF's research figures (15% support productivity, EU late payments) with their sources, or leave them out?
> 5. Names OK? "Receivables & Collections Desk", "Customer Self-Service Desk", "Document Review Desk", "Sales Pipeline Workspace".

Until answers arrive, M27 can run (it needs no business rules). M28 starts with the proposed defaults above, which are easy to change.

## 7. Later: deploying these (Phase 3)

Nothing here blocks Phase 3. When it resumes:

- M18 builds one runtime controller per template, so 11 instead of 7, still in priority order (the templates clients are buying first).
- Until a template has its controller, it needs a per-template "deploy not available yet" state ([TD-P1](../tech-debt.md)), so a founder never reaches a dead end after the client says yes.
- The integrations these templates need (QuickBooks/Xero, helpdesks, ERP) join M25.
- Real widgets (dashboard, invoice table, document viewer) need their own milestone. The phase 3 design has no widget work yet ([TD-P2](../tech-debt.md)).
