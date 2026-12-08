# M45: The kit templates on every screen, and M41 Phase C

**Status:** In progress · **Started:** 2026-12-09 · **Completed:** –
**Depends on:** M44 · **Includes:** M41 Phase C1, C3, C4 · **Unlocks:** M48

The kit's templates are staff-facing desks inside Claude or ChatGPT with approval cards. v34's Experience structure stays: **scene → try → outcome → compare**. Inside "try", the simulated app is a Claude/ChatGPT-style conversation for the client's staff (or the SaaS company's customers for templates 4–5), with result tables, record cards and approval cards.

## Tasks

| # | Task | Files | Check |
|---|---|---|---|
| E1 | Experience: context line, scene art and composer copy come from the domain (`sceneFor`, `storyFor`), not from template ids in the screen. Remove the insurance-profile and enquiry-form branches (their scripts are gone). The app frame shows "Claude or ChatGPT · for {client} staff" or "ChatGPT app directory · Claude connectors directory". | `v34/Experience.tsx`, `v34/Widgets.tsx`, `v34/Enquiry.tsx` | Browser: each template opens, plays its tour, reaches its outcome and shows the comparison |
| E2 | Approval card: the `confirm` widget shows who approves (licensed agent, lawyer, sales manager, second person) and the before/after lines; "Approve" and "Reject" labels. Sandbox-only note stays. | `desks.ts`, `v34/Widgets.tsx` | Keyboard: Escape rejects, focus stays inside |
| E3 | Artifacts: the screen draws the desk's result (record, approved change with audit line, quote, matter) from the domain's outcome; per-id branches removed | `v34/Artifacts.tsx`, `v34/Stationery.tsx` | Prepared preview vs session result labels unchanged |
| E4 (C1) | Templates page, share page and the client detail page's opportunity panel move to v34's `Experience` / `AppPreview`. `screens/Demo.tsx` and `screens/Opportunity.tsx` are deleted. | `screens/workspace/Templates.tsx`, `app/SharePage.tsx`, `screens/workspace/Clients.tsx`, `v34/Opportunity.tsx` | e2e share and templates steps; no import of `screens/Demo` |
| E5 (C3) | Delete `packages/domain/src/v18.ts`; `billing.ts` uses the v34 stage names. `POST /api/work` and `POST /api/clients` with `templateId` are removed (projects are created with `POST /api/projects`); backend tests updated (TD-V1, TD-V9). | `v18.ts`, `billing.ts`, `routes/clients.ts`, `backend/test/*` | Backend suite green; `grep -rn v18 packages frontend/src backend/src` finds nothing but history |
| E6 | Discover ("Any of the seven" → "Any template in the catalogue"), Home and onboarding copy; the fictional sample business fits the kit (a fictional distributor with CRM and ERP, labelled) | `v34/Discover.tsx`, `v34/Onboarding.tsx`, `backend/src/services/sample.ts` | Onboarding sample path ranks Operations Desk / Quote Desk with evidence |
| E7 | Billing, Solution, Live and the proposal brief work with the new ids (economics, usage units) | – | Billing test with a new template; e2e signed-in |
| E8 (C4) | Journey map: the per-finish-line browser checks for the 10 templates (journey 31) and the walkthrough journey (26) | `docs/v34/m40-journey-map.md`, `frontend/tests/e2e.mjs` | e2e green with `E2E_SIGNIN=1` |

## Decided here

| # | Decision | Why | Slack question for Dutta |
|---|---|---|---|
| M45-1 | The simulated host is drawn neutrally ("Claude or ChatGPT", no product logos inside the frame) and labelled "Simulation · sample data". | Logos must never imply a live connection; the kit supports both hosts. | – |
| M45-2 | `POST /api/work` and template-on-`POST /api/clients` are removed outright, not deprecated. | Nothing in the v34 screens calls them (only v18 helpers did); keeping them keeps v18 alive. | – |
| M45-3 | The share page for a retired template id opens the replacement template's experience (via the legacy map). | Old links keep working without showing a deleted demo. | – |

## Done when

No screen branches on a template id; every template's experience reaches its finish line in the browser; Templates, Share and Clients use v34's Experience; `v18.ts`, `screens/Demo.tsx` and `screens/Opportunity.tsx` are gone.

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. M41 Phase C1, C3 and C4 moved here. | E1–E8 |
