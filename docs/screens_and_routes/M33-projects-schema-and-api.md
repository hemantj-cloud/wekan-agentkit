# M33: Projects: schema, API and routes

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M32; C1 production migration applied · **Unlocks:** M35, M36, M38
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W2 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

Migrate `work` → `projects` in place (each `work` row already is one template for one client).

## Tasks
- [ ] Drizzle migration: `work` → `projects` (stage + step, `baseline`, `scope_fp`); new tables `proposals`, `proposal_decisions` (append-only), `revisions`, `rates` (versioned published rates with the date checked).
- [ ] Drop `work_client_template_idx` (partial approval can create a second project for the same client and template); keep the rule in the domain.
- [ ] Routes `projects/:id/*` with `legacyPhase`-style redirects from `/solutions/:workId/*`; every new route scoped through `requireWorkspace`/`mutate()` with cross-workspace 404 tests.
- [ ] Update `02-api-contract.md` and `01-route-map.md`.
- [ ] Production: Neon branch backup, dry run against a copy, verify script, then migrate (M19 pattern). **Owner go-ahead required.**

- [ ] Workspace pages needed by the new routes (v34 UI check, 2026-12-08): Projects list, New project (`projects/new`, with `?template=` and `?first` for Path B).

- [ ] Use v34's stage and step ids in routes (v34 alignment check, 2026-12-08): `discover/client|questions|understanding|solutions|scope`, `sell/economics|proposal|approval|revision`, `deliver/setup|build|test|review|deploy|verify`, `live/overview|analytics|versions|monitoring|configuration|access|usage|history` (labels Discovery, Proposal, Implementation, Operations).
- [ ] Update `03-feature-inventory.md` for v34 (v34 alignment check, 2026-12-08): every v34 feature with its source and milestone.

## Done when
- [ ] Existing work rows open as projects; every new route has a cross-workspace 404 test.
- [ ] Production migrated and verified; the definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
