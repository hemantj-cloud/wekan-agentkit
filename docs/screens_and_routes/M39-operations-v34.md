# M39: Operations views, Update solution and navigation

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M38 · **Unlocks:** M40
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W7 / Phase E in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/live/{overview,analytics,versions,monitoring,configuration,access,usage,history}`.

## Tasks
- [ ] Split today's Maintain into the eight views (release history, one live version per environment, incidents, usage against estimate with the 125% flag, read-only live config, access handover list).
- [ ] Update solution: a draft version beside the live release → scope → approval (if price changes) → build → test → deploy → verify; abandoning leaves live untouched.
- [ ] Navigation: Home, Clients, Projects, Templates, Billing (per project, unchanged rule), Settings (seven tabs; the team tab is left out or shown as "Coming soon": single-owner workspaces, members and roles are a separate milestone after M40, decided: [Q-V6](../v34/00-scope-change.md)), Help.

## Done when
- [ ] e2e: live keeps serving during an update and after an abandoned one; the new version is live only after verify.
- [ ] The definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
