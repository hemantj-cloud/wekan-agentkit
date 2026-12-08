# M32: Domain re-sync to prototype v34

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** – (v34 source available) · **Unlocks:** M33, M34, M35, Phase 2b re-plan
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W1 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

**Source:** `../wekan-ai-studios-v34` (read-only clone of `github.com/abhishekd-afk/wekan-ai-studios`, HEAD `4a03724` "v34: final UI/UX refinement", 2026-12-08). Read its `CLAUDE.md`, `PRODUCT.md`, `DESIGN.md` and `QA_ACCEPTANCE.md` first. Every v34 product milestone depends on this one.

## Tasks
- [ ] Put the v34 prototype in a read-only reference folder; read its `CLAUDE.md`/docs; diff `src/product/` against v18 to size the work.
- [ ] Port the v34 tests first (`tests/domain.test.mjs`, `tests/revision.test.mjs`) into `packages/domain/test`, minus sample data.
- [ ] Re-sync changed modules: `model`, `conversation`, `intake`, `discovery`, `pricing`, `catalogue`, `billing`, `advisor`, `walkthroughs`.
- [ ] Add new modules: `scope`, `proposal`, `revision`, `scenarios`, `story`, `sandbox`, `brief`, `insurance` (de-sampled: labelled sandbox seed data), `clientBrand`.
- [ ] Strip samples per [00-migration-rules.md](00-migration-rules.md) §2 (Fill demo data, Star Health/Medline stay out).
- [ ] Keep agentkit's own domain tests green (C1 client rule, fingerprints, release resume, billing).
- [ ] zod schemas for the new records (project, scope, proposal version, decision, revision) in `api/schemas.ts`.
- [ ] Re-synced `pricing.ts`/`catalogue.ts` copy must not name NitroStack or NitroCloud in anything a user sees (D23); the catalogue stays at seven templates here, the PDF's templates come in Phase 2b (D22).
- [ ] Rewrite the "Product" section of `agentkit/CLAUDE.md` for v34 (lifecycle, in-scope proposals).

## Done when
- [ ] `@agentkit/domain` passes the ported v34 suite plus agentkit's own tests; no sample data in production code.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green.

## Session log
| Date | Done | Next |
|---|---|---|
