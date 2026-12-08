# Technical debt register

**Updated:** 2026-12-09 (M41) · Keep this current: add an item when you knowingly take a shortcut, and tick or delete it when it's paid. Each item says where it lives, why it matters and which milestone pays it.

Severity: **High** = blocks a planned milestone or can break production · **Medium** = slows every change in its area · **Low** = tidy-up.

## T. Templates and discovery (paid mostly by M27)

| Id | Debt | Where | Why it matters | Sev. | Paid by |
|---|---|---|---|---|---|
| TD-T1 | A template is spread across ~6 places with no single check that all exist. Only the demo script is enforced (`domain.test.ts`, `hasScript`). | `catalogue.ts`, `discovery.ts` (`signals`, `needs`), `intake.ts` (`effortOptions`, `priors`, `confirmations`), `conversation.ts` (script + starters), `walkthroughs.ts`, `public/walkthroughs/` | Adding 4 templates multiplies the chance of a gap. A template with no walkthrough entry shows a broken poster (404 on `/walkthroughs/<id>.jpg`) and a play button with no clip. | High | M27 |
| TD-T2 | The template count is hardcoded: "seven" / "7" in copy, and the catalogue test asserts exactly the 7 names. | `frontend/src/screens/workspace/Home.tsx:16`, `packages/domain/src/advisor.ts:30`, `model.ts:356`, `packages/domain/test/domain.test.ts:12`, `03-feature-inventory.md` W7, R2 | Wrong copy as soon as a template is added. | Medium | M27 |
| TD-T3 | Discovery is hand-tuned regexes and weights, English only, on the homepage only. There's no fixture set measuring wrong suggestions. | `packages/domain/src/discovery.ts` | Each new template adds signals that can steal or create matches. Without fixtures, a regression (e.g. "invoice" matching every site) isn't caught. Breaks the "evidence only" rule in practice. | High | M27 (fixtures); R4 crawl later |
| TD-T4 | All 7 demo scripts live in one file (1,330 lines since the v34 re-sync, plus `insurance.ts` and `sandbox.ts`). | `packages/domain/src/conversation.ts` | Merge conflicts and review cost grow with each template. | Medium | M27 |
| TD-T5 | Template-id special cases in shared code. | `discovery.ts:106-111`, `suite.ts:8`, `conversation.ts:605-606,676`, `model.ts:246` (all `'shopify'`), `exampleDemoClient` (`'leads'`) | New templates with similar needs (e.g. a ChatGPT-only surface) need code edits in shared logic instead of a catalogue field. | Low | M27 |
| TD-T6 | `templateId` is a free string in the DB and API. Removing or renaming a template orphans `work` rows. | `backend/src/db/schema.ts:73`, `api/schemas.ts` | Template ids are effectively permanent. Rename only with a data migration. | Low | Policy (no rename) |
| TD-T7 | Walkthrough videos are binary recordings (~24 MB) that go stale whenever a demo changes. Re-recording needs Playwright + ffmpeg and a signed-in session (`SID`). | `frontend/public/walkthroughs/`, `frontend/scripts/record-walkthroughs.mjs` | Every new or changed template needs a re-record. The recorder dry run (M17 B8) hasn't been done yet. | Medium | M17 B8, then each template milestone |

## V. v34 re-sync leftovers (M32, 2026-12-08)

The domain follows v34 since M32; the screens are still v18 until M33–M39 rebuild them. These bridge the gap.

