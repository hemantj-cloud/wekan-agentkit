# M02: Database and sessions

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M01 · **Unlocks:** M03, M04

## Goal

Connect the backend to the real Neon database using persona-ai's credentials, in an **isolated agentkit database** (decision D6). Define the schema with Drizzle, generate migrations, and implement server-side sessions.

## Source (read-only)

- `persona-ai/backend/.env`: **only** the `DATABASE_URL` / `DATABASE_URL_UNPOOLED` values (copy them into `agentkit/backend/.env`; never print or commit them)
- `persona-ai/backend/src/db/index.ts` (the Drizzle + `@neondatabase/serverless` setup; **drop** its hardcoded fallback connection string)
- `Ui-inspiration/src/product/model.ts` (types that shape the tables)

## Tasks

### Connection
- [x] Copy `DATABASE_URL` and `DATABASE_URL_UNPOOLED` from `persona-ai/backend/.env` into `agentkit/backend/.env`, and confirm it is gitignored.
- [x] Using the unpooled URL, check whether the role can `CREATE DATABASE`. If it can, create `agentkit` and `agentkit_test` on the same endpoint and point `DATABASE_URL`/`DATABASE_URL_UNPOOLED`/`TEST_DATABASE_URL` at them (same host and credentials, different database name). If it can't, use the schema `agentkit` (and `agentkit_test`) in `neondb` and set `search_path` via Drizzle `pgSchema`. Record which one was used in the session log.
- [x] **Never** run DDL against persona's `public` schema in `neondb`. Add a startup assertion that the current database/schema is the agentkit one.
- [x] `db/client.ts`: neon-http (or the pool for transactions) via drizzle; `GET /api/health` reports `db: up/down`.

### Schema (`db/schema/*.ts`) + drizzle-kit
- [x] `users`: id (uuid), google_sub (unique), email, name, picture_url, created_at, last_login_at.
- [x] `sessions`: id_hash (pk), user_id (nullable fk), created_at, last_seen_at, expires_at, user_agent_hash.
- [x] `oauth_states`: nonce_hash, session_id_hash, return_to, expires_at (10 min). Or a signed stateless state; record the choice.
- [x] `onboarding_drafts`: id, session_id_hash (unique while open), user_id (nullable), workspace_id (nullable, for the Phase 2 intake), stage, data jsonb (validated `Draft`), active_ms, created_at, updated_at.
- [x] `workspaces`: id, owner_user_id, name, agency jsonb (focus, developers), created_at.
- [x] `clients`: id, workspace_id, name, website, note, told jsonb, answers jsonb, links jsonb, site jsonb (`SiteRead`), created_at, updated_at.
- [x] ~~`client_files`: id, client_id, name, size, mime, text~~ **Moved to Phase 3 R3 ([M23](M23-knowledge-and-crawl.md))** on 2026-12-07 (M17 B9): files need blob storage, which arrives with knowledge ingestion. Until then they stay as bounded text in `clients.data.files`.
- [x] `work`: id, workspace_id, client_id, template_id, stage, config jsonb, estimate jsonb, caps jsonb, progress jsonb, tests jsonb, previewed, created_at, updated_at. Phase 2 adds `releases`, `usage`, `incidents`, `expenses`, `work_log`; create them now only if they're cheap, otherwise in their milestones.
- [x] `site_reads_cache`: url_hash, result jsonb, fetched_at (10-minute TTL, the prototype rule).
- [x] `drizzle.config.ts` + `npm run db:generate` / `db:migrate` (-w backend). Run the migrations on `agentkit` and `agentkit_test`.

### Sessions (`auth/session.ts`)
- [x] Fastify plugin: read the `wk_sid` cookie and look up the session by SHA-256. Create an anonymous session lazily (only on routes that need one). Sliding expiry of 30 days. `request.session` / `request.user`.
- [x] `rotateSession(userId)`: a new id, the old row deleted, and the open draft re-pointed.
- [x] Cookie flags per [02-api-contract.md](02-api-contract.md); `Secure` when `NODE_ENV=production`.
- [x] `SESSION_SECRET`: generate a new random value (do **not** reuse persona's `JWT_SECRET`), used for HMAC of the state and for any signed values.
- [x] Cleanup of expired sessions and drafts (an on-request sweep, or a Vercel cron later).

### Tests
- [x] A vitest setup that migrates and truncates `agentkit_test` between files.
- [x] Session tests: anonymous creation, lookup, expiry, rotation that keeps the draft.

## Done when
- [x] `/api/health` reports `db: up` locally against Neon.
- [x] Migrations are applied to `agentkit` and `agentkit_test`; persona's tables are untouched (checked by listing the tables in persona's schema before and after).
- [x] Session tests pass.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Created `agentkit` and `agentkit_test` databases on persona's Neon endpoint (CREATE DATABASE allowed). Drizzle schema + drizzle-kit migration 0000 applied to both. Driver: node-postgres (`pg`) instead of neon-http (transactions, works on Vercel). Server refuses any DB other than agentkit/agentkit_test. Sessions: `wk_sid` httpOnly, SHA-256 stored, 30-day sliding, rotation keeps the draft. Rate limits stored in Postgres. | see README pointer |
| 2026-12-03 | `client_files` table not created: files are kept as bounded text inside `clients.data` (jsonb) until blob storage is added. Session cleanup runs on about 5% of sign-ins (no cron yet). | M16 |
| 2026-12-05 | Added `agentkit_dev` for local work (created + migrated); local `.env` now points there. Production `agentkit` migrated via `db:migrate -- --prod`. Verified: local drafts land in agentkit_dev, live data stays in agentkit. | M09 |
