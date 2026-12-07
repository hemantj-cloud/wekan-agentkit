# M25: Other integrations (Phase 3, R8)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M20 · **Unlocks:** –
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `/api/runtime/<integration>/*` | one connector per integration behind a common interface |

## Source (read-only)
None in persona (only Calendar, Drive, GitHub).

## Tasks
- [ ] Connector interface (auth kind, scopes, test call, revoke) generalised from M20.
- [ ] Priority order by template demand: Gmail, Sheets, HubSpot, Shopify, Slack, then WhatsApp, Zendesk, Odoo, Calendly, MySQL, Postgres.
- [ ] Each connector: OAuth/API key storage (encrypted), sandbox fallback, revocation → incident, logo never implies a live connection until `live`.

## Honesty labels removed by this milestone
Build › Integrations "Sandbox · simulated" per connector shipped.

## Done when
- [ ] Each shipped connector passes its template's critical tests against a real test account.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
