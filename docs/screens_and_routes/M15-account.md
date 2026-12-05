# M15: Account (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M14 · **Unlocks:** M16

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `account` | `/account` | `GET/PATCH /api/workspace`, `POST /api/auth/logout`, `DELETE /api/workspace` |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:518-547`

## Tasks
- [x] Agency name, owner, and the agency profile (focus, developers).
- [x] The signed-in Google account (email, picture) and sign-out.
- [x] Danger zone: delete the workspace (confirm dialog; deletes all workspace rows in one transaction; backend test).
- [x] **No** `sampleAccounts` FillDemo or scope copy.

## Done when
- [x] Edits persist, sign-out works, and deletion removes all of the workspace's data.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | Backend: `PATCH /api/workspace` (agency name, owner, agency profile focus/developers; zod) and `DELETE /api/workspace` (needs the workspace name typed back; one transaction with a row lock deletes expenses, work, clients, workspace drafts, the workspace's site-read rate-limit row and the workspace; the user and session stay). 3 backend tests (edits + validation + isolation; delete with wrong name refused, every table empty after, `/api/auth/me` shows no workspace, the other workspace untouched; 401 signed out). Frontend `/account` (reached from the sidebar workspace name): form, Google account (name, email, picture) with sign-out, data note, delete dialog with typed confirmation. e2e both viewports: edits persist across refresh; mobile ends by deleting the workspace and checks `/home` then redirects to `/start`. | M16 |
| 2026-12-05 | **Deviations.** (1) The prototype had no UI for the agency profile; labels are new and plain ("Developers on the team" sets the recommended builder in Economics). (2) Delete keeps the Google user and session (the founder lands on onboarding and can start again); deleting the user account itself isn't offered. (3) e2e `answerQuestions` re-reads page state after every action (questions can advance on their own), which fixes the remaining onboarding flake. No schema change. | |
