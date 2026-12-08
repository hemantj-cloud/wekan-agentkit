# M39: Operations views, Update solution and navigation

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M38 · **Unlocks:** M40
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W7 / Phase E in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/live/{overview,analytics,versions,monitoring,configuration,access,usage,history}`.

## Tasks
- [ ] Split today's Maintain into the eight views (release history, one live version per environment, incidents, usage against estimate with the 125% flag, read-only live config, access handover list).
- [ ] Update solution: a draft version beside the live release → scope → approval (if price changes) → build → test → deploy → verify; abandoning leaves live untouched.
- [ ] Navigation: Home, Clients, Projects, Templates, Billing (per project, unchanged rule), Settings (six tabs; the team tab is left out or shown as "Coming soon": single-owner workspaces, members and roles are a separate milestone after M40, decided: [Q-V6](../v34/00-scope-change.md)), Help.

- [ ] Live views use v34's eight names (v34 UI check, 2026-12-08): overview, analytics, versions, monitoring, configuration, access, usage, history.
- [ ] Workspace pages (v34 UI check, 2026-12-08): Home, client detail, template detail with "start for this client" (`templates/<id>?client=`), Help.
- [ ] Settings tabs (v34 UI check, 2026-12-08): Profile, Agency, Branding (name on proposals, brand colour; D28: yes, the agency's name goes on proposals), Commercial defaults (M37), ~~Notifications~~ (not at launch, D29: no tab), Security (real facts: Google sign-in, server sessions; no NitroStack named). Team stays out (Q-V6): six tabs.

- [ ] Sidebar collapses to an icon rail and remembers the choice (separately inside projects and elsewhere) (v34 alignment check, 2026-12-08).
- [ ] Client import (CSV/XLSX) is staged for review before clients are added, with duplicates and skipped rows reported (v34 alignment check, 2026-12-08).

## Done when
- [ ] e2e: live keeps serving during an update and after an abandoned one; the new version is live only after verify.
- [ ] The definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
