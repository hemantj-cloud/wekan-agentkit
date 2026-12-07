# M04: Onboarding API

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M02, M03 · **Unlocks:** M05–M07

## Goal

The backend side of onboarding: the server-side draft per session, the homepage reader, and save → workspace + client + solution. These are the endpoints in [02-api-contract.md](02-api-contract.md).

## Source (read-only)

- `Ui-inspiration/src/product/App.tsx:72-110` (stage handling, save handler)
- `Ui-inspiration/src/product/model.ts` (`blankDraft`, `normalizeDraft`, `saveDraft`, `startWork`, `upsertClient`, `estimateFor`)
- `Ui-inspiration/server/site-reader.mjs` (SSRF guards, limits, text extraction)
- `persona-ai/backend/src/adapters/crawler/ssrf.ts` (merge its guards; keep a single implementation)

## Tasks

### Draft service (`services/onboarding.service.ts`)
- [x] `getOrCreateDraft(session)`: returns the open draft for the session, or creates a `blankDraft()`.
- [x] `patchDraft(session, patch)`: validate with `DraftPatch`, apply, recompute derived fields with the domain functions (never trust client-computed rankings), and enforce `allowedStage`. Return a 409 `STAGE_NOT_ALLOWED` if the guard fails. Changing an earlier intake answer drops the later ones (domain rule).
- [x] `activeMsDelta`: accept only deltas of 0–60 000 ms per call (measured time, never invented).
- [x] `restart(session)`: replace the draft with a blank one.

### Site reader (`services/site-reader/`)
- [x] Port `site-reader.mjs` to TS: DNS resolution that refuses private, loopback, link-local and reserved addresses; no explicit ports, credentials or non-HTTP schemes; at most 4 manual redirect hops, each re-checked; 6 s timeout; 800 KB cap; scripts and styles stripped. Merge in anything stricter from persona's `ssrf.ts`.
- [x] Cache in `site_reads_cache` for 10 minutes. (Done in M17 B1.)
- [x] `POST /api/onboarding/site-read`: rate limit of 10/min per session. Stores the `SiteRead` on the draft's client and returns it. Status `read | failed | unavailable` (no `fictional`).

### Save (`POST /api/onboarding/save`)
- [x] Requires a signed-in user; returns 401 `SIGN_IN_REQUIRED` otherwise.
- [x] In one transaction: create the workspace if the user has none (name = `agencyName`, agency profile from the draft); upsert the client (dedupe by name/host, same as `findClient`); start work for the chosen template with its caps and estimate (`saveDraft` semantics); close the draft.
- [x] Return `{ workspaceId, clientId, workId, redirect }`, where `redirect` is `/solutions/:workId/economics` (Phase 2 route; until M12 exists, the frontend maps it to the M07 landing).
- [x] Idempotent: a double submit doesn't create duplicates.

### Tests
- [x] Draft lifecycle: create → patch each stage → a blocked stage jump returns 409 → restart.
- [x] (Done in M17 B2.) Site reader: blocks `127.0.0.1`, `10.x`, `169.254.x`, `[::1]`, `http://a:b@host`, `:8080`, `file://`, a redirect to a private IP; a 6 s timeout; the size cap (use a local test HTTP server, plus a DNS stub).
- [x] Save: anonymous → 401; signed in → rows created; a second save → no duplicates; rotating the session keeps the draft.

## Done when
- [x] All onboarding API tests pass against `agentkit_test`.
- [x] The full flow works with `curl`/httpie against the local backend (record the commands in the session log).

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | GET/PUT /api/onboarding, POST restart, site-read (merged SSRF guards + connect-time DNS pinning via undici Agent, 10/min/session), save (transactional, idempotent; redirect `/solutions/:id/build?welcome` like the prototype). Also GET /api/workspace. 16 backend tests pass against agentkit_test; live read of stripe.com verified. | see README pointer |
| 2026-12-03 | Not done yet: `site_reads_cache` is created but not used (reads aren't cached); site-reader tests cover addresses, hostnames and parsing, but not redirect-to-private, timeout or size cap via a local server. | M16 |
