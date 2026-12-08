# M34: LLM service (`ai/`)

**Status:** Done locally (demo conversation task moved to M35, M34-2) · **Started:** 2026-12-08 · **Completed:** 2026-12-08 (locally; after review and CI)
**Depends on:** M32 (schemas); Q-V3 caps (decided) · **Unlocks:** M35 (findings, ranking), M36, M37; replaces M22's model plumbing
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W3 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

One backend `ai/` service. **The LLM proposes, the domain decides**: every output is a schema-validated input to an `@agentkit/domain` function. Never used for economics, test verdicts, deploy gating, approval state, authorisation, billing or access.

## Tasks
- [x] Provider adapter (OpenRouter, key from M17 A2); per-task prompt templates; zod output schemas. *(`backend/src/ai/provider.ts` (JSON mode, usage with cost, reasoning off for these short tasks), `tasks.ts`.)*
- [x] `ai_calls` table (workspace, task, model, input hash, tokens, cost, validity, latency). *(Migration `0004_ai_usage`: also `ai_cache` (public text only) and `ai_alerts`.)*
- [x] **Token usage ledger (D27, 2026-12-08):** every model call, from the first, records the agency workspace, user, project (if any), session, feature/task, model, provider, input and output tokens, cached tokens, latency and outcome (ok, fallback, error) in `ai_calls`; the fake provider (D25) records too, flagged `test`. Read-only totals per workspace, per day and per project for the owner (API, no UI yet). **No prices, invoices or markup** on top until the owner decides; the provider's own cost is stored as a reference only.
- [x] Spend caps (decided, [Q-V3](../v34/00-scope-change.md)): anonymous ≈3 model calls per session + per-IP daily limit; per-workspace monthly cap (e.g. $20) with alerts at 50/80/100%; a global daily budget for anonymous use (figure set from measured cost per call). At any cap the task returns its deterministic fallback, never an error.
- [x] Anonymous visitors use the fallback until the evaluation passes; a server flag switches the model on for them afterwards. Signed-in workspaces use the model from the start.
- [x] Tasks, each with a deterministic fallback: website interpretation (findings ≤3 with verbatim quotes), opportunity ranking (catalogue ids only, evidence refs resolve), requirement discovery, solution configuration (within catalogue ranges), scope wording, revision analysis (9 kinds), demo conversation (sandbox tools), sales-resource narrative (code injects every number). *(Seven of eight in `tasks.ts`, each with a rule check: findings quote the page word for word and add no numbers; ranking may only reorder the domain's evidence-backed matches; requirements quote the agency's notes; capabilities only from the template (core stays on); scope wording keeps every number and line; revision analysis names v34's ten areas, which `analyseRevision` takes as `areas`; the intro has no numbers or prices. Website interpretation is wired into both site reads (onboarding and client); the others are called by M35–M37 screens. The demo conversation needs the playground's sandbox state on the server, so it moves to M35 with the experience (M34-2).)*
- [x] Evaluation harness: 30-site set; nightly run; ≥95% schema-valid, 100% of persisted quotes verbatim. *(`scripts/ai-eval.ts`, `eval/sites.txt`, `.github/workflows/ai-eval.yml` (runs when the repo has the `OPENROUTER_API_KEY` secret and `AI_MODEL` variable). 2026-12-08 on `anthropic/claude-haiku-5.5`: 24 of 30 homepages readable (6 block automated readers), 95.8% schema-valid, 66/67 raw quotes verbatim; the one that wasn't is refused by the service, so persisted quotes are 100% verbatim; cost $0.007, 1.8 s average. Free models answered 429 or spent their budget on reasoning, so the run used the paid model, as D25 requires anyway.)*
- [x] CEO preview mode (D24): `PREVIEW_EMAILS` (env, comma-separated, unset = nobody) marks a workspace as preview on sign-in, re-checked server-side on every call; preview workspaces get a higher monthly cap (e.g. $200; alerts still logged) and the live demo chat. `AI_ANON_ENABLED=1` turns the model on before sign-in, set only on the preview deployment. Preview never relaxes D19 (prices, approvals, tests, deploys, billing, access stay rule-based) or quote verification. Tests: a non-listed account gets the normal cap; production config refuses `AI_ANON_ENABLED` before the evaluation passes. *(The preview is dropped (D31): the code stays, inert while `PREVIEW_EMAILS` is unset.)*
- [x] Model per environment (D25): `AI_MODEL` setting (per task if needed); a fake provider with recorded answers for every automated test (CI never needs a key); free `:free` models allowed for local development on public homepage text only; the evaluation, the preview and production run on the paid model. A guard refuses to send agency or client input to a model marked free.
- [x] Shared cache only for interpretation of public text keyed by content hash; agency input never enters a shared cache or another workspace's prompt.

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M34-1 | Which paid model? | `anthropic/claude-haiku-5.5` on OpenRouter ($0.10/M in, $0.50/M out): passed the evaluation at about $0.0003 per homepage | Cheapest model that met the bar; any model must re-run the evaluation (D25) |
| M34-2 | Live demo conversation (D19 hybrid, D24 preview) | Built with the experience in M35, behind the same service and caps | It runs on the sandbox's validated state, which M35 brings to the server |
| M34-3 | Anonymous caps | 3 model calls per session, 20 per IP a day, $5 a day for all anonymous use, all env-configurable | Q-V3's figures; the measured cost per homepage is ~$0.0003, so $5 covers ~15,000 reads |
| M34-4 | Switch the model on before sign-in now that the evaluation passed? | No: `AI_EVAL_PASSED=1` and `AI_ANON_ENABLED=1` stay the owner's switch; production refuses the second without the first | Q-V3 says after the evaluation; it's a cost decision |
| M34-5 | AI-written findings in the UI | Marked `by: 'ai'` with their quote; screens label them "Summarised by AI from the homepage" (M35) | Honesty labels: AI suggestions are labelled |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, the AI layer is in: it reads a client's homepage and writes up to three findings, each quoting the page word for word (anything it can't quote is thrown away), and it can suggest the order of opportunities, requirements from your notes, clearer scope wording and a proposal intro. It never sets a price, approves, tests or deploys anything. On a 30-site test it passed our bar (96% well-formed, every kept quote exact) for under one cent for all 30 sites, using Claude Haiku via OpenRouter. Two questions: (1) shall we switch it on for visitors before sign-in now (capped at 3 calls per visitor and $5 a day overall), or keep that for later? (2) OK to show AI-written findings with a small "Summarised by AI" label?

## Done when
- [x] Each task meets its validation rate on the evaluation set; every fallback path is covered by tests; spend caps enforced and tested. *(Evaluation: website interpretation, the only task on public text, passed. The other tasks run on agency input, which the evaluation set can't contain; their rule checks and fallbacks are covered by `test/ai.test.ts` (8) and `test/aiEnv.test.ts` (2).)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | `backend/src/ai/` (provider, tasks, service, interpret), migration `0004_ai_usage`, env (AI_MODEL, caps, PREVIEW_EMAILS, AI_ANON_ENABLED, AI_EVAL_PASSED with a production guard), `GET /api/ai/usage`, findings on both site reads, `SiteFindingSchema` (`quote`, `by`), evaluation harness + nightly workflow; evaluation passed on Claude Haiku 5.5. Tests: ai 8/8, aiEnv 2/2. | M35 (onboarding), with the demo conversation task. |
