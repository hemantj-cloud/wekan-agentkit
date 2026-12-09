# M40: v34's browser journeys → our tests

Acceptance for M40 is v34's `tests/browser.mjs`: 35 `journey(...)` calls at `4a03724` (the plan says 36; the file has 35) minus the deliberate differences in [00-scope-change.md §3b](00-scope-change.md). Each journey below has a test here, is partly covered (gap named), or doesn't apply (reason). Checked 2026-12-08.

Where: **onb** = `frontend/tests/onboarding.e2e.mjs`, **proj** = `frontend/tests/project.e2e.mjs`, **ws** = `frontend/tests/workspace.e2e.mjs`, **share** = the share part of `frontend/tests/e2e.mjs`, **kb** = `frontend/tests/keyboard.mjs`, **be** = backend vitest (`backend/test/*`), **dom** = domain vitest (`packages/domain/test/*`), **comp** = component tests (`frontend/src/app/__tests__`).

| # | v34 journey | Status | Where / why |
|---|---|---|---|
| 1 | Entry: logo, website only, signature visual, technology credit, prototype controls, invalid website | Covered, minus two parts | onb (start screen, website only; an invalid website is refused with a message and nothing is read). No technology credit (D23) and no prototype controls (§3b) |
| 2 | Fill demo data in the top bar | N/A | No sample data in production (00-migration-rules §2); onb checks it's absent |
| 3 | The sample client is Medline | Covered (ours) | onb: the labelled fictional sample business (Q-V4), Path B |
| 4 | Full onboarding: analysis, findings, editor, opportunities, product, why, reveal, Google sign-in | Covered | onb with a live read of `SITE`; prepared analyses don't exist here (§3b) |
| 5 | Corrected name kept; back and refresh keep the work; repeated clicks advance once | Covered | onb (refresh on the reveal, corrected name); be onboarding (stage guard); one action at a time in `serverFor` (M38-4) |
| 6 | Guided walkthrough performs the real steps, pauses, resumes, restarts | Covered | onb (sample business): real steps typed, nothing moves while paused, resume reaches a finish line, product stays open |
| 7 | Interrupted sign-in keeps everything and can be resumed | Covered (adapted) | Real Google sign-in can't be interrupted in a test: onb (refresh stays on the reveal), kb (Escape closes the sign-in dialog), be onboarding (the draft survives and transfers on sign-in) |
| 8 | No runs: the reveal claims no execution | Covered | onb “Prepared preview · not run” |
| 9 | Unreadable homepage: name from the address, closest fits are honest | Covered | onb empty-state checks |
| 10 | Technical view: injected failure | N/A | Failure injection is excluded (00-migration-rules §2) |
| 11 | Keyboard: the entry form submits with Enter | Covered | kb |
| 12 | Offline state is announced | Covered | e2e.mjs: `setOffline` → “You’re offline” status, cleared when back online; comp (load and sync errors) |
| 13 | Path B: sample stays behind; a real client goes Discovery → Operations with a revision, a build fix and a refresh | Covered | onb (sample → real client) + proj (v1 shared → changes → revision → v2 approved → build, test, deploy, verify → Operations) |
| 14 | Approval delay, on hold saved and reversible, shown on Home | Covered | ws → `decisions` in proj: closing the question records nothing, Home “Waiting on clients”, Put on hold → Home “On hold”, then approved in part from on hold |
| 15 | Rejected → delete project with confirmation, only that project goes | Covered | `decisions`: Rejected → Delete project → confirm; the client and its other projects stay |
| 16 | Partial approval becomes a new approved version | Covered | `decisions`: one optional capability left out → v1 “approved in part”, v2 approved, agreement on v2 |
| 17 | A price change after approval locks Production; Staging stays open | Covered | be deploy “Production needs the current approval and a reviewed build” |
| 18 | Template-first: gate, failed test and recovery, deploy failure and retry | Covered, minus injection | be deploy (gate, resume after a failed step); failures can't be injected (§2) |
| 19 | Workspace Add client runs the same journey without registration | Covered | ws intake (`/clients/new`) |
| 20 | Restart keeps saved records; three prototype states isolated | N/A (ours: isolation) | Server storage, no prototype states; be checks workspace isolation (404 across workspaces) |
| 21 | Navigation: five destinations, Settings and Help, Home resumes, old links redirect | Covered | ws (Settings, Help, `/account`, `/clients/add`, `/solutions/:id` redirects) |
| 22 | Demo project: resumes; incident practice stays simulated | N/A | No demo workspace (§2); incidents recorded through the server (M39) |
| 23 | Staging first, then promote; billing counts verified Production only | Covered | be deploy, be billing |
| 24 | Billing: agency, client and project levels, actual vs projected | Covered | ws billing, be billing |
| 25 | Clients: projects, shared context, opportunities; import staged | Covered | ws (import preview flags duplicate and nameless rows; client page lists projects) |
| 26 | Template library: recorded walkthroughs, Explore opens the playground | Covered | ws templates: the ten Agency Kit templates (D26, M48), every poster loads and a clip plays |
| 27 | Share link shows the demo without prices or costs | Covered | share |
| 28 | Icon rail remembered, fluid work area, proposal resources, approval question, existing or new client | Covered | ws (rail remembered across a refresh, M39); proj (proposal resources, approval question); New project's existing/new client in ws |
| 29 | Mobile: onboarding and the project fit | Covered | onb and proj at 390×844, no overflow |
| 30 | Mobile: workspace fits | Covered | ws mobile; demo workspace N/A |
| 31 | Multi-turn desk, approval cards, finish lines, persistence | Covered (Phase 2b) | ws: every template's guided walkthrough reaches its finish line in the browser with no page error (M45 E8); dom `kit.test.ts` for each finish line, declined approvals and failures. v34's insurance guide was replaced by the staff-facing Servicing Desk (M44-7) |
| 32 | Illustration motion settles on form interaction | Partly | Screenshots and reduced-motion CSS; no browser check |
| 33 | Guided manual takeover, explanation progress, reduced motion | Partly | onb: closing and reopening keeps the session, Restart clears it; no takeover or reduced-motion browser check |
| 34 | Requested changes: describe, clarify, review, confirm; v2 waits; implementation locked | Covered | proj |
| 35 | Requested changes: cancelling discards the draft | Covered | `decisions`: Requested changes → Cancel → no draft, no revision, still one version |

**Summary (2026-12-08):** 28 covered (some minus excluded parts or adapted), 4 not applicable, 3 partly covered: guided takeover and reduced motion (33), insurance multi-turn and its cancellation finish line (31, rules in dom), illustration motion (32). **Update (2026-12-09, Phase 2b):** 31 is covered for the ten Agency Kit desks, so 2 remain partly covered (32, 33). None blocks a local release.
