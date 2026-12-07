# M24: Email sending (Phase 3, R7)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M19 · **Unlocks:** –
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `/api/runtime/email/send` | follow-ups and reminders from the Reactivation template, with consent checks |

## Source (read-only)
- `persona-ai/backend/src/services/email/`, `adapters/email/` (MailerSend, Zoho fallback)

## Tasks
- [ ] MailerSend adapter with `MAILERSEND_*` settings (copied in M17 A2); Zoho fallback optional.
- [ ] Consent rules from the template enforced server-side; unsubscribe link; suppression list table.
- [ ] Sender domain/address decision recorded (persona's settings reused for now).
- [ ] Rate limits per solution; bounces open an incident.

## Honesty labels removed by this milestone
Reactivation template's email sandbox label.

## Done when
- [ ] A deployed Reactivation solution sends a consented follow-up to a test address and honours unsubscribe.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
