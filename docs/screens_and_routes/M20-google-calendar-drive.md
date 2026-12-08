# M20: Google Calendar and Drive connections (Phase 3, R5/R6)

**Status:** Not started · **Started:** – · **Completed:** –
**Decided (owner, 2026-12-08, [v34 plan §7](../v34/00-scope-change.md)):** live client connections only after the current proposal is approved (sandbox before, A4-3). **Start Google's Drive restricted-scope verification now** (it takes weeks; owner/PM action, Q4); Calendar can launch first.
**Depends on:** M19 · **Unlocks:** M23
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `GET /api/integrations/google/start?work=&kind=calendar\|drive`, callback | per-client OAuth, state-signed |
| `DELETE /api/work/:id/connections/:integration` | disconnect + revoke |
| `/api/runtime/calendar/*`, `/api/runtime/drive/*` | the runtime's only path to Google |

## Source (read-only)
- `persona-ai/backend/src/adapters/calendar/google-calendar.driver.ts`, `routes/integrations.routes.ts`, `services/rag/connectors/drive.ts`, `utils/crypto.ts`

## Tasks
- [ ] `integration_tokens` table (work, integration, encrypted refresh token, scopes, account email, status); AES-256-GCM with `INTEGRATION_ENCRYPTION_KEY` (agentkit's own key).
- [ ] OAuth start/callback on the existing Google client with incremental scopes; state carries work id + CSRF nonce; callback multiplexed with sign-in by state.
- [ ] `Connection` gains `'live'`; the fingerprint already includes connections, so connecting invalidates tests (existing rule).
- [ ] Calendar: free/busy + create event (with approval) via the runtime endpoints.
- [ ] Drive: list approved folders, read files (read-only scope); Google verification for the restricted scope started.
- [ ] Revocation detected → incident with `integration` set; "Reconnect" re-runs OAuth.
- [ ] **(PM)** Whether `live` connections are allowed before the client signs; until answered, `live` only after "Client said yes".

## Honesty labels removed by this milestone
Build › Integrations "Sandbox · simulated" and the sandbox connect wait, for Calendar and Drive; Maintain "Reconnect (sandbox · simulated)".

## Done when
- [ ] A deployed Lead & Booking solution books a real event (after approval) on a connected test calendar.
- [ ] Tokens are encrypted at rest, never logged, never sent to the runtime.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
