# M13: Solution II (preview, deploy, verify, maintain) (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M12 · **Unlocks:** M14

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `solutions/:id/preview` | `/solutions/:workId/preview` | `PATCH /api/work/:id` (previewed) |
| `solutions/:id/deploy?focus=` | `/solutions/:workId/deploy?focus=` | `POST /api/work/:id/releases`, `POST /api/work/:id/releases/:v/advance` |
| `solutions/:id/verify` | `/solutions/:workId/verify` | `POST /api/work/:id/releases/:v/verify` |
| `solutions/:id/maintain` | `/solutions/:workId/maintain` | `GET /api/work/:id` (health, usage, incidents, log), `PATCH` incident |

## Source (read-only)
- `Ui-inspiration/src/product/Solution.tsx:287-482`, `model.ts:262-372`

## Tasks

### Backend
- [ ] `releases`, `usage`, `incidents` tables; the deploy state machine from the domain (`beginDeploy`/`advanceDeploy`/`verifyRelease`) runs server-side. A failed release resumes at its failed step with the same version; an unchanged live config is a no-op; a new version supersedes the old one only after verification.
- [ ] Deploy refuses with 409 unless the server-side `deployable(work)` is true.
- [ ] The deploy is a **labelled simulation** until the real deploy service is ported (persona `services/deploy.service.ts`, `utils/mcp-bundler.ts`, `adapters/nitrocloud.adapter.ts`, `mcp-template/`).

### Frontend
- [ ] Preview (M06 `Demo`), Deploy (environments, 4 steps, failure + resume, history), Verify, Maintain (health, `Spark`, incidents, log, maintenance steps).
- [ ] **No** "Simulate an incident" or "Simulate a week of traffic". Usage starts empty: "No usage recorded yet".

## Done when
- [ ] Test → Preview → Deploy → Verify → Maintain works and is persisted; a failed deploy resumes correctly; all simulated parts are labelled.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
