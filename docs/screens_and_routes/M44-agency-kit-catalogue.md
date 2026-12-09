# M44: The Agency Kit catalogue in the domain (Phase 2b, D26)

**Status:** Done (released with M48) · **Started:** 2026-12-09 · **Completed:** 2026-12-09
**Depends on:** M32–M43 (v34 live) · **Decision:** D26 · **Source:** [../templates/Templates_Agency_Kit.pdf](../templates/Templates_Agency_Kit.pdf) only · **Unlocks:** M45–M48

The catalogue becomes the kit's 10 templates. Nothing is ported from the void sources (the seven v18/v34 templates, `docs/phase3/Agency_Templates.pdf`, `docs/templates-expansion/00-plan.md`, M27–M30). Rules stay in `packages/domain`; screens only read them.

| # | Id | Name | Surface | Playground |
|---|---|---|---|---|
| 1 | `database-connector` | Database Connector | Staff, inside Claude and ChatGPT (`assistant`) | chat: result table, record card, chart |
| 2 | `api-connector` | API Connector | `assistant` | chat: curated read tools, clear upstream errors |
| 3 | `approved-actions` | Approved Actions pack | `assistant` (adds to 1 or 2) | chat: propose → preview card → approve → execute once → audit |
| 4 | `saas-app` | SaaS App Starter | ChatGPT app directory and Claude connectors directory (`directory`) | chat: the SaaS company's customer reads and writes with confirmation |
| 5 | `saas-readonly` | Read-only SaaS App | `directory` | chat: read tools and one card; writes refused |
| 6 | `servicing-desk` | Insurance Servicing Desk | `assistant` | chat: lookup, endorsement proposal, licensed approver, drafted reply |
| 7 | `carrier-pack` | Insurance Carrier Connector pack | `assistant` (called by the Servicing Desk) | chat: carrier policy, documents, billing, endorsement submission |
| 8 | `operations-desk` | Operations Desk | `assistant` | chat: one customer picture across CRM and ERP, order update with approval |
| 9 | `quote-desk` | Quote and Proposal Desk | `assistant` | chat: quote in code, discount policy, manager approval, document |
| 10 | `legal-intake` | Legal Intake-to-Matter Desk | `assistant` | chat: classify, missing facts, conflicts, draft matter, lawyer approval |

## Tasks

