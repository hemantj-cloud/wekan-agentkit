# M39: Operations views, Update solution and navigation

**Status:** Done locally · **Started:** 2026-12-08 · **Completed:** 2026-12-08 (locally)
**Depends on:** M38 · **Unlocks:** M40
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W7 / Phase E in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/live/{overview,analytics,versions,monitoring,configuration,access,usage,history}`.

## Tasks
- [x] Split today's Maintain into the eight views (release history, one live version per environment, incidents, usage against estimate with the 125% flag, read-only live config, access handover list). *(`frontend/src/v34/Live.tsx` over `serverFor`; incidents through the server; no simulators.)*
- [x] Update solution: a draft version beside the live release → scope → approval (if price changes) → build → test → deploy → verify; abandoning leaves live untouched. *(Update notice in `Project.tsx`; “Discard the update” uses the new domain rule `discardUpdate` (M39-1); Production after an update goes through the M38 gate.)*
- [x] Navigation: Home, Clients, Projects, Templates, Billing (per project, unchanged rule), Settings (six tabs; the team tab is left out or shown as "Coming soon": single-owner workspaces, members and roles are a separate milestone after M40, decided: [Q-V6](../v34/00-scope-change.md)), Help. *(Settings and Help in the sidebar footer; `/account` redirects to Settings → Profile.)*

- [x] Live views use v34's eight names (v34 UI check, 2026-12-08): overview, analytics, versions, monitoring, configuration, access, usage, history.
- [x] Workspace pages (v34 UI check, 2026-12-08): Home, client detail, template detail with "start for this client" (`templates/<id>?client=`), Help. *(Client detail lists the client's projects and starts a project from an opportunity, keeping its capabilities, estimate and problem (`POST /api/projects` `seed`); template detail opens the client's project or starts one; old `/clients/add?template=` opens New project.)*
- [x] Settings tabs (v34 UI check, 2026-12-08): Profile, Agency, Branding (name on proposals, brand colour; D28: yes, the agency's name goes on proposals), Commercial defaults (M37), ~~Notifications~~ (not at launch, D29: no tab), Security (real facts: Google sign-in, server sessions; no NitroStack named). Team stays out (Q-V6): six tabs. *(Shipped as five tabs, M39-2. Stored in the new `workspaces.settings` column, migration 0005, validated by `SettingsSchema`; commercial defaults seed new estimates, including onboarding's.)*

- [x] Sidebar collapses to an icon rail and remembers the choice (separately inside projects and elsewhere) (v34 alignment check, 2026-12-08). *(`WorkspaceLayout.tsx`, v34's `useUiPref` keys `nav-in-project` and `nav`; defaults to the rail inside a project and on tablets; off on phones.)*
- [x] Client import (CSV/XLSX) is staged for review before clients are added, with duplicates and skipped rows reported (v34 alignment check, 2026-12-08). *(Already there since M10: preview dialog, then import; checked by the workspace e2e.)*

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M39-1 | How is an abandoned update undone? | New domain rule `discardUpdate`: restores the live configuration and model, removes the update draft, logs it; nothing to discard when nothing is live | v34 has no explicit discard; the milestone asks that abandoning leaves live untouched, and a rule in the domain keeps the screen free of logic |
| M39-2 | “Six tabs” with Notifications (D29) and Team (Q-V6) both out | Five tabs: Profile, Agency, Branding, Commercial defaults, Security | v34 has seven; removing the two leaves five. The plan's “six” counted one of them |
| M39-3 | Where Settings are stored | A `settings` jsonb column on `workspaces` (migration 0005), sent whole by `PATCH /api/workspace` | Settings belong to the workspace, not a project; one small additive migration |
| M39-4 | Brand colour | Saved, not applied anywhere yet | v34 does the same; client-facing pages keep the client's colours (two rooms) |
| M39-5 | Starting a project from the client page | Keeps the opportunity panel's capabilities, estimate and problem (v34 `createProject` seed) | Otherwise the agency's adjustments on that page would be lost |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, Operations is rebuilt: the eight live views, Update solution (with Discard, which leaves the live version untouched), Settings and Help, and a sidebar that collapses to icons. Settings has five tabs: Profile, Agency, Branding, Commercial defaults and Security (no Notifications per D29, no Team per Q-V6). Two quick checks: (1) is five tabs right, or do you want Team shown as “Coming soon”? (2) the brand colour is saved but not used yet. Should it colour the agency-branded proposal pages, or wait?

## Done when
- [x] e2e: live keeps serving during an update and after an abandoned one; the new version is live only after verify. *(`tests/project.e2e.mjs`: Update → Discard leaves v1 live; Update with an assistant-name change → deploy → v2 live only after Verify, v1 superseded.)*
- [x] The definition of done in 00-migration-rules.md §5 is met. *(2026-12-08: full signed-in e2e 169/169 at both viewports; backend 93/93; domain 183/183; frontend 18/18; typecheck and build; axe clean on Settings, Help and the eight Live views; keyboard pass.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Live views checked (axe: three tables made keyboard-scrollable); Update solution with Discard (`discardUpdate`, 2 domain tests); Settings (five tabs, `workspaces.settings`, migration 0005 on dev and test, backend test) and Help; sidebar footer and icon rail; client detail and template detail start projects (`seed`, backend test); `/account` and `/clients/add` redirect; v18 `startWork` client calls and `Progress7`/`solutionPath` removed. | Full e2e; M40. |
| 2026-12-08 | Full e2e 169/169. Fixed the tests, not the app: the sidebar's New project is v34's white `.btn-primary.side-new`, so the one-primary count leaves it out; the update journey opens Implementation before Setup & access (the stage list expands only the current stage). | M40. |
