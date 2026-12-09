# M45: The kit templates on every screen, and M41 Phase C

**Status:** Done (released with M48) · **Started:** 2026-12-09 · **Completed:** 2026-12-09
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
| M45-4 | The frame names the host as text only: “{client} · in Claude or ChatGPT” for staff desks and “{client} app · in Claude or ChatGPT” for directory apps; the header reads “Claude or ChatGPT” with a “Simulated assistant” tag. | No vendor logos or look-alike interfaces (M45-1); one frame for all ten. | – |
| M45-5 | The guided walkthrough skips a self-approved confirmation step when nothing is waiting for it (confirmations off). | The tour must reach the same finish line in both settings. | – |
| M45-6 | The approval dialog's buttons read Approve / Reject; Escape and the close button reject. Its note: “This changes only the sandbox. No real system, customer or carrier is contacted.” | The kit's wording; nothing implies a live change. | – |

## Done when

No screen branches on a template id; every template's experience reaches its finish line in the browser; Templates, Share and Clients use v34's Experience; `v18.ts`, `screens/Demo.tsx` and `screens/Opportunity.tsx` are gone.

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. M41 Phase C1, C3 and C4 moved here. | E1–E8 |
| 2026-12-09 | E1–E8 done (`742a37f`): Experience, Playground, Widgets, Artifacts, Stationery and Diagram read the domain (no template-id branches); approval card with the approver; record and chart widgets; Templates, Share and Clients on v34; `screens/Demo.tsx`, `screens/Opportunity.tsx`, `screens/Diagram.tsx`, `v34/Enquiry.tsx` deleted; `POST /api/work` removed. The sample business ranks Operations Desk (strong) then Quote Desk. Browser: all ten guided walkthroughs reach their finish line with no page error (now an e2e check). Backend 101/101 + 4, frontend 31/31. | Release (M48) |
