# M22: Live AI model in test and demo chat (Phase 3, R9)

**Status:** Not started · **Started:** – · **Completed:** –
**v34 roadmap (2026-12-08):** the model plumbing (provider adapter, spend caps, `ai_calls` log) moves into [M34](M34-llm-service.md). What stays here: the test chat and demo running on the live model over sandbox tools, behind a flag, with the scripted engine as the default (hybrid, D19).
**Depends on:** M18 · **Unlocks:** –
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `POST /api/work/:id/chat` | streams a model reply that calls the solution's tools through the runtime (sandbox data) |

## Source (read-only)
- persona embeddings provider pattern (`services/rag/embeddings`), OpenRouter client

## Tasks
- [ ] OpenRouter client (`OPENROUTER_API_KEY`), model from `estimate.model`; per-workspace monthly spend cap with a clear refusal when reached. The cap is the agency's spending limit from M21 (the agency pays, D17); Test chat counts towards it and hits the threshold alerts.
- [ ] Token and cost tracking per call (internal; never shown on client-facing pages).
- [ ] Test chat uses the live model against the runtime with sandbox data; trace shows real tool calls.
- [ ] Scenario suite runs against the live model (critical tests gate Deploy as today); flaky-output policy: N runs, pass rule documented.
- [ ] Sales demo and share page stay scripted (labelled) unless the PM decides otherwise.

## Honesty labels removed by this milestone
Test "Simulation chat … scripted simulation, not a live model", trace "Simulated execution with sample data" (Test only); Build live preview "draft · simulated".

## Done when
- [ ] The Test screen chats with a real model that calls the solution's real tools on sandbox data, within the spend cap.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
