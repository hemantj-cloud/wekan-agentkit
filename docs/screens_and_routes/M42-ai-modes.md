# M42: AI modes (rules · partial · full) and the six unwired AI features

**Status:** Done (PR #5, `c5c92dc`, API and web deployed 2026-12-09; production `AI_MODE` unset = `partial`) · **Started:** 2026-12-09 · **Completed:** 2026-12-09
**Depends on:** M34 (AI service, tasks, caps), M41 Phase A (AI label) · **Decision:** D32 · **Unlocks:** M43 (new AI summaries)

The owner wants most screens to use AI to present data, switchable in `.env` between full AI, partial AI and rules only (D32, 2026-12-09). This answers PM-REVIEW §6 Q6 on the owner's side; Dutta is told (Slack note below) and production stays on `partial` until the owner switches it.

**Rules that don't change in any mode (D19):** the model only proposes. Prices, totals, test verdicts, deploy gates, approvals, billing and access never come from a model. Every AI output passes its zod schema and rule check (`backend/src/ai/tasks.ts`), or the screen shows the rule-based result. Client-facing pages (share, demo) get no AI text the agency hasn't accepted.

## The switch

| `AI_MODE` | Model calls | Screens |
|---|---|---|
| `rules` | None. `ai.run` returns every task's fallback without calling the provider (reason `mode`, recorded in `ai_calls`). | Rule-based everywhere; no AI labels, no suggestion chips. |
| `partial` (default when unset) | Website findings only (today's behaviour). | Findings labelled "Summarised by AI from the homepage". |
| `full` | All tasks. | Findings, plus the six features below, plus M43's summaries. |

- Lives in `backend/src/config/env.ts` (`AI_MODE: z.enum(['rules','partial','full']).default('partial')`) and `backend/.env.example`. Gating is in one place: `aiService.run` checks `enabledTasks(mode)`; routes don't each check the mode.
- A model still needs `OPENROUTER_API_KEY` and `AI_MODEL`; without them every mode behaves like `rules`. Caps, the anonymous switch (`AI_ANON_ENABLED`) and the free-model guard apply in every mode.
- The browser learns the mode from `GET /api/ai/mode` → `{ mode, tasks }` so screens don't show empty suggestion slots or ask for what is off.
- Changing the mode is a redeploy of the API project (env change), nothing else.

## How AI output reaches the screens (D32)

- **Display-only output is applied and labelled "AI":** opportunity order, the areas a revision touches.
- **Anything that changes the scope or the proposal is an "AI suggestion" the agency accepts or dismisses one at a time:** requirements from notes, capabilities, scope wording, the proposal intro, and the revision areas (offered as suggestions rather than pre-selected, so they work like the others). Nothing is saved until accepted; an accepted item is the agency's own, like anything they type (requirements from notes are stored with `source: 'note'`).
- Suggestions are fetched when the screen opens (one call per screen visit and input fingerprint, cached in the page), never on every keystroke.

## Tasks

| # | Task | Server | Screen | Check |
|---|---|---|---|---|
| A1 ✅ | `AI_MODE` switch | `env.ts`, `ai/service.ts` (`enabledTasks`), `interpret.ts`, `GET /api/ai/mode` | – | Tests: `rules` makes no provider call for any task; `partial` allows findings only; `full` allows all; default is `partial` |
| A2 ✅ | Endpoint for project AI features | `POST /api/projects/:id/ai/:feature` (`ranking`, `requirements`, `configuration`, `scope-wording`, `intro`, `revision`). The server builds each input from the stored project, client and work, never from the browser (except the revision request text). Per-workspace caps; `projectId` in the ledger | – | Tests per feature: model answer, rule-check refusal → fallback, mode off → fallback, other workspace → 404 |
| A3 ✅ | Opportunity ranking | `ranking` | Discovery → solutions order (the onboarding picker has no project yet: left out, see below) | Order labelled "Ordered by AI from the evidence"; only evidence-backed matches (no evidence, no recommendation) |
| A4 ✅ | Requirements from notes | `requirements` | Discovery → scope: "AI suggestions from your notes", accept → custom requirement | Each shows its quote from the notes |
| A5 ✅ | Capabilities | `configuration` | Discovery → solutions/scope: suggested capabilities as chips | Core stays on; only template capabilities |
| A6 ✅ | Scope wording | `scope-wording` | Discovery → scope: "Suggest clearer wording" per line, accept replaces the line's wording | Numbers unchanged (rule check) |
| A7 ✅ | Proposal intro | `intro` | Proposal → brief: suggested opening paragraph, accept puts it in the brief | No numbers or prices (rule check) |
| A8 ✅ | Revision analysis | `revision` | Revision → clarify: "The request may also affect" suggestions, each added on accept | Only the ten areas |
| A9 (partly) | Tests and checks | – | – | Backend tests (fake provider), component tests per screen (AI on, off, fallback), e2e signed in with the fake provider, both viewports, axe, keyboard |
| A10 ✅ | Docs | `CLAUDE.md` (Commands, Layout), `02-api-contract.md`, `M34`, `PM-REVIEW.md` §3/§6 Q6/§7, `.env.example` | – | Read through |

## Decided here (defaults)

| # | Question | Default | Why |
|---|---|---|---|
| M42-1 | Default when `AI_MODE` is unset | `partial` | Keeps today's behaviour; production changes only when the owner sets it |
| M42-2 | Cache private AI results on the server? | No (page cache only); revisit with usage data | `ai_cache` is for public text only (D25); cost per call is ~$0.0003 |
| M42-3 | Anonymous visitors in `full` mode | Same gating as today (`AI_ANON_ENABLED`); onboarding ranking only signed in | Q-V3 caps; anonymous cost is the platform's |

Paste-ready Slack note for the PM (Dutta):

> Hi Dutta, quick heads-up on your Q6 (AI suggestions in Discovery): the owner has asked for it, behind a switch. `AI_MODE=rules` turns AI off everywhere, `partial` is today (homepage findings only), `full` adds AI ordering of opportunities, requirement and capability suggestions, clearer scope wording, a suggested proposal intro and revision analysis, then AI summaries on Home, Operations and Billing. Anything that changes the scope or the proposal is a labelled suggestion the agency accepts one at a time; prices, approvals, tests and deploys stay rule-based. Production stays on `partial` until we agree. Anything you'd want different?

## Done when
- [x] The three modes behave as in the table, tested.
- [x] A3–A8 on their screens in `full`, labelled, with the rule-based result in `rules`/`partial` and on any fallback.
- [ ] Typecheck, domain, frontend, backend, e2e (signed out and signed in with the fake provider), axe and keyboard pass.
- [x] Docs and PM-REVIEW updated.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-09 | Plan written from the owner's answers (tiers, labelled suggestions, the existing six plus new summaries in M43). | A1 switch. |
| 2026-12-09 | A1–A8, A10 on branch `m42-ai-modes`. Backend: `ai/modes.ts`, `GET /api/ai/mode`, `POST /api/projects/:id/ai/:feature` (`test/aiModes.test.ts` 5, `test/projectAi.test.ts` 4). Frontend: `v34/Ai.tsx`, suggestions on scope, solutions, proposal and revision (`aiSuggestions.test.tsx` 6). Browser check with the real model in `full` at 1440×900 and 390×844: requirements from notes, clearer wording, solution order, proposal intro shown; axe clean, no overflow; keyboard accept adds the requirement. Not browser-checked: revision areas (needs a shared proposal with a "changes" decision; backend-tested), capabilities (the model suggested none on the test client; component-tested). Left out: AI ordering in the onboarding picker (no project yet; would need an onboarding endpoint and the anonymous caps). Model quality note: one requirement suggestion restated the problem ("Calls may go unanswered…"); the agency dismisses it. | Full backend suite, e2e, PR. Then M43. |
| 2026-12-09 | Released. Local backend 102/102 (19 files). PR #5 CI: push run green on `323d88e` (the pull_request run was cancelled by the test-DB group, TD-Q8). Merged as `c5c92dc`; API and web deployed; `GET /api/ai/mode` in production → `partial`, findings only; production e2e 45/45. full signed-in e2e (`E2E_SIGNIN=1`, local) 189/189. `master` CI on `c5c92dc` green on attempt 3 ([run](https://github.com/hemantj-cloud/wekan-agentkit/actions/runs/48160289046); attempt 1 cancelled by TD-Q8, attempt 2 a click on the moving onboarding nudge, TD-Q6) | M43 (summaries) when the owner wants it; switching production to `full` is the owner's call. |
| 2026-12-09 | **Onboarding in full mode** (the item left out above). `POST /api/onboarding/ai/:feature` and `/api/clients/intake/ai/:feature` (`backend/src/routes/draftAi.ts`): `ranking` and `configuration` on the stored draft. Onboarding → Opportunities: the picker follows the AI order, labelled "Ordered by AI from the evidence", and shows the AI's first option until the agency picks one; "Worth adding for …" capability suggestions under the two actions, each added on accept. Anonymous visitors get it only with `AI_ANON_ENABLED=1` (anonymous caps unchanged, M42-3's "signed in only" replaced by the service's gating). Fixed: the workspace intake's site read had no AI findings. Tests: `test/draftAi.test.ts` (5), `onboardingAi.test.tsx` (4). Browser, real model (`anthropic/claude-haiku-5.5`), 1440×900 and 390×844 (`tests/ai-onboarding.mjs`): AI findings labelled, five options ordered by AI, no overflow, axe clean. Capability suggestions not seen in the browser: on the kit templates the rule-based defaults already turn on what the model picked (component-tested). | Deploy (API + web). |
| 2026-12-09 | Onboarding AI released: PR #12 merged as `46a1350` (PR run green; the push run's backend job cancelled by TD-Q8); API and web deployed. Production e2e 46/46. `tests/ai-onboarding.mjs` on production: no overflow, axe clean at both viewports; anonymous visitors get every fallback (`AI_ANON_ENABLED` is off in production, so even the homepage findings are rule-based for them). Signed-in agencies get the AI through the workspace intake. Script fixed to bypass the CSP for axe. | Owner: turn on anonymous AI in production (`AI_ANON_ENABLED=1` needs `AI_EVAL_PASSED=1`, Q-V3)? |
