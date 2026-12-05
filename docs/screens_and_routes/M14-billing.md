# M14: Billing (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M13 · **Unlocks:** M15

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `billing` | `/billing` | `GET /api/billing` |
| `billing/:clientId` | `/billing/:clientId` | `GET /api/billing/:clientId`, `POST /api/expenses`, `DELETE /api/expenses/:id` |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:408-516`, `billing.ts`

## Tasks

### Backend
- [x] `expenses` table + endpoints; `portfolio`/`clientLedger` from the domain computed server-side. Counts **only verified live releases**; the pipeline is separate and excluded.
- [x] Tests: totals with one verified live release and one in the pipeline.

### Frontend
- [x] `/billing`: totals, per-client rows, pipeline, `BasisLegend` (Projected / Manual / Simulated / Actual), and an empty state.
- [x] `/billing/:clientId`: the ledger plus add/remove expense with validation. **No** `sampleExpenses` FillDemo. "Actual" stays empty until real invoicing exists. A not-found state.

## Done when
- [x] Totals match the domain `billing.ts` for the test fixture workspace.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | **Domain fix:** `portfolio` counted any live release; it now counts only **verified** live (Production) releases, and the pipeline lists everything else with why (`Live v1, not verified` or the stage). New plain views `billingView`/`ledgerView` (domain) serve the API. Backend `routes/billing.ts`: `GET /api/billing`, `GET /api/billing/:clientId` (404 outside the workspace), `POST /api/expenses` (zod: label 1–80, amount > 0, stored as cents), `DELETE /api/expenses/:id`. Tests: unverified live → not billed; after verify, `GET /api/billing` equals domain `billingView` for the fixture (one verified live + one pipeline); expenses add/remove, validation, cross-workspace 404 (3 backend + 1 domain test). Frontend `/billing` (totals, per-client rows, pipeline "not counted", BasisLegend, empty state, CSV export with formula-safe cells) and `/billing/:clientId` (ledger, by solution, empty usage "No usage recorded yet" + Actual: no invoices, add/remove expense with validation, not found). e2e both viewports incl. add → refresh → remove. Mobile nav drops icons at ≤600px so four sections fit at 390px. | M15 |
| 2026-12-05 | **Deviations.** (1) Expenses table already existed (M10 migration); no schema change. (2) No `sampleExpenses` FillDemo. (3) e2e: the onboarding click loop now targets the visible primary action (a tucked dock is inert), and the reading wait is 60s (a prod run once timed out reading stripe.com from Vercel; the rerun passed). | |