| # | Task | Files | Check |
|---|---|---|---|
| K1 | The 10 templates: buyer, users, problem, outcome, surface, capabilities (one per kit tool group, consequential ones marked), integrations, usage, hours from the kit's effort lines, illustrative value inputs (D27), prerequisites, limitations (the kit's "out of scope"), build, maintenance, how it runs; rules per template (approval thresholds, discount limits, row limit). Remove every "seven templates" wording. | `catalogue.ts` | Domain test per template: every capability has a tool and a test, consequential ones need an integration, rules within bounds |
| K2 | Legacy ids resolve: `legacyTemplateIds` maps the seven retired ids to their replacement (M47), `templateById` follows it so stored records never crash. `templateIds` for validation. | `catalogue.ts`, `api/schemas.ts` | Test: every legacy id resolves; new writes reject unknown and legacy ids |
| K3 | Discovery signals and evidence ranking for the new ids; the site's tech evidence (CRM, booking, email, Shopify) re-pointed; business kinds for the kit's buyers (insurance, legal, supplier, SaaS, professional, organization). Findings icons per template. | `discovery.ts` | Ranking test per template from a fixture homepage text: the right template is first with a strong match; no evidence, no recommendation |
| K4 | Onboarding question options, priors per kind, one confirmation per template, value overrides | `intake.ts` | Each template has a confirmation; options boost only known ids |
| K5 | One data-driven desk engine (`desks.ts`): each template's greeting, starters, intents, tool calls (traced as MCP calls), result widgets, gated proposals (the approval card is the existing `confirm` widget), refusals for out-of-scope requests, guided tour and finish lines. The old seven scripts and `insurance.ts` are deleted (the Servicing Desk is staff-facing; the old file was a customer-facing health-cover guide). | `desks.ts`, `conversation.ts`, `insurance.ts` (deleted) | Domain test per template: tour runs end to end, the finish line is reached only after the approval card is confirmed (or the read result for read-only templates), declining changes nothing, failure leaves nothing half-done |
| K6 | Finish lines from validated state only (`scenarioOf`), outcome and artifact rules | `scenarios.ts`, `artifacts.ts` | Tests: no finish from message count; a declined approval never finishes |
| K7 | Story, signal, scene, value and archetype per template | `story.ts` | Every template has its own entry (no fallback) |
| K8 | Suite: the sample client kind per template; `needsAppReview` for `directory` templates; advisor text; scope and brief wording; walkthrough keys | `suite.ts`, `model.ts`, `advisor.ts`, `brief.ts`, `scope.ts`, `walkthroughs.ts` | Tests suite passes for every template; scope fingerprint changes with each capability |
| K9 | All playgrounds are chat (the kit's templates all live in a conversation with cards). The non-chat sandbox kinds are deleted, not kept (M44-10) | `catalogue.ts`, `sandbox.ts`, `playground.ts` | – |
| K10 | Domain tests rewritten for the catalogue | `packages/domain/test/*` | `npm test -w packages/domain` green |

## Decided here

| # | Decision | Why | Slack question for Dutta |
|---|---|---|---|
| M44-1 | Ids are short kebab names of the kit's titles (table above). | Readable in URLs and records. | – |
| M44-2 | Two surfaces replace four: `assistant` (staff inside Claude and ChatGPT; templates 1–3, 6–10) and `directory` (a public app in the ChatGPT app directory and Claude connectors directory; 4–5). `directory` templates need app review. | The kit's templates are connectors and desks used inside Claude or ChatGPT, not website widgets. | – |
| M44-3 | Packs 3 and 7 are catalogue templates like the others, sold as their own project, with their dependency (1 or 2; 2 and 3) named in prerequisites. | The kit lists them as templates with their own price and effort. | Should the Approved Actions pack and the Carrier Connector pack be sold on their own, or only together with the connector or desk they depend on? |
| M44-4 | Read-only SaaS App (5) is offered normally, with "Build with a named paying client" in its prerequisites. | The kit says "build with a named paying client"; the app has no client-payment gate. | Should we hide the Read-only SaaS App until there is a paying client, or show it with that condition as we do now? |
| M44-5 | Value inputs are illustrative staff-time and turnaround models per template (no claimed savings); rates stay illustrative (D27). | The kit gives effort, not client value. | Do you have value assumptions per template (minutes saved, volumes) you want us to use instead of our illustrative ones? |
| M44-6 | Hours: setup hours come from the kit's effort lines spread over capabilities (e.g. Database Connector ~1.5 engineer-weeks for the template, under 4 h per client; per-client delivery is what the agency is quoted). | The agency prices one client's delivery, not the shared template build. | Are the per-client hours right: under 4 h for Database Connector, under 3 days for API Connector, 35–70 h for SaaS App Starter, 15–25 h for Read-only? |
| M44-7 | `insurance.ts` is deleted, not generalised. The Servicing Desk and Carrier pack use their own fictional, labelled sample agency in `desks.ts`. | The old file was a customer-facing health-insurance guide with a real insurer's public pages; the kit's desk is staff-facing and must not name real companies. | – |
| M44-8 | Sample names in the demos are the kit's own examples where they are generic (Maria Lopez, Harbor Builders, Delta Supplies, K-220, Grupo Arena), and the kit's company references (HoneyQuote, AWL, Northwind) are replaced by fictional names (Northgate Traders). Every one is labelled sample data. | No real companies in product copy (rule 2). | – |
| M44-9 | Business kinds become insurance, legal, supplier, saas, professional, organization, general. | The kit's buyers. | – |
| M44-10 | The workflow, document, approval and briefing sandboxes (v34's non-chat playgrounds) are deleted with their templates instead of kept unused, so no TD-T8. | Nothing uses them; dead rules would drift. | – |
| M44-11 | Self-approved changes (Approved Actions under $500, contact updates, ticket notes) skip the approval card when the agency turns confirmations off; changes that need a named approver (licensed agent, lawyer, sales manager, a second person above a threshold) always show it, whatever the setting. | The kit's approval rules are per action, and a second-person rule can't be switched off by the person making the change. | Is it right that “confirm before acting” can be turned off only for self-approved changes, never for the ones that need a licensed agent, lawyer, manager or second person? |

## Done when

Every template has its catalogue entry, discovery signals, a confirmation question, a desk script with a guided tour and finish lines, a story, and passing domain tests (ranking, scope fingerprint, tests suite, finish line). `grep -rn "seven" packages/domain/src` finds nothing about templates.

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written (branch `phase2b-agency-kit`). | K1–K10 |
| 2026-12-09 | K1–K10 done (`82d1951`): the ten templates, discovery, intake, `desks.ts` (one engine, ten desks), finish lines, story, suite, `legacy.ts`; `insurance.ts` and `v18.ts` deleted. Domain 204/204 in 7 files, including `kit.test.ts` (per template: ranking from a fictional page, scope fingerprint, sample setup passes every test, guided finish line, labelled samples). | Release (M48) |
