# Phase 3 design: from simulated solutions to real MCP servers

**Written:** 2026-12-07 (M17 A3) · **Status:** proposed, the basis for M18–M26
**v34 roadmap (2026-12-08):** still the plan for making simulations real, after the v34 rebuild (D20). Changes: NitroCloud's deploy API is persona-ai's undocumented Studio API, production URL and 10-app cap pending (M19); a shared `sandbox` data driver (M18); model plumbing in the `ai/` service (M34); production deploy needs an approved proposal (M38). See [../v34/00-scope-change.md](../v34/00-scope-change.md) §5.
**Sources read (read-only):** `persona-ai/backend/src/services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`, `persona-ai/mcp-template/` (README, `app.module.ts`, `config/flags.ts`, `api/client.ts`, controllers).

This note covers four things: how one agentkit solution becomes one MCP server bundle, how that fits today's deploy state machine, how usage and health come back, and moving releases, usage and incidents out of `work.data`. Business rules that wait on the PM (M17 A4) are marked **(PM)**. They are not designed here.

## 1. What persona-ai does today

| Piece | What it does | Keep / change for agentkit |
|---|---|---|
| `mcp-template/` | One `@nitrostack/core` app. `CodeModeTransform` exposes `search` / `get_schema` / `execute` (QuickJS sandbox) plus a few `alwaysVisible` tools. Controllers are registered statically, and tools are gated by creator flags fetched from the backend. All data goes through `api/client.ts` to the backend REST API with a `mcp_live_` key. There is no database access of its own. | **Keep the shape.** One runtime, gated per solution. The server never touches the DB and calls agentkit's API with a per-release key. |
| `utils/mcp-bundler.ts` | Zips the template directory in memory (`archiver`), skipping `node_modules`, `dist` and `.env`. Locates the directory by guessing several relative paths. | **Keep the zip step.** Resolve the runtime path once at build time (the Vercel bundle must include it). Add one generated `solution.json` per release. |
| `adapters/nitrocloud.adapter.ts` | REST client for NitroCloud: organizations, apps, `deployments/presign` (env vars go here), S3 upload, `upload-complete`, `confirm`, `status`. Bearer = user token, falling back to the platform key on 401. | **Port.** Use the platform key only (agentkit has no NitroCloud users). Drop the 401 fallback and the default `test-nitro-key`. **Drop the direct-MongoDB "failsafe"** that rewrites NitroCloud's own `studio_deployments`. Clear a stuck pending deploy through the `reject` API only. |
| `services/deploy.service.ts` | `executeDeploy` returns an instant "direct" endpoint (a made-up URL). `executeNitroCloudPromotion` runs the whole pipeline in one request and polls status for up to 2 minutes. | **Don't copy the "direct" mode**, because it reports "live" without running anything. Split the pipeline into bounded steps (§3) so that one request never waits on a build. |

## 2. One solution → one MCP server bundle

A **solution** is one `work` row: a template, a `Config` (capabilities, assistant name, contact, approval, data access, connections) and an estimate (including the model). Releases already freeze `config` and `model` and carry the config `fingerprint`.

**Runtime (R2, M18).** `agentkit/mcp-runtime/` is a new npm workspace, adapted from `persona-ai/mcp-template` and not imported from it.

- One controller per **template** (7), with one tool per catalogue capability. The `tool` names already exist in `catalogue.ts` (`search_documents`, `book_meeting`, `create_ticket`, …). The catalogue stays the single source of truth. The runtime reads the tool list from `@agentkit/domain` at build time, so names can't drift.
- Gating: at start-up the runtime reads `solution.json` and registers only the template's controller. It then hides tools whose capability is off, just as persona gates on creator flags, but the flags come from the frozen release config instead of a live backend call. Changing the config therefore needs a new release, which is the same rule as the test fingerprint.
- `CodeModeTransform` stays. `alwaysVisible` = the template's `core: true` capabilities.
- `consequential: true` tools (book, file a ticket, update a record) honour `config.approval`: they return a proposed action and only act on a confirmed second call. This matches the "booked only after approval" tests in the suite.
- Integrations: tools call agentkit's API (`/api/runtime/...`) with the release key. The API holds the encrypted per-client OAuth tokens (R5/R6) and calls Google etc. The runtime never sees a refresh token.

**Bundle for one release** = runtime source (zipped as persona does) + generated `solution.json`:

```json
{ "workId": "…", "release": 3, "fingerprint": "…", "templateId": "leads",
  "capabilities": ["qualify", "book"], "assistantName": "…", "contact": "…",
  "approval": true, "dataAccess": false, "model": "…", "connections": { "calendar": "live" } }
```

Built from `release.config`, never the draft, so Verify checks what was deployed. Environment variables passed at presign: `AGENTKIT_API_URL`, `AGENTKIT_RELEASE_KEY` (a `mcp_live_…`-style key, shown to nobody, stored only as a SHA-256 hash), `WORK_ID`, `RELEASE_VERSION`, and the model provider key. The agency pays model usage (D17), so this is the platform's key, and usage is attributed to the workspace through the release key. The bundle's SHA-256 is stored on the release.

