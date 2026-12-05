# M14: Billing (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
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
- [ ] `expenses` table + endpoints; `portfolio`/`clientLedger` from the domain computed server-side. Counts **only verified live releases**; the pipeline is separate and excluded.
- [ ] Tests: totals with one verified live release and one in the pipeline.

### Frontend
- [ ] `/billing`: totals, per-client rows, pipeline, `BasisLegend` (Projected / Manual / Simulated / Actual), and an empty state.
- [ ] `/billing/:clientId`: the ledger plus add/remove expense with validation. **No** `sampleExpenses` FillDemo. "Actual" stays empty until real invoicing exists. A not-found state.

## Done when
- [ ] Totals match the domain `billing.ts` for the test fixture workspace.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
