# M26: Invoicing and actual revenue (Phase 3, R11)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M21 · **Unlocks:** –
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| Billing provider webhooks | invoices and payments → Billing "Actual" |

## Source (read-only)
None in persona (new work).

## Tasks
- [ ] **(PM)** Payments provider and who invoices whom (agency → client); hosting/model pass-through rule.
- [ ] Invoice generation from verified live releases + measured usage (only verified live releases count, existing rule).
- [ ] Billing "Actual" basis fed by paid invoices; client-facing invoice pages never show agency cost or margin.

## Honesty labels removed by this milestone
Billing basis "Actual" (always empty today).

## Done when
- [ ] Billing shows actual revenue from paid invoices for verified live releases.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
