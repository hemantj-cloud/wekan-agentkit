# M15: Account (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M14 · **Unlocks:** M16

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `account` | `/account` | `GET/PATCH /api/workspace`, `POST /api/auth/logout`, `DELETE /api/workspace` |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:518-547`

## Tasks
- [ ] Agency name, owner, and the agency profile (focus, developers).
- [ ] The signed-in Google account (email, picture) and sign-out.
- [ ] Danger zone: delete the workspace (confirm dialog; deletes all workspace rows in one transaction; backend test).
- [ ] **No** `sampleAccounts` FillDemo or scope copy.

## Done when
- [ ] Edits persist, sign-out works, and deletion removes all of the workspace's data.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
