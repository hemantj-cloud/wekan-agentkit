# M07: Onboarding UI III (economics, save + Google sign-in)

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M06 · **Unlocks:** M08

## Routes

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `#/start/economics` | `/start/economics` | `PATCH` (estimates, agency) |
| `#/start/save` | `/start/save` | `/api/auth/google/start`, `GET /api/auth/me`, `POST /api/onboarding/save` |
| – | `/home` (minimal landing) | `GET /api/auth/me` |

## Source (read-only)

- `Ui-inspiration/src/product/Earnings.tsx`
- `Ui-inspiration/src/product/Onboarding.tsx:353-463` (`EconomicsStep`, `SaveStep`, `GoogleMark`)
- `Ui-inspiration/src/product/App.tsx:86-108`

## Tasks

### Economics (shared calculator, reused in M12)
- [x] `features/economics/Earnings.tsx`: modules, sliders, line items, published/illustrative badges, scenarios, suggested prices (50% setup / 60% monthly until the agency types its own), and no margin shown at price 0.
- [x] The agency focus/developers questions (they drive `builderFor`), saved on the draft.
- [x] **No** `sampleEconomics` / FillDemo.

### Save (`/start/save`)
- [x] Anonymous user: a summary of what will be saved, plus one primary action, **"Continue with Google"**, which calls `signIn('/start/save')`.
- [x] Back from Google (session now signed in): agency name (starts empty), owner name (suggested from the Google profile name, editable), active time (only when under 10 minutes), and the primary "Save workspace" → `POST /api/onboarding/save` → navigate to `redirect`.
- [x] `?error=signin_failed` → an inline error with a retry.
- [x] **No** fictional account picker, `sampleAccounts`, `agencyFromEmail` or "Prototype sign-in" copy.

### Minimal landing
- [x] Until M09/M12 exist, the save redirect lands on `/home`, which shows "Workspace saved", the client and solution names from `me`/the save response, and sign-out. Replaced in M09.

### Tests
- [x] Playwright: the full onboarding to the save screen; then the signed-in session is injected via the DB helper (M03) and the save is completed → the rows exist in `agentkit_test` → the landing shows them.
- [x] Manual once: a real Google sign-in locally, the full flow.

## Done when
- [x] `/` → save works end to end with real Google sign-in and real Neon writes, with no prefilled data.
- [x] The economics figures match the prototype for the same inputs.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Economics without sample fill; save step = Continue with Google → agency/owner form → POST save → `/home` landing that reads `/api/workspace`. e2e verifies the save writes workspace/client/solution to Neon (sign-in simulated by attaching a test user to the browser session, then cleaned up). | see README pointer |
| 2026-12-03 | Not done yet: a manual run with real Google (blocked on the Console redirect URIs). | user |
| 2026-12-04 | Real Google sign-in verified on production by the user: 1 user, 1 workspace, 1 client, 1 solution and a signed-in session in the `agentkit` DB. | M09 |