| Id | Debt | Where | Why it matters | Sev. | Paid by |
|---|---|---|---|---|---|
| TD-V1 | `v18.ts` keeps the v18 rules the current screens call, under their own names: the adaptive 1–3 question intake (`nextQuestion`, `questionAt`, `answerAt`, `feedback`), `saveDraftToWork`, `startBuilding`, `workStageFor`, `workNextStep`, `workStageLabel`, `priority`, `demoClientForV18`. v34's `saveDraft`, `stageFor`, `nextStep` and `stageLabel` have the same signatures but other meanings, so the call sites were renamed, not left to typecheck. | `packages/domain/src/v18.ts`; `backend/src/services/onboarding.ts`, `routes/clients.ts`; frontend `app/{SolutionRoute,useWorkEditor}`, `Solution`, `SolutionLater`, `Opportunity`, `Onboarding`, `workspace/{Home,Clients,parts,homeLists,Templates}` | Two vocabularies until the screens move; a new screen must use the v34 names. Delete each function when its last caller goes. | Medium | M33 (projects), M35 (onboarding), M38 (Implementation) |
| TD-V2 | Onboarding drafts keep the v18 stages (`questions`, `preview`, `economics`) and `normalizeDraft` doesn't map them forward. v34's mapping is `normalizeDraftV34` / `v34DraftStages` / `legacyStages`, tested but unused. | `packages/domain/src/model.ts`, `api/schemas.ts` (`DraftStageSchema`) | Switching stage lists is part of the onboarding rebuild; stored drafts must be mapped forward then. | Medium | M35 |
| TD-V3 | The v18 chat has no widgets for v34's insurance desk (`enquiry`, `options`, `policy`), so `demoClientForV18` runs insurers on the general scripts. v34's `Widgets.tsx`, `Enquiry.tsx` and the experience aren't ported. | `v18.ts`, `frontend/src/screens/Demo.tsx` | Insurers see the v18 demo, not v34's consultation desk. | Medium | M35 |
| TD-V4 | Projects exist only in the domain. `Workspace.projects` is optional and the backend never stores or returns it; `work` stays the stored record. | `backend/src/services/workspace.ts`, DB schema | M33's `work → projects` migration. The zod shapes for it are ready (`ProjectSchema` etc. in `api/schemas.ts`). | High (at M33) | M33 |
| TD-V5 | ~~v34 copy that names NitroStack outside the domain isn't ported yet: Settings → Security, the Commercial defaults note, the pricing notes on Earnings~~ Resolved: Earnings in M37 (TD-D5), Settings and Help in M39 (rewritten, no supplier named). The domain's user-facing strings are clean; only `pricing.ts`'s source comment names it. | v34 `Workspace.tsx`/Settings, `Earnings.tsx` | D23. Rewrite when ported. | Low | M37, M39 |
| TD-V6 | `runTests` now adds v34's journey scenario, edge cases and business-rule checks to every test run, and `estimateFor` no longer preselects implementation assistance for agencies without developers (v34: paid extras are never preselected). The v18 Test and Economics screens show both changes without v34's grouping and copy. | `model.ts`, `frontend/src/screens/Solution.tsx`, `Earnings.tsx` | Behaviour is v34's; presentation catches up with the screens. | Low | M37, M38 |
| TD-V7 | The catalogue, discovery signals, intake options, demo scripts, sandboxes, finish lines and walkthroughs are built for the seven v34 templates; D26 replaces them with the 10 Templates Agency Kit templates (staff-facing connectors and desks with approval cards). M32's domain is correct for the seven but every per-template table must be redone. | `catalogue.ts`, `discovery.ts`, `intake.ts`, `conversation.ts`, `insurance.ts`, `sandbox.ts`, `scenarios.ts`, `walkthroughs.ts`, `frontend/public/walkthroughs/` | Building M35–M39 demos on the seven means redoing them. | High | New catalogue milestone (recommended right after M33) |
| TD-V9 | (M39, 2026-12-08) The v18 server routes that start a solution outside a project still exist and still redirect to `/solutions/:id/build`: `POST /api/work` (`startBuilding`) and `POST /api/clients` with a `templateId`. No screen calls them any more (client and template pages create projects, `/clients/add` redirects to New project); backend tests still do. | `backend/src/routes/clients.ts`, `v18.ts` (`startBuilding`) | A solution started there has no project until the read-time backfill gives it one. Remove with TD-V1. | Low | M40 clean-up |
| TD-V8 | Geist (`frontend/public/fonts/geist-latin.woff2`, with its OFL file) is no longer loaded since M32b (v34 uses the system UI stack). | `frontend/public/fonts/` | Dead asset shipped with every deploy. | Low | Next asset clean-up |

 (deploy deferred, see [templates-expansion plan](templates-expansion/00-plan.md))

