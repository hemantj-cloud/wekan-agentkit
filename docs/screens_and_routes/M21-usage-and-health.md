# M21: Real usage and health (Phase 3, R10)

**Status:** Not started · **Started:** – · **Completed:** –
**Decided (owner, 2026-12-08, [v34 plan §7](../v34/00-scope-change.md)):** spending alerts at 50/80/100%; at 100% new model calls fall back to deterministic, nothing live is stopped and hosting keeps running.
**Depends on:** M19 · **Unlocks:** M26
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `POST /api/runtime/usage` | runtime pushes per-period counts with its release key |
| `GET /api/cron/probe` | every 15 min: `initialize` on each live release |

## Source (read-only)
None in persona (new work). Design §4.

## Tasks
- [ ] Runtime counter (calls, errors, units by tool), flushed every 60 s and on shutdown; at-least-once with idempotency key per flush.
- [ ] `usage_records` upsert (additive); per-period availability from probes.
- [ ] Probe cron (Vercel), `CRON_SECRET` bearer; two failed probes open an incident, recovery resolves it.
- [ ] Find out whether NitroCloud exposes per-app metrics; if so, reconcile against the push.
- [ ] Maintain shows measured usage and availability; "No usage recorded yet" only when truly empty.
- [ ] **Agency running costs (D17):** per workspace and month, sum hosting and model cost per solution (internal; never on client-facing pages). Show it in Billing as the agency's cost, next to revenue.
- [ ] **Spending limit and threshold alerts (D17):** the agency sets a monthly limit. Alerts at 50%, 80% and 100% (decided by the owner, 2026-12-08, [v34 plan §7](../v34/00-scope-change.md)) as an in-app banner on Home/Billing and an email (M24, or a log line until then). Each threshold alerts once per month. At 100%: alert only for deployed client solutions (never cut a live client off silently); new model calls in Studios itself (test chat, LLM tasks) fall back to the scripted/deterministic path.
- [ ] **(PM)** What counts as a billable unit per template; until answered Billing stays "Projected".

## Honesty labels removed by this milestone
Maintain "No usage recorded yet" becomes data-driven; Billing basis "Simulated" for releases with real usage.

## Done when
- [ ] A deployed solution's usage and availability appear in Maintain from real traffic, and a stopped server opens an incident within 30 minutes.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
