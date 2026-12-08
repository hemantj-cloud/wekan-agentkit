# M34: LLM service (`ai/`)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M32 (schemas); Q-V3 caps (decided) · **Unlocks:** M35 (findings, ranking), M36, M37; replaces M22's model plumbing
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W3 in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

One backend `ai/` service. **The LLM proposes, the domain decides**: every output is a schema-validated input to an `@agentkit/domain` function. Never used for economics, test verdicts, deploy gating, approval state, authorisation, billing or access.

## Tasks
- [ ] Provider adapter (OpenRouter, key from M17 A2); per-task prompt templates; zod output schemas.
- [ ] `ai_calls` table (workspace, task, model, input hash, tokens, cost, validity, latency).
- [ ] **Token usage ledger (D27, 2026-12-08):** every model call, from the first, records the agency workspace, user, project (if any), session, feature/task, model, provider, input and output tokens, cached tokens, latency and outcome (ok, fallback, error) in `ai_calls`; the fake provider (D25) records too, flagged `test`. Read-only totals per workspace, per day and per project for the owner (API, no UI yet). **No prices, invoices or markup** on top until the owner decides; the provider's own cost is stored as a reference only.
- [ ] Spend caps (decided, [Q-V3](../v34/00-scope-change.md)): anonymous ≈3 model calls per session + per-IP daily limit; per-workspace monthly cap (e.g. $20) with alerts at 50/80/100%; a global daily budget for anonymous use (figure set from measured cost per call). At any cap the task returns its deterministic fallback, never an error.
- [ ] Anonymous visitors use the fallback until the evaluation passes; a server flag switches the model on for them afterwards. Signed-in workspaces use the model from the start.
- [ ] Tasks, each with a deterministic fallback: website interpretation (findings ≤3 with verbatim quotes), opportunity ranking (catalogue ids only, evidence refs resolve), requirement discovery, solution configuration (within catalogue ranges), scope wording, revision analysis (9 kinds), demo conversation (sandbox tools), sales-resource narrative (code injects every number).
- [ ] Evaluation harness: 30-site set; nightly run; ≥95% schema-valid, 100% of persisted quotes verbatim.
- [ ] CEO preview mode (D24): `PREVIEW_EMAILS` (env, comma-separated, unset = nobody) marks a workspace as preview on sign-in, re-checked server-side on every call; preview workspaces get a higher monthly cap (e.g. $200; alerts still logged) and the live demo chat. `AI_ANON_ENABLED=1` turns the model on before sign-in, set only on the preview deployment. Preview never relaxes D19 (prices, approvals, tests, deploys, billing, access stay rule-based) or quote verification. Tests: a non-listed account gets the normal cap; production config refuses `AI_ANON_ENABLED` before the evaluation passes.
- [ ] Model per environment (D25): `AI_MODEL` setting (per task if needed); a fake provider with recorded answers for every automated test (CI never needs a key); free `:free` models allowed for local development on public homepage text only; the evaluation, the preview and production run on the paid model. A guard refuses to send agency or client input to a model marked free.
- [ ] Shared cache only for interpretation of public text keyed by content hash; agency input never enters a shared cache or another workspace's prompt.

## Done when
- [ ] Each task meets its validation rate on the evaluation set; every fallback path is covered by tests; spend caps enforced and tested.

## Session log
| Date | Done | Next |
|---|---|---|
