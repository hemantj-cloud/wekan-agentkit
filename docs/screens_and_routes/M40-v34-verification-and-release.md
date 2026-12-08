# M40: v34 verification and release

**Status:** In progress (local verification done; production waits for the owner) · **Started:** 2026-12-08 · **Completed:** –
**Depends on:** M35–M39 · **Unlocks:** Phase 2b re-plan, Phase 3
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W12 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

The roadmap's §8 scenarios, run in CI, then release.

## Tasks
- [ ] Scenarios: anonymous onboarding → sign-in transfer; sample client (Path B); failed extraction; corrected information; multiple opportunities; personalised MVP execution per template × capability; agency isolation (shared site cache only); context persistence on refresh; configuration → scope staleness; accurate economics; approval and revisions; revision atomicity; unsupported functionality; build/test/deploy failures; production gate; post-deployment verification (simulated driver in CI); updates and versions.
- [x] `shots.mjs --all` and `keyboard.mjs` on every new route at both viewports. *(2026-12-08: 62 screenshots, no overflow, axe clean after the rail tooltip fixes; keyboard pass green.)*
- [x] Production: migrations applied (C1 `0002`, then M33), deploy, production e2e. *(2026-12-08: backup by `pg_dump`; 0002–0005 applied; backfill 1 project, 0 left; API and web deployed; production e2e 45/45 against https://wekan-agentkit.vercel.app.)*

- [ ] Use v34's browser suite (`tests/browser.mjs`) as a checklist (v34 UI check, 2026-12-08): every flow it covers has a scenario here. *(Mapped; browser checks still missing for journeys 1 (invalid-website message), 6, 7, 12, 31, 32, 33, see the map. 14, 15, 16 and 35 got browser checks on 2026-12-08: `decisions` in `tests/project.e2e.mjs`.)*

- [x] Acceptance = v34's 36 browser journeys (`tests/browser.mjs`) minus the deliberate differences in [v34 plan §3b](../v34/00-scope-change.md) (v34 alignment check, 2026-12-08); each has a scenario or is listed as not applicable. *(Map: [../v34/m40-journey-map.md](../v34/m40-journey-map.md): 35 journeys (not 36): 24 covered, 4 not applicable, 7 partly or gaps.)*

## Done when
- [ ] All scenarios green in CI; axe clean; keyboard pass; production smoke test passes.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Journey map against v34's 36 journeys; keyboard pass moved to project routes and passes; full signed-in e2e 169/169; backend 93/93, domain 183/183, frontend 18/18; `shots --all` run (see below). | Browser checks for the gaps in the journey map; production release. |
| 2026-12-08 | Owner go-ahead: `pg_dump` backup, production migrations 0002–0005, backfill (1 project, 0 left), API and web deployed, production e2e 45/45; committed and pushed `m33-projects`, PR #1 to `master`. New browser checks: decisions (14, 15, 16, 35), guided walkthrough (6, 33), offline (12), invalid website (1). | CI on PR #1; AI env vars in Vercel (blocked for the assistant); merge. |
