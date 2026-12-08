# M46: AI tasks on the kit catalogue (D19, D32)

**Status:** In progress · **Started:** 2026-12-09 · **Completed:** –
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
| M46-1 | The ranking prompt lists the kit's templates with their one-line buyer and problem, built from the catalogue. | The model must never see retired ids. | – |

## Done when

Backend and frontend AI tests are green on kit ids, the evaluation is re-run with its result recorded, and two templates were checked in `AI_MODE=full` in the browser.

## Session log

| Date | What happened | Next |
|---|---|---|
| 2026-12-09 | Plan written. | A1–A7 |
