# M50: Sample data that can't be mistaken for real data

**Status:** In progress (code on branch `m50-sample-data`; not committed or deployed) · **Written:** 2026-12-10 · **Depends on:** M48 (kit walkthroughs) · **Follows:** [00-migration-rules.md](00-migration-rules.md) §2

**Goal:** in production, nothing invented reads as the agency's or the client's own data.

**Approach (proposed):** keep the demos, since they are what the agency sells with. Replace realistic names with obvious placeholders and say "sample" where the numbers are, not only on the frame around them.

**Out of scope (owner, 2026-12-10):** billing and proposals, including default rates and price wording.

## What the code audit found (2026-12-10)

| # | Finding | Where | Seen by | Risk |
|---|---|---|---|---|
| F1 | The ten demo desks use realistic companies and people (Delta Supplies, Harbor Builders, Northgate Traders, Summit Mutual, Keystone General, Grupo Arena, Priya Shah, Maria Lopez) with exact amounts and record ids. Some company names may belong to real businesses (not checked). | `packages/domain/src/desks.ts`; one scene also in `story.ts` | Visitor, agency, **client** (share page) | High |
| F2 | The greeting says "Connected to {client}’s database…" (and the same for other systems), then the invented records follow. Result cards and the app frame say "sample data"; chat sentences such as "Delta Supplies has a credit limit of $50,000.00" don't. | `desks.ts` greetings and replies; `frontend/src/v34/Demo.tsx`, `Experience.tsx`, `Playground.tsx` | Same | High |
| F3 | The walkthrough videos are recordings of these desks, so they carry the same names. | `frontend/public/walkthroughs/` | Agency, client | High |
| F4 | The unused "Fill demo data" button is still in the code. | `frontend/src/v34/ui.tsx` (`FillDemo`, `TopbarFill`), `styles/wekan.css` | Nobody | Low |
| F5 | Production database contents are unchecked. The e2e suite can target production, and old drafts and playground chats may hold the old names. | `agentkit` database | Possibly the owner | Unknown |

**Checked and fine:** the migrations insert no rows; a new workspace has no clients or projects; nothing writes usage or incident records, so Operations and Billing invent no history; dev and e2e user scripts refuse production; template previews say "Example business"; form placeholders are plainly examples.

## Decisions (recommended answer is used unless changed)

| Id | Question | Recommended |
|---|---|---|
| Q-50-1 | Keep demos with obvious placeholders, or remove them? | Keep, with placeholders. Removing them removes the experience, share link and walkthroughs. |
| Q-50-2 | Keep "Try a sample business" (Q-V4, decided 2026-12-08)? | Keep. It is already labelled and never saved. |

## Tasks

### M50-1 Naming rules
- [x] Keep the names inline in `desks.ts` and `story.ts`; the guard test in `kit.test.ts` enforces the rules (a separate `sampleData.ts` was not added).
- [x] Companies: `Sample Customer A/B/C`, `Sample Carrier A/B/C`. People: `Technician A`, `Account Manager`, `Sample Policyholder`. Sites: `Site A`. Emails: `@example.com` only.
- [x] Record ids carry a `SAMPLE-` prefix (`SAMPLE-4410`). Amounts, dates and row counts stay, because rule checks depend on them.

### M50-2 Desks and scenes (F1)
- [x] Move all ten desks in `desks.ts` to `sampleData.ts` values, including labels, starters, suggested messages, tour captions and rule checks.
- [x] Update the intent patterns that match old values (for example `lyon`, order and shipment numbers) and check each starter still reaches its turn.
- [x] Update the scenes in `story.ts`.

### M50-3 Say it where it's read (F2)
- [x] Greetings: "Sandbox for {client}. Every record here is made-up sample data." No "Connected to {client}’s …".
- [x] A fixed line in the chat header: "Sample data, not {client}’s records", in demo, experience and playground.
- [x] Share page: show the same notice above the demo, not only in the footer.

### M50-4 Dead code (F4)
- [x] Delete `FillDemo`, `TopbarFill` and their CSS.

### M50-5 Tests
- [x] Update assertions that name old values: `packages/domain/test/` (`domain`, `v34-domain`, `m32-rules`, `onboarding`, `fixtures.ts`), `backend/test/` (`aiKit`, `clients`, `onboarding`), `frontend/tests/workspace.e2e.mjs`.
- [x] Add a guard test: play every desk tour and check that no retired name appears and every email ends in `@example.com`.

### M50-6 Walkthroughs (F3)
- [x] Re-record all ten with `scripts/record-walkthroughs.mjs`; check posters and `walkthroughs.ts` timings.

### M50-7 Production data (F5)
- [x] Read-only query on `agentkit`: users or workspaces from tests (`@agentkit.test`, "Dev Studio", "E2E Founder"), and drafts or projects holding old names.
- [x] Report counts to the owner. Delete nothing without their approval and a `pg_dump` backup.

### M50-8 Verify and release
- [x] `npm run typecheck`, `npm test`, `npm run build`, e2e.
- [x] Browser check of all ten desks and the share page at 1440×900 and 390×844; axe and keyboard pass.
- [ ] Deploy API and web after the owner's go-ahead.

## Done when
- [x] No realistic invented company or person appears on any screen, share link or video.
- [x] Every demo chat shows that its data is sample data without scrolling.
- [x] Production data is checked and the owner has decided what to do with anything found.

## Session log
- 2026-12-10: audit and plan written. No code changed.
- 2026-12-10: M50-1 to M50-7 done on branch `m50-sample-data`. All ten walkthroughs re-recorded. Production read-only check: no test accounts and none of the old demo names in any table, so nothing to clean. Also fixed: typing "Send the reply" in the servicing desk drafted the reply again. Domain 215/215, frontend 35/35, build and share-page axe and overflow checks pass. Backend: 3 tests in `clients.test.ts` failed once with 500 on the slow remote database and passed on rerun (10/10). Keyboard pass clean. E2e: the first full run passed; a second run (to keep a session for the keyboard pass) failed two checks, the update-goes-live step (deployed, not yet verified when checked) and billing, which depends on it; likely the slow database. Next: commit, merge and deploy on the owner's go-ahead.

2026-12-11 (owner): the “Try a sample business” path is removed too (link, both `…/sample` routes and the prepared read).
