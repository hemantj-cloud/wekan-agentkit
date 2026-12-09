# M47: Existing records on retired template ids (mapping and backfill)

**Status:** Done · **Started:** 2026-12-09 · **Completed:** 2026-12-09
**Depends on:** M44 (K2) · **Closes:** TD-T6 · **Unlocks:** M48 release

## What exists (read-only counts, 2026-12-09)

| Database | Work records by template | Proposals | Shared | Live releases |
|---|---|---|---|---|
| `agentkit` (production) | `briefing` 1 | 0 | 0 | 0 |
| `agentkit_dev` | `knowledge` 4, `leads` 7, `requests` 2, `shopify` 2 | 28 | 25 | 5 |

Open onboarding drafts also carry a `templateId` (production: `knowledge` 44, none 56).

## The mapping

| Retired id | Becomes | Why |
|---|---|---|
| `knowledge` | `database-connector` | Staff answers from company data |
| `briefing` | `database-connector` | Reports and aggregates from the client's own data |
| `requests` | `approved-actions` (`quote-desk` when its quote capability was on) | Approval of changes; quotes |
| `reactivation` | `operations-desk` | Customer and order context from CRM |
| `leads` | `operations-desk` | Customer enquiries handled by staff with CRM context |
| `onboarding` | `api-connector` | A connection to the client's own system |
| `shopify` | `saas-app` | An app in the ChatGPT directory |

## Rules

- **Read path first (no data change needed to stay safe):** `templateById` follows `legacyTemplateIds`, so every stored record renders and nothing is silently dropped.
- **Backfill** (`backend/scripts/backfill-templates.ts`, `--dry-run`, `--prod`, idempotent): rewrites `work.template_id`, resets the capabilities to the new template's defaults (old capability ids mean nothing there), clears stored test results (the fingerprint changed), appends a log line "Template replaced: X → Y (Phase 2b)", and maps open onboarding drafts' `templateId`, `selected`, `estimates`, `caps` and `playground` keys.
- **Shared proposal versions are never touched** (the DB trigger would refuse anyway). Their items keep the old id and name; they still render through the legacy map. An approved agreement becomes stale because the scope fingerprint changed, which is honest: the solution changed, so a new version needs approval.
- Unshared proposal drafts (not `shared_at`) are left too; they are rebuilt from the work records on the next edit.
- **New writes accept only kit ids** (`TemplateIdSchema`); legacy ids are rejected with 400. This closes TD-T6.

## Tasks

| # | Task | Files | Check |
|---|---|---|---|
| D1 | `legacyTemplateIds`, `templateById` follows it, `TemplateIdSchema` | `catalogue.ts`, `api/schemas.ts`, backend routes | Domain + backend tests |
| D2 | `mapLegacyWork(work)` and `mapLegacyDraft(draft)` in the domain (pure, tested) | `packages/domain/src/legacy.ts` | Tests: idempotent; shared proposals untouched |
| D3 | Backfill script with `--dry-run` / `--prod` | `backend/scripts/backfill-templates.ts` | Dry run on dev and prod; real run on dev; output in the log below |
| D4 | Run on production after the deploy's pg_dump backup (M48) | – | Dry-run output in the final report |

## Decided here

| # | Decision | Why | Slack question for Dutta |
|---|---|---|---|
| M47-1 | Map, don't delete: each retired id becomes the nearest kit template (table above). | Deleting an agency's clients' work is irreversible; production has one record. | Is the mapping of old solutions to new templates acceptable, especially Lead desk → Operations Desk and Shopify app → SaaS App Starter? The alternative is archiving them. |
| M47-2 | Shared proposal versions stay as they were, old name included; approved agreements on mapped work become stale. | A shared version never changes (invariant). | – |
| M47-3 | Open onboarding drafts are re-keyed to the kit ids and lose their old playground sessions; mapped solutions' saved sandbox sessions start fresh (their configuration key names the new template). | The old conversations can't be resumed on a different desk. | – |
| M47-4 | Drafts are also mapped on read and write (`putDraft`/`toDraft`), so a draft the backfill missed (written mid-deploy) is still safe. | The read path stays safe without the backfill. | – |

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Counted records on dev and production (read-only). Plan written. | D1–D3 |
| 2026-12-09 | D4 on production after PR #7 merged and `pg_dump` (`backups/agentkit-prod-20261209-093258.dump`, 18 tables with data). Dry run: `briefing → database-connector [stage build]: 1`, 45 drafts re-keyed. `--prod`: the same; then a dry run found 0 to map and 0 solutions on retired ids. Proposals, decisions and revisions untouched (production had none). | Done |
| 2026-12-09 | D1–D3 done (`82d1951`, `742a37f`). Dev dry run: 15 of 15 solutions would map (`knowledge → database-connector` 4, `leads → operations-desk` 7, `requests → approved-actions` 2, `shopify → saas-app` 2), 93 drafts re-keyed. Real run on dev: same counts, 0 left on retired ids; second dry run: 0 to map (idempotent). | D4 at release |
