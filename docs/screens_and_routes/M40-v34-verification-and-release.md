# M40: v34 verification and release

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M35–M39 · **Unlocks:** Phase 2b re-plan, Phase 3
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W12 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

The roadmap's §8 scenarios, run in CI, then release.

## Tasks
- [ ] Scenarios: anonymous onboarding → sign-in transfer; sample client (Path B); failed extraction; corrected information; multiple opportunities; personalised MVP execution per template × capability; agency isolation (shared site cache only); context persistence on refresh; configuration → scope staleness; accurate economics; approval and revisions; revision atomicity; unsupported functionality; build/test/deploy failures; production gate; post-deployment verification (simulated driver in CI); updates and versions.
- [ ] `shots.mjs --all` and `keyboard.mjs` on every new route at both viewports.
- [ ] Production: migrations applied (C1 `0002`, then M33), deploy, production e2e.

- [ ] Use v34's browser suite (`tests/browser.mjs`) as a checklist (v34 UI check, 2026-12-08): every flow it covers has a scenario here.

- [ ] Acceptance = v34's 36 browser journeys (`tests/browser.mjs`) minus the deliberate differences in [v34 plan §3b](../v34/00-scope-change.md) (v34 alignment check, 2026-12-08); each has a scenario or is listed as not applicable.

## Done when
- [ ] All scenarios green in CI; axe clean; keyboard pass; production smoke test passes.

## Session log
| Date | Done | Next |
|---|---|---|