| Id | Debt | Where | Why it matters | Sev. | Paid by |
|---|---|---|---|---|---|
| TD-P1 | No per-template "deployable" flag. Deploy is simulated for every template, so once real deploy exists, templates without a runtime controller would hit a dead end after "Client said yes". | `model.ts` deploy state machine, Deploy screen | Needed as soon as the first template deploys for real. | High (at M19) | M18/M19 |
| TD-P2 | No widget plan. The PDF's main selling point is interactive widgets (product cards, calendars, dashboards). Today they exist only inside the simulated demo, and only `shopify` names a widget tool (`render_product_cards`). | `docs/phase3/00-design.md` (no widget section) | Real deployments would be text-only, which is weaker than what the demo sells. | Medium | New Phase 3 milestone |
| TD-P3 | Releases, usage and incidents still live in `work.data` JSONB. | `backend/src/services/workspace.ts`, `work.data` | Decided to move them to tables (phase 3 design §5). Concurrent usage writes would lose updates. | High (at M19/M21) | M19 |
| TD-P4 | Phase 3 docs assume 7 templates (one controller each). | `docs/phase3/00-design.md` §2, `M18-mcp-runtime.md`, inventory R2 | Out of date after M28–M30. | Medium (D26: the catalogue becomes 10 different templates) | M30 close-out |
| TD-P5 | NitroCloud production access (updated 2026-12-08, D30): the prod API is `https://api.nitrostack.ai/api/v1` and the Studio API covers the deploy flow, but agentkit's `NITROCLOUD_API_URL` is empty and `NITROCLOUD_API_KEY` is a copied user session JWT (expires 2027-11-02, environment unknown) instead of an `nsk_live_` key; the org app cap is 3. | `backend/.env`, Vercel env | Real deploys need a Studios-owned prod org, an `nsk_live_` key exchanged at `/api/v1/api-keys/auth`, and a raised app cap (one app per deployed solution). | High (at M19) | Owner |
| TD-P6 | Integrations the new templates need (QuickBooks/Xero, helpdesks, ERP, billing systems) have no connector, and persona-ai has none to port. | `03-feature-inventory.md` R8 | New templates stay demo-only longer than the original 7. | Medium | M25 |

## D. Gaps against PM decisions of 2026-12-07 ([qna](qna/open-business-questions.md))

| Id | Debt | Where | Why it matters | Sev. | Paid by |
|---|---|---|---|---|---|
| ~~TD-D1~~ | **Paid 2026-12-07 (M17 C1).** ~~"One client per website" conflicts with "each branch is a separate client" (D15). Adding a client with an existing website silently overwrites the old client's name.~~ Now the same client = same host and same name (case-insensitive); another name on the same host is a new client with a non-blocking hint; unique index replaced by a plain one (migration `0002`). | `packages/domain/src/model.ts` (`findClient`, `sameSiteClients`, `upsertClient`), `backend/src/routes/clients.ts`, index `clients_workspace_host_idx` | Was data loss: adding 7-Eleven Japan on the same site renamed 7-Eleven US. | ~~High~~ | M17 C1 ✓ |
| TD-D2 | The demo carries only the client's name. No logo or colours, although demos must show client branding (D16). **Half paid 2026-12-08 (M32):** the site reader keeps the homepage's `theme-color` and `clientBrand.ts` turns it into the simulated app's colours (never a logo); no screen applies `brandStyle` yet. | `frontend/src/screens/Demo.tsx` | Less realistic demo, which is the main sales tool. | Medium | M35 (apply in the experience), M37 (proposal assets) |
| TD-D3 | Share links can only carry the demo. Pricing, video and Markdown docs can't be shared (D16). Links are unsigned, so anyone can edit the URL parameters. | `shareLink` in `Demo.tsx`, `SharePage.tsx` | Adding pricing to an unsigned URL invites tampering. | Medium | M32 (branding), M37 (proposal assets); was M31 |
| ~~TD-D5~~ | **Resolved 2026-12-08 (M37):** Earnings and Sell (v34 copies) label hosting and AI as “WeKan AI Studios rates, illustrative, checked <date>”, no NitroStack; the old `screens/Earnings.tsx` (still used by the v18 Solution page until M38) had its mentions removed earlier. Left: `pricing.ts`'s `published` name and source comment (internal, not shown), and Studios' real prices (PM follow-up 2). | | | | |
| TD-D4 | No cost tracking, spending limit or alerts per agency, though the agency pays (D17). | Billing, phase 3 runtime | Must exist before any real model call or deploy spends money. | High (at M19/M22) | M21, M22, M34 (`ai_calls`, spend caps) |

