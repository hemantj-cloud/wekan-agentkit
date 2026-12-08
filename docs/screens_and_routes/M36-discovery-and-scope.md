# M36: Discovery and scope of work

**Status:** Done locally · **Started:** 2026-12-08 · **Completed:** 2026-12-08 (locally; after review and CI)
**Depends on:** M33, M35 · **Unlocks:** M37
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W5 (part 1) / Phase B in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/discover/{client,questions,understanding,solutions,scope}`.

## Tasks
- [x] Client confirmation and enrichment: evidence separated by source (website, agency, inferred, to-confirm); inferred items never shown as fact until confirmed. *(v34 `Discover.tsx` ported to `frontend/src/v34/Discover.tsx`: Client details, Understanding (findings by source, inferred items marked to confirm). The homepage read is server-owned: Understanding asks the server to read it (`POST /api/clients/:id/site-read`).)*
- [x] Contextual questions via `openQuestions(project)`: asked only while an answer changes the recommendation, scope or price; step skipped when none is open. *(The shell skips Questions when none is open (M33); answers and skips sync with the project.)*
- [x] Requirement analysis: classify free text into capability / integration / separate template (new project) / custom requirement (feasibility, unpriced). *(`assessRequirement` in the Scope's custom requirements; no sample requirements (Fill demo data removed).)*
- [x] Template selection and configuration: one solution per project, server-enforced; "Start a separate project" copies the confirmed client and problem. *(Solutions is single-select; `POST /api/projects/:id/sync` refuses a second solution in a project (409 `ONE_SOLUTION`) and a solution already in another project; “Start a separate project” creates a project with one solution for the same client.)*
- [x] Architecture and interactive preview from the project config; integration requirements (unknown system = custom connector, 16 estimated hours). *(Solutions and Scope use the ported `SolutionDiagram`, `Experience` and `Explore`; unknown systems are custom connectors (`customConnectorHours`).)*
- [x] Scope of work (`scope.ts`): acceptance criteria, responsibilities, limits, overlaps, custom requirements; confirm only after reading to the end; scope fingerprint. *(Confirm scope waits for read-to-end (`useReadToEnd`); `designed.scope` is the fingerprint, mirrored in `projects.scope_fp`.)*

- [x] Steps use v34's ids and order (v34 alignment check, 2026-12-08): client, questions, understanding, solutions, scope (see M33).

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M36-1 | How do v34's project pages save? (they edit the whole workspace in the browser) | Each change shows at once and the changed records of that project's client are sent to `POST /api/projects/:id/sync` (debounced). The server refuses records of other clients or workspaces, keeps its own fields (homepage reads, tests, releases, builds, usage, incidents, the recorded agreement), enforces one solution per project and the client rule (D15), and keeps shared proposals, decisions and revisions as they are. A refused change shows a banner and the page reloads what's stored | Ports v34's screens unchanged while the server stays the authority (D19); one endpoint instead of thirty named actions |
| M36-2 | The step position (stage, step, solution) | Saved with the same sync, like v34 | It can name a solution created in the same edit |
| M36-3 | M34's AI suggestions (opportunity ranking, requirements from notes, scope wording) in Discovery | Not shown yet: Discovery runs v34's deterministic rules. The tasks are ready in `backend/src/ai/tasks.ts` | v34 has no AI suggestions in these steps; adding them is a product change for the PM |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, Discovery is rebuilt (client details → questions → what we understand → solution → scope, with Confirm scope only after reading to the end). One question: the AI layer can now suggest the order of opportunities, turn the agency's notes into requirements, and tidy the scope wording (always quoted, never inventing numbers). The prototype doesn't show any of that in Discovery. Do you want these as labelled “AI suggestion” chips the agency can accept, or keep Discovery rule-based for the first release?

## Done when
- [x] Changing configuration after confirmation resets it and marks Economics and Proposal stale; a price edit doesn't change `scope_fp`. *(`backend/test/projectSync.test.ts`: a price edit keeps the fingerprint and the confirmation; a capability change makes Scope unconfirmed again; Economics and Proposal read the same fingerprint through `stepDone`/`projectNext`.)*
- [x] The definition of done in 00-migration-rules.md §5 is met. *(Browser walk new client → Questions → Understanding → Solutions → Scope → Confirm scope → Proposal, stored and reloaded; both viewports, no overflow, axe clean after one contrast fix (`base.css`).)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | `v34/Discover.tsx` in the project shell; v34's edit functions (`edit`, `editP`, `editClient`, `changeWork`, `changeScope`) on an optimistic workspace with a debounced, `keepalive` sync; `POST /api/projects/:id/sync` (`services/projectSync.ts`); `SyncProjectRequest`. Tests: `projectSync.test.ts` (5). | M37 (Economics, Proposal, Approval, Revision). |
