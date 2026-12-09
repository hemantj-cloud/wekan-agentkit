# M46: AI tasks on the kit catalogue (D19, D32)

**Status:** Done · **Started:** 2026-12-09 · **Completed:** 2026-12-09
**Depends on:** M44 · **Unlocks:** M48

The model only proposes; rules decide (D19). The AI tasks take their candidates and capabilities from the catalogue, so the new ids flow through, but every rule check is re-checked for them. Production's `AI_MODE` is not changed (stays `partial`).

## Tasks

| # | Task | Files | Check |
|---|---|---|---|
| A1 | Ranking: candidates are evidence-backed kit templates only; the check refuses unknown or legacy ids and reorders nothing without evidence | `backend/src/ai/tasks.ts` | Test with new ids |
| A2 | Configuration: only the template's own capability ids, core stays on | same | Test per new template |
| A3 | Findings icons: the icon list still matches `FindingIcon`; the prompt's examples name no retired template | same | Test |
| A4 | Revision areas: the ten areas are unchanged and template-independent | same | Test |
| A5 | Fake-provider fixtures and tests move from `leads`/`consult` to kit ids | `backend/test/projectAi.test.ts`, `backend/test/ai.test.ts`, `frontend/src/app/__tests__/aiSuggestions.test.tsx` | Suites green |
| A6 | Re-run the 30-site evaluation (`backend/scripts/ai-eval.ts`); update `AI_EVAL_PASSED` only if it passes | `backend/eval/results/` | Result recorded below |
| A7 | Browser check in `AI_MODE=full` (local only) on at least two kit templates: ranking label and capability suggestions | – | Screenshots / notes below |

## Decided here

| # | Decision | Why | Slack question for Dutta |
|---|---|---|---|
| M46-1 | The ranking prompt lists only the evidence-backed kit candidates (id, name, problem, evidence) from `discover()`. | The model must never see retired ids or templates without evidence. | – |
| M46-2 | `AI_EVAL_PASSED` stays `1`: the 2026-12-09 re-run passes the same bar on the same model. | The evaluation covers website findings, which don't depend on the catalogue. | – |

## Done when

Backend and frontend AI tests are green on kit ids, the evaluation is re-run with its result recorded, and two templates were checked in `AI_MODE=full` in the browser.

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. | A1–A7 |
| 2026-12-09 | A1–A5: `backend/test/aiKit.test.ts` (pure): ranking candidates are kit ids only, a reordering passes and an unknown, legacy, duplicate or missing id is refused; configuration accepts only each template's own ids and core stays on; no prompt names a retired template. Revision areas unchanged. Fixtures moved to kit ids (`projectAi.test.ts`: told needs `operations`, `quotes`; configuration `tasks`; `aiSuggestions.test.tsx` on `servicing-desk`/`signature`). | – |
| 2026-12-09 | A6: `ai-eval.ts` on `anthropic/claude-haiku-5.5`: 30 sites, 25 read, **100% schema-valid**, 98.6% of raw quotes verbatim (accepted findings are always verbatim; the service refuses the rest), $0.0074, 1.8 s average. Bar met; `AI_EVAL_PASSED` unchanged. | – |
| 2026-12-09 | A7 (local API in `AI_MODE=full`, production untouched): two fictional clients, Northgate Traders (Operations Desk) and Maple & Main Insurance (Servicing Desk). Ranking answered from the model with kit ids only (`operations-desk, servicing-desk, quote-desk` and `servicing-desk, quote-desk, operations-desk`); requirements quoted the notes and showed as “AI suggestion · From your notes” with Accept/Dismiss; configuration returned only the template's ids. The “Ordered by AI” stamp stayed hidden because told-only evidence isn't strong, as designed. Local API restored to `partial`. | Done |
