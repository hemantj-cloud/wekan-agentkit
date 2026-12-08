# Studios core flow: gates, fixed rules and our answers

**Written:** 2026-12-08 · **Source:** "Studios core flow" page from the PM, Dutta ([HTML](studios-core-flow-2026-12-08.html)), meant to sit beside the [product scope](01-product-scope.md) and the [roadmap](00-scope-change.md) · **Status:** answers drafted for the PM; the plan already matches the page.

The page shows the core flow in five lanes (agency user, client, Studios domain, LLM, NitroStack) across five stages (Onboarding, Discovery, Proposal, Implementation, Operations), the five **gates**, the **fixed product rules**, what is **engineering's call**, and seven **questions to answer back**. It adds no new scope. Its NitroStack lane says no deploy API is documented; we found persona-ai's undocumented Studio API (Q-V7).

## 1. The five gates: where they are today and where they will be

| Gate | Rule | agentkit today (v18 port) | Plan |
|---|---|---|---|
| Saved | A signed-in agency user owns the project; the sample client saves nothing | **Built.** Anonymous onboarding drafts are server-side, keyed by the anonymous session; saving needs a signed-in user and writes to their workspace (`backend/src/services/onboarding.ts`); every workspace route goes through `requireWorkspace`. No sample client yet | Path B sample, never written to the database (M35) |
| Scope confirmed | The whole scope was shown; confirmation resets when the scope changes | **Not built** (v18 has no scope step) | `scope.ts` + scope fingerprint; Confirm enabled only after reading to the end; reset on change (M36) |
| Current approval | The recorded decision matches today's scope fingerprint and setup and monthly prices | **Not built** (v18 has the "Client said yes" button) | `approved()` / `agreementStale()` ported from v34 `model.ts`, decisions table append-only (M33, M37) |
| Deployable, then verified | Critical tests pass; Production also needs the current approval; Dev/Staging open | **Half built.** `deployable()` in `packages/domain/src/model.ts` (blocking tests for the current fingerprint), enforced server-side in `backend/src/routes/work.ts` (`NOT_DEPLOYABLE` 409, re-checked at every deploy step). `verifyRelease()` records checks; only a live release can be verified (`NOT_LIVE`). **Missing:** the approval condition for Production | Production also requires `approved()` (M38) |
| Counts in billing | Only a verified release live in Production counts | **Built.** `packages/domain/src/billing.ts`: `live && verified(live)`, everything else is pipeline | Unchanged |

All gates are domain functions called by the backend inside `mutate()`; the UI only reflects them.

## 2. Fixed product rules: all adopted

All eight are already in the plan (D18, D19, M33–M39, product scope §5): one solution per project; the domain computes every rule; approval tied to version + fingerprint + prices; critical tests before deploy and approval for Production; only verified Production counts; changes go through a revision and a new version; estimated, sample and real data separate and labelled; nothing sent to the client and no credentials asked for.

## 3. Engineering's call: what we chose and why

| Topic | Our choice | Why |
|---|---|---|
| Framework, routing, state | React 18 + Vite + React Router; server state through `WorkspaceContext`, optimistic saves with retry | Already built and verified (M00–M17) |
| Data model | **Move `work` (jsonb) to a `projects` table**, plus `proposals`, append-only `proposal_decisions`, `revisions`, versioned `rates` (M33) | Approvals and revisions need history and one-write atomicity; jsonb blobs can't enforce or query that |
| Where the domain runs | **One shared package** `@agentkit/domain`, used by both backend (authoritative) and frontend (display, instant feedback) | One copy of the rules; the server re-checks everything |
| LLM orchestration | One backend `ai/` service, OpenRouter, a prompt and zod schema per task, retries then deterministic fallback, `ai_calls` log, spend caps (M34, D19) | "LLM proposes, domain decides" |
| Deploy mechanism | NitroCloud Studio API as persona-ai used it (create app → presigned ZIP upload → confirm → poll status), queued (one pending deploy per account). Fallback: generated Git repo + NitroStack GitHub App. Simulated until a production URL is confirmed (M19) | Reuses a working integration; documented routes don't exist |
| Test stack, CI, environments | vitest (domain, backend against a real Neon test DB, frontend), Playwright e2e, axe-core and a keyboard pass, GitHub Actions; databases `agentkit_dev`, `agentkit_test`, `agentkit_ci`, `agentkit` | Already running; CI green |
| Caching, rate limits, observability | Site reads cached by content; per-IP rate limits on public routes; health endpoint; `ai_calls` for model use; telemetry in M21 | Public routes are the abuse surface |
| Browser → server | Sign-in, storage, site reading, saves, gates and release state already server-side. Documents stay browser-read (text excerpt only) as the scope requires | Prototype was browser-only |

## 4. Answers to the seven questions

1. **Which gates exist and where are they enforced?** Saved and Counts in billing are built; Deployable/verified is built except Production's approval condition; Scope confirmed and Current approval come with M36/M37. All are domain functions enforced in backend routes, never only in the UI (table in §1).
2. **What makes an approval stale?** We'll use v34's rule: the recorded decision stores the proposal version, the scope fingerprint and the setup and monthly totals; it's stale when the fingerprint changes or the rounded totals differ. A price-only change makes the approval stale but doesn't invalidate tests (tests bind to the configuration fingerprint).
3. **Which LLM outputs are persisted and what validates them?** Persisted: accepted findings (each with a verbatim source quote, checked against the fetched page), opportunity ranking (catalogue ids only, evidence refs must resolve), accepted answer and scope-wording suggestions, revision classifications, and the brief's prose. Each passes a zod schema, then a domain check, before it's stored; prices, totals, gates and test verdicts never come from the model. Every call is logged in `ai_calls` with validity. Agency input never goes into a shared cache or another workspace's prompt.
4. **How does a tested build reach NitroCloud?** Through the Studio API persona-ai already used: create or reuse the app, request a presigned upload with the environment variables, upload the ZIP, mark complete, confirm, poll until live, then run our verification. If NitroStack prefers Git, a generated repo per solution watched by their GitHub App. Waiting on the production URL and permission (Q-V7).
5. **What marks a release verified, and who records it?** The backend's `verifyRelease()` runs the template's post-deploy checks against the live release (today simulated, then real calls to the deployed MCP endpoint: health, tool list, one scenario) and records each result; a release is verified only when it's live and every check passed. The system records it, not a person.
6. **How do sample, demo and real data stay apart?** Real data lives per workspace in Postgres behind `requireWorkspace`. Anonymous drafts live in their own table keyed by the anonymous session and are deleted after save or expiry. Demos run on sandbox data in the browser and save only their outcome. The Path B sample is defined in code on the server and never written. No sample data in production code paths.
7. **Where has the plan diverged from the prototype, and why?** Real Google sign-in, sessions and Postgres instead of browser storage; one shared domain package checked on the server; `work` → `projects` tables instead of jsonb; clients unique per website **and name**, so branches of one business are separate clients; server-side site reader with SSRF and DNS-rebinding guards; deploy driver behind a flag, labelled simulated; LLM layer with fallbacks and spend caps, anonymous visitors on the fallback until the evaluation passes; Star Health and other real names removed from sample data; WCAG 2.2 AA and keyboard checks in CI.
