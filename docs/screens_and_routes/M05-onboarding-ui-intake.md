# M05: Onboarding UI I (client → reading → questions → extra)

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M04 · **Unlocks:** M06

## Routes

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `#/` | `/` | `GET /api/onboarding`, `PATCH` |
| `#/start` | `/start` | `GET /api/onboarding` |
| `#/start/reading` | `/start/reading` | `POST /api/onboarding/site-read` |
| `#/start/questions` | `/start/questions` | `PATCH` |
| `#/start/extra` | `/start/extra` | `PATCH` |

## Source (read-only)

- `Ui-inspiration/src/product/Onboarding.tsx:1-330` (`useElapsedTime`, the `Onboarding` frame, `ClientStep`, `siteSummary`, `ReadingStep`, `QuestionStep`, `ExtraStep`)
- `Ui-inspiration/src/product/App.tsx:72-84,117-120` (step routing, restart dialog)
- Onboarding CSS in `wekan.css`/`product.css`; screenshots in `review/v9`, `review/onboarding`

## Tasks

### Frame and routing
- [x] `features/onboarding/OnboardingRoute.tsx`: loads the draft with `getDraft()` (a skeleton that reserves its space while loading), applies `allowedStage` from the domain, and redirects (replace) to the furthest allowed stage. Navigating to a stage sends `PATCH {stage}`.
- [x] The `Onboarding` frame (header, progress, `Dock` with one `--cta`, `TopbarSlot`), with `variant: 'onboarding' | 'workspace'` kept for Phase 2.
- [x] `useElapsedTime` sends `activeMsDelta` with patches (visible tab, input in the last 30 s, whole seconds).
- [x] Save state: debounced patches for typing; an inline "Saving… / Saved / Couldn't save, retry" status; nothing is lost on refresh.
- [x] The "Restart onboarding" dialog → `POST /api/onboarding/restart`.
- [x] `/` with a signed-in user who has a workspace and no open draft → `/home`.

### Client (`/`)
- [x] Name + website, validation (`hostOf`), errors.
- [x] **No** `FillDemo` / `sampleClients` / `illustrative` flag.

### Reading (`/start/reading`)
- [x] Calls `site-read`; covers loading (reserved space), success summary, failed (with a reason and a retry), "continue without the website", and offline.
- [x] **No** prepared or fictional read branches.

### Questions (`/start/questions`)
- [x] 1–3 adaptive questions from the domain. Answers are saved via PATCH; changing an earlier answer drops the later ones (the server confirms).
- [x] **No** `demoAnswer` fill.

### Extra (`/start/extra`)
- [x] Note, links, files. Files are read client-side as text (as the prototype does) and sent as bounded text. Binary/PDF extraction is Phase 2 (persona `services/rag/`).
- [x] **No** `sampleExtra` / FillDemo.

### Tests
- [ ] Component tests for the step guard redirect and the error states (mocked API).
- [x] Playwright (local frontend + backend + `agentkit_test`): type a real public site, read it, answer, add a note, reach `/start/opportunities`, refresh, and still be there.

## Done when
- [x] The flow works end to end against the real backend and Neon, with no prefilled values.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Client/reading/questions/extra on the server-side draft. Fixed a first-visit race (StrictMode double load creating two anonymous sessions) with a single-flight load. Playwright e2e (`frontend/tests/e2e.mjs`) passes at 1440×900 and 390×844. | see README pointer |
| 2026-12-03 | Not done yet: component tests (the guard is covered by e2e and domain tests only). | M16 |
