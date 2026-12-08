# M29: Extend Booking, Quotation and Reporting

**Status:** Not started · **Started:** – · **Completed:** –
**Paused (2026-12-08, D20):** re-planned on the v34 catalogue after [M32](M32-domain-resync-v34.md).
**Depends on:** M28 · **Unlocks:** M30
**Plan:** [../templates-expansion/00-plan.md](../templates-expansion/00-plan.md) §2, §5

All new capabilities ship `on: false`, so existing solutions keep their fingerprint and test results.

## Tasks
- [ ] `leads`: `services` (service cards, `list_services`) and `reschedule` (`reschedule_booking`, consequential). Demo turns, test expectations, discovery signals for service menus.
- [ ] `requests.quote`: configurator step (`configure_product`), so a quote can start from options and quantities. Prices come only from the price book (PDF: "the LLM should not determine prices").
- [ ] `briefing`: `dashboard` capability (`render_dashboard`): demo shows a chart with drill-down from sample data, labelled simulated. Follows the `dataviz` and design-system rules.
- [ ] Framing for each (as `knowledge.data` and `requests.quote` do) where the extension changes the pitch; recorded clips `<id>-<cap>` where it does.
- [ ] Existing solution fingerprints unchanged (test).

## Done when
- [ ] Each extension can be switched on in Build, tested, demoed and shared.
- [ ] Definition of done; CI green; deployed.

## Session log
| Date | Done | Next |
|---|---|---|