## Q. Quality and process (left over from M16/M17)

| Id | Debt | Where | Sev. | Paid by |
|---|---|---|---|---|
| ~~TD-Q1~~ | **Paid 2026-12-08 (M17 B4–B7).** Component tests for the onboarding step guard and load/sync error states. | M05, M17 B4 | Medium | M17 B4 |
| ~~TD-Q2~~ | **Paid 2026-12-08 (M17 B4–B7).** e2e for the honest empty state (a bare name with no site gets no recommendation). | M06, M17 B5 | Medium | M17 B5 |
| ~~TD-Q3~~ | **Paid 2026-12-08 (M17 B4–B7).** Shell audit (offline banner, status-banner timing, skip link, error boundary) not re-verified against M00. | M00, M17 B6 | Low | M17 B6 |
| ~~TD-Q4~~ | **Paid 2026-12-08 (M17 B4–B7).** Accessibility pass (axe on every route, keyboard-only flow) not completed. Scripts exist (`shots.mjs --all`, `keyboard.mjs`). | M16, M17 B7 | Medium | M17 B7 |
| TD-Q5 | No branch protection: CI is advisory only. 2026-12-09 (M41 A5): the repo is public now, so branch protection is free (GitHub Pro was only needed while it was private). **Owner action:** Settings → Branches → add a rule for `master` that requires the CI checks to pass (and, if wanted, one review). | M17 A1 | Medium | Owner |
| TD-Q6 | Production e2e sometimes stalls on the first mobile page load. It hasn't been reproduced. 2026-12-08: local stalls traced to the router's DNS refusing the Neon host (and stale kept e2e data); production not re-checked. 2026-12-09 (M41 release): seen on production once, desktop onboarding after "Find opportunities" never reached the reading step (30/45, timeout in `onboarding.e2e.mjs` `walk`); the immediate rerun passed 45/45. | M17 session log 2026-12-06 | Low | Watch |
| ~~TD-Q7~~ | **Paid 2026-12-09 (M41 A2).** ~~The tracker README links `docs/phase2.md`, which doesn't exist.~~ The link now points to M17 (Phase 2 close-out) and §S below. | `screens_and_routes/README.md` (Phase 2 heading) | Low | M41 A2 ✓ |
| TD-Q8 | CI's `backend` and `e2e` jobs share the job-level concurrency group `agentkit-test-db`. GitHub keeps one pending job per group and cancels the older pending one, so when a PR run and a `master` run overlap, `master`'s jobs get cancelled (the PR #2 and PR #3 merge runs, 2026-12-08/09). Re-running the `master` run once the other finishes gives a real result. Fix: wait for the PR's CI before merging, or give `master` its own test database or queue (for example a per-ref group plus a lock in the tests). | `.github/workflows/ci.yml` | Low | Next CI change |

## S. Simulated on purpose (product debt, not code debt)

Labelled in the product by design (D9). Each is removed only when the real feature ships (Phase 3, `03-feature-inventory.md` §5): the interactive demo and execution canvas (R9), sandbox connections (R5–R8), the deploy pipeline (R1), usage and health (R10), revenue (R11), client files (R3, needs blob storage), and site reading beyond the homepage (R4).

## Not debt (decided, don't "fix")

- Secrets that persona-ai hardcodes (Neon URL, default `JWT_SECRET`) were **not** copied. agentkit requires them from the env.
- Share links are stateless by design (D8).
- persona-ai's direct-MongoDB deploy "failsafe" and its "direct" fake-live deploy mode are deliberately not ported (phase 3 design §1).
