# M33: Projects: schema, API and routes

**Status:** Done locally, except the production migration (owner go-ahead) · **Started:** 2026-12-08 · **Completed:** – (after the production migration)
**Depends on:** M32; C1 production migration applied · **Unlocks:** M35, M36, M38
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W2 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

Migrate `work` → `projects` in place (each `work` row already is one template for one client).

## Tasks
- [x] Drizzle migration: `work` → `projects` (stage + step, `baseline`, `scope_fp`); new tables `proposals`, `proposal_decisions` (append-only), `revisions`, `rates` (versioned published rates with the date checked). *(2026-12-08, `0003_projects.sql`. v34 keeps both records (a project holds work components), so `work` stays as the solution and `projects` is added beside it rather than renaming in place; see M33-1. Text ids; carried projects are `p-<work id>`. A shared proposal version, decisions and revisions are refused any change by the server (409) and by database triggers. `rates` is empty until Studios' prices exist (D27). `baseline` isn't a column: v34 has no such field; the confirmed scope is `designed.scope`, mirrored in `scope_fp`.)*
- [x] Drop `work_client_template_idx` (partial approval can create a second project for the same client and template); keep the rule in the domain. *(Replaced by a plain `work_client_idx`; `createProject` reopens the existing project for a client and template.)*
- [x] Routes `projects/:id/*` with `legacyPhase`-style redirects from `/solutions/:workId/*`; every new route scoped through `requireWorkspace`/`mutate()` with cross-workspace 404 tests. *(API: `GET/PATCH/DELETE /api/projects/:id`, `POST /api/projects`, cross-workspace 404 on every verb. Frontend: `/projects/:id/:phase/:step` with v34's shell and `legacyPhase` mapping. `/solutions/:workId/*` keeps the v18 solution view until M38 rebuilds Implementation, then redirects (M33-2); project steps not yet rebuilt link to it.)*
- [x] Update `02-api-contract.md` and `01-route-map.md`.
- [x] Production: Neon branch backup, dry run against a copy, verify script, then migrate (M19 pattern). **Owner go-ahead required.** **Done 2026-12-08** (owner go-ahead; `pg_dump` backup, 0002–0005 applied, backfill 1 project, 0 left; see the M40 session log). *(Was ready: `npm run db:migrate -- --prod` (applies C1's 0002 too), then `scripts/backfill-projects.ts --prod --dry-run`, then without `--dry-run`; it prints the solutions still without a stored project (expect 0). Reads already show every solution as a project, so the backfill only completes the table. Listed under the owner's actions in the README.)*

- [x] Workspace pages needed by the new routes (v34 UI check, 2026-12-08): Projects list, New project (`projects/new`, with `?template=` and `?first` for Path B). *(`screens/workspace/Projects.tsx`: v34's list (search, stage filter, archived) and New project (existing or new client, `?template=`, `?client=`, `?first`); no Fill demo data. Sidebar gains Projects.)*

- [x] Use v34's stage and step ids in routes (v34 alignment check, 2026-12-08): `discover/client|questions|understanding|solutions|scope`, `sell/economics|proposal|approval|revision`, `deliver/setup|build|test|review|deploy|verify`, `live/overview|analytics|versions|monitoring|configuration|access|usage|history` (labels Discovery, Proposal, Implementation, Operations).
- [x] Update `03-feature-inventory.md` for v34 (v34 alignment check, 2026-12-08): every v34 feature with its source and milestone.

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M33-1 | Rename `work` to `projects`, or add `projects` beside it? | Add `projects`; `work` stays as the project's solution (v34's `componentIds`) | v34's domain has both records; renaming would force one record to be two |
| M33-2 | When do `/solutions/:workId/*` links redirect to projects? | When M38 rebuilds Implementation; until then the old solution view stays reachable and project steps link to it | Redirecting earlier would leave Build/Test/Deploy without a screen |
| M33-3 | A new project from the workspace: where does it open? | `discover/questions` (v34 `NewProject`: picking the client confirms its details) | Same as v34 |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, projects are in Studios' database now (one client, one solution, four stages). Nothing for you to decide unless you disagree: existing solutions open as projects at the stage they'd reached, and old links keep working. Proposal versions, once shared, can't be changed even by the database, and client decisions are kept as a history rather than overwritten. Shout if you'd want decisions to be editable (e.g. to fix a typo in the evidence).

## Done when
- [x] Existing work rows open as projects; every new route has a cross-workspace 404 test. *(Backend `test/projects.test.ts`, 8 tests.)*
- [x] Production migrated and verified; the definition of done in 00-migration-rules.md §5 is met. *(2026-12-08, M40: migrations applied, production e2e 45/45.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Branch `m33-projects` (from `m32-domain-resync`, not committed). Migration `0003_projects` (projects, proposals, decisions, revisions, rates; triggers; `work` unique index dropped) on dev and test. `services/workspace.ts` loads and stores projects with their versions, decisions and revisions; `normalizeWorkspace` on read and inside `mutate()`. `routes/projects.ts` (GET, POST new/existing client, PATCH position, DELETE). Frontend: Projects list, New project, project shell (`screens/project/Project.tsx`, step pages registered per stage), sidebar. `scripts/backfill-projects.ts` (run on dev: 2 stored, 0 left), `scripts/dev-session.ts`. Docs: route map, API contract, feature inventory. Tests: projects 8/8; frontend 20/20; shots of `/projects`, `/projects/new`, a project at 1440 and 390, no overflow. | Owner: production migration + backfill. Me: M34. |
