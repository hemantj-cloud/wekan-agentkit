# M43: AI summaries on Home, Operations and Billing (`AI_MODE=full`)

**Status:** Not started · **Depends on:** M42 (the switch, the endpoint pattern, labels) · **Decision:** D32

New AI tasks that turn numbers the app already computes into a short, plain summary. Only in `AI_MODE=full`; in `rules` and `partial` each screen shows its rule-based sentence. Same rules as M42: the model only words what the domain computed.

## The rule for every summary

- **Input is computed data, not raw records:** the domain function behind the screen (e.g. Home's attention groups, `billing.ts` totals, a release's health and usage) produces the facts; the model gets only those.
- **Rule check:** every number in the output appears in the input; every name (client, project, solution) appears in the input; no prices or totals that aren't in the input; no advice about money or approvals ("approve", "send", "charge" are refused).
- **Fallback:** a deterministic sentence built from the same facts (written first, so the rule-based mode has the same information).
- **Label:** "Summarised by AI" with the time it was made; simulated data keeps its "simulated" label inside the summary area.
- **Cost:** one call per screen visit per fact fingerprint, cached in the page; per-workspace caps.

## Tasks

| # | Summary | Screen | Facts (domain) | Notes |
|---|---|---|---|---|
| S1 | "What needs you today" | Home | the Needs attention / Waiting on clients / In progress / Live groups | 1–3 sentences; names the most urgent items |
| S2 | Health and usage narrative | Project → Operations overview | health, incidents, usage against estimate (125% flag) of the live release | Simulated until real deploys (M19, M21): label stays |
| S3 | Billing explanation | Billing (agency and client) | actual vs pipeline totals, expenses, what counts as actual | Never mixes pipeline into actual; internal page only |
| S4 | Evaluation | `eval/summaries/*.json` fixtures (no real companies) + `scripts/ai-eval.ts --task=…` | – | ≥95% schema-valid, 100% pass the rule check after fallback |
| S5 | Tests, checks, docs | as M42 A9–A10 | – | – |

## Questions for the owner before S2/S3 (defaults taken if no answer)
- S2 on simulated operations data: show the narrative now (labelled simulated) or wait for real metrics? **Default: show, labelled.**
- S3: agency billing only, or also the per-client billing page? **Default: both (internal pages).**

## Done when
- [ ] S1–S3 in `full`, rule-based sentence in `rules`/`partial` and on fallback; S4 evaluation passes; checks and docs as M42.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-09 | Plan written (D32). | After M42. |