**NitroCloud layout.** There is one NitroCloud organization for agentkit (persona's prod environment, decided in A2) and one NitroCloud **app per solution** (slug `ak-<first 12 of workId>`). Each release is one NitroCloud deployment of that app. The agency pays hosting (D17). Costs are attributed per workspace from our own records, so per-agency NitroCloud organizations aren't needed for billing. Revisit only if NitroCloud limits or isolation require them.

## 3. Mapping onto begin / advance / verify

The four `deploySteps` and the API stay. `POST /releases` = `beginDeploy`, `POST /releases/:v/advance` runs one step, `POST /releases/:v/verify` checks the deployed config. A new server-side **driver** does the real work behind `advanceDeploy`:

| Step (`deploySteps[i]`) | Simulated driver (today) | NitroCloud driver (R1) |
|---|---|---|
| 0 Package the configuration | advance | Build `solution.json` from `release.config`, zip the runtime, store `bundleSha256`. Deterministic, so a resume rebuilds the same bundle. |
| 1 Provision hosting | advance | Ensure the org and the app (create, or find by slug). Store `remote.appId`. Idempotent. |
| 2 Apply connections and secrets | advance | Check that every required connection is `live` (else fail here with the integration named). Mint the release key (hash stored). Presign with the env vars, PUT the zip, `upload-complete`, `confirm`. Store `remote.studioDeploymentId`. If NitroCloud reports a pending deployment for this app, `reject` it, but only if it's ours. |
| 3 Post-deployment health check | advance | **Poll once per call**: `GET deployments/:id/status`. While it's building, return `{ pending: true }` without moving the step (the client already paces calls; it waits 3 s and calls again, with a 5-minute cap and then failure). When it's live: `initialize` + `tools/list` on `serviceUrl/mcp`, and the tool list must equal the enabled capabilities. Then `status = 'live'`. |

- **Bounded requests.** Each `advance` does one short step (presign + upload is the largest, a few hundred KB), so Vercel's function limit is never at risk. persona's 2-minute in-request poll is not copied.
- **Resume** keeps today's rule: same fingerprint and the release is failed or deploying → resume at `release.step`. Steps 0–2 are idempotent. Step 2 re-presigns if the old upload never completed.
- **Superseding.** When a new release goes live, the previous release's key is revoked (hash deleted). NitroCloud replaces the running revision in place, because it's the same app.
- **Config changed mid-deploy** (existing 409 `CONFIG_CHANGED`): also `reject` the pending NitroCloud deployment.
- **Practice failure** (`fail: true`) stays available only with the simulated driver.
- **Driver choice:** `DEPLOY_DRIVER=simulated|nitrocloud` (default simulated), and each release stores the `driver` it ran with. The "Simulated deployment" labels are driven by `release.driver === 'simulated'`, so they disappear only for releases that really ran (product invariant).
- **Verify** adds one real check: the deployed `serviceUrl` answers `tools/list` with the release's tools, and a template journey runs through `execute` against sandbox data. The existing checks stay: health, fingerprint match, customer journey.
- **Teardown:** deleting a solution or a workspace deletes its NitroCloud app (best effort, logged). The NitroCloud adapter must expose `deleteApp`. persona doesn't have it yet; confirm the endpoint in R1.

## 4. How usage and health come back

There are two independent signals, so one can be checked against the other.

1. **Push from the runtime (primary, R10).** Every tool call is counted inside the runtime and flushed every 60 s (and on shutdown) to `POST /api/runtime/usage` with the release key: `{ period: 'YYYY-MM', calls, errors, units, byTool }`. The API upserts `usage_records` (work, release, period). **Units** are the template's value-model unit (conversations, bookings, …). Which tool calls count as a billable unit is a pricing rule **(PM)**. Until it's answered, units = completed journeys, and Billing keeps its "Projected" basis.
2. **Pull health (R10).** A Vercel cron (every 15 min; the daily cleanup cron stays) calls `initialize` on each live release's `serviceUrl/mcp` and records up or down per probe. `availability` per period = successful probes ÷ probes. If NitroCloud exposes per-app metrics, they replace or confirm the probe. persona has no such client, so finding out is the first task of R10.
3. **Incidents.** Opened automatically when (a) two consecutive probes fail ("Server not responding"), or (b) an integration call through `/api/runtime/*` gets an auth error (token revoked or expired; `integration` is set, and "Reconnect" re-runs OAuth). They are resolved automatically when probes recover, or when the reconnect succeeds and a test call passes. `health(w)` in the domain keeps its logic and only changes where the data comes from.

## 5. Decision: releases, usage and incidents move to tables

**Decision: move them.** `tests`, `log`, `progress`, `config` and `estimate` stay in `work.data` for now.

Why: (a) usage arrives from outside, per period and concurrently (runtime flushes, cron probes). Read-modify-write of one JSONB document under a row lock would serialise every write per solution and lose updates. (b) Billing ("only verified live releases") and Home's priority need queries across work rows. (c) The release key hash and NitroCloud ids need unique indexes. (d) Each `work.data` grows without bound with monthly usage.

**Tables** (Drizzle, generated migration):

- `releases`: `id uuid pk`, `work_id fk cascade`, `workspace_id`, `version int`, `env text`, `status text`, `step int`, `failed_step int null`, `fingerprint text`, `config jsonb`, `model text`, `driver text default 'simulated'`, `remote jsonb` (appId, studioDeploymentId, serviceUrl, bundleSha256), `verification jsonb null`, `started_at`, `finished_at null`. Unique `(work_id, version)`, index `(workspace_id, status)`.
- `release_keys`: `release_id fk cascade`, `key_hash text unique`, `created_at`, `revoked_at null`.
- `usage_records`: `work_id fk cascade`, `workspace_id`, `release_version int null`, `period text` (`YYYY-MM`), `units int`, `errors int`, `calls int`, `probes int`, `probes_ok int`, `availability real`, `updated_at`. Unique `(work_id, period)`. Writes are `INSERT … ON CONFLICT DO UPDATE SET units = usage_records.units + excluded.units`.
- `incidents`: `id uuid pk`, `work_id fk cascade`, `workspace_id`, `title`, `detail`, `integration null`, `opened`, `reconnected bool`, `resolved null`, `source text` (`probe` | `integration` | `legacy`). Partial index on open incidents.

**The domain stays pure.** `services/workspace.ts` assembles the domain `Work` (with `releases`, `usage`, `incidents` arrays) from the rows, so `beginDeploy`, `advanceDeploy`, `verifyRelease`, `health`, `priority` and billing don't change. Writes go back as row upserts in the same transaction that updates `work` (row lock on `work` as today).

**Migration plan** (in M19, before any real deploy writes):

1. `db:generate` the four tables. Apply to `agentkit_dev`, then `agentkit_test`, then CI. These are additive only.
2. `backend/scripts/migrate-work-jsonb.ts` (idempotent, `--dry-run` by default, `--prod` like `migrate.ts`): for each `work` row, insert `data.releases[]` → `releases` (`driver = 'simulated'`), `data.usage[]` → `usage_records`, `data.incidents[]` → `incidents` (`source = 'legacy'`), all `ON CONFLICT DO NOTHING`. It prints counts per table and per workspace, never data.
3. **Dual-read release:** the API reads the tables. When a work has no rows yet, it falls back to the JSONB arrays, and writes go to the tables only. Deploy this, run step 2 on prod, then compare counts (script `--verify`: JSONB counts = table counts per work).
4. **Cleanup release:** remove the fallback, and a data migration strips `releases`/`usage`/`incidents` from `work.data`. It's a separate deploy, run only after `--verify` passes on prod. Back up first with a Neon branch of `agentkit`. Never destructive SQL on prod without that branch.

## 6. Order and milestones

Order, proposed in M17 A4 and pending PM confirmation: **R2 → R1 → R5/R6 → R10 → R9 → R3/R4 → R7 → R8 → R11**.

| Milestone | Feature | Starts with |
|---|---|---|
| [M18](../screens_and_routes/M18-mcp-runtime.md) | R2 MCP runtime per template | `mcp-runtime` workspace, `leads` template end to end locally |
| [M19](../screens_and_routes/M19-real-deploy.md) | R1 real deploy on NitroCloud + §5 tables | tables + JSONB migration, then the NitroCloud driver |
| [M20](../screens_and_routes/M20-google-calendar-drive.md) | R5/R6 Google Calendar and Drive | encrypted token store |
| [M21](../screens_and_routes/M21-usage-and-health.md) | R10 usage and health | runtime usage push |
| [M22](../screens_and_routes/M22-live-model-chat.md) | R9 live model in test chat | OpenRouter client with spend cap |
| [M23](../screens_and_routes/M23-knowledge-and-crawl.md) | R3/R4 knowledge ingestion, crawl, `client_files` | blob storage choice |
| [M24](../screens_and_routes/M24-email.md) | R7 email | MailerSend adapter |
| [M25](../screens_and_routes/M25-other-integrations.md) | R8 other integrations | connector interface + first two |
| [M26](../screens_and_routes/M26-invoicing.md) | R11 invoicing | payments provider decision **(PM)** |

## 7. Open questions (not blocking M18)

- ~~Who pays hosting and model usage~~ **Decided 2026-12-07 (D17):** the agency pays, with spending limits and threshold alerts (M21, M22). Open: alert-only or hard stop at 100% for live client solutions **(PM)**.
- **(PM)** Live client accounts before signing, or sandbox only. This decides whether M20 allows `live` connections on undeployed work.
- **(PM)** What counts as a billable unit per template.
- **(R1 discovery)** NitroCloud `deleteApp` and per-app metrics endpoints, and whether a deploy can be cancelled after `confirm`.
- **(Google)** Drive is a restricted scope and needs verification (weeks). Calendar can ship first.
