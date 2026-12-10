# M49: Onboarding AI in practice (crawler, findings quality, pre-login LLM calls)

**Status:** Fix on `master` (`6d62a0a`, CI green); API not yet deployed with it · **Started:** 2026-12-09 · **Depends on:** M42 (AI modes), PR #12 (onboarding in `AI_MODE=full`) · **Decision:** D32 (unchanged), D25 (free-model guard, unchanged)

The owner asked: does the crawler work in production, does the LLM turn what it read into details about the company, how many screens are there before sign-in and which of them call the LLM. This records the answers, the problem found, the fix and what's left.

## 1. Screens before sign-in

Seven screens need no sign-in (routes in `frontend/src/app/App.tsx`; route map in [01-route-map.md](01-route-map.md)). Two call the LLM, at most three calls per visitor.

| # | Route | Screen | LLM calls (task, endpoint) |
|---|---|---|---|
| 1 | `/` | Landing: client website, or "Try a sample business" | – |
| 2 | `/start/reading` | Reading the homepage (crawler) | **`findings`** in `POST /api/onboarding/site-read`: up to three findings, each with a verbatim quote from the page |
| 3 | `/start/extra` | "Here's what we learned about …", "Edit or add information" | – (shows the findings from step 2) |
| 4 | `/start/opportunities` | Opportunity picker, product preview; dialogs "Experience the product" and "Why this solution?" | **`ranking`** and **`configuration`** in `POST /api/onboarding/ai/:feature` (PR #12). The demo chat is the scripted desk engine (`conversation.ts`), not an LLM |
| 5 | `/start/save` | Preview ready, then the Google sign-in dialog | – |
| 6 | `/share/:templateId` | Client-facing demo | – (browser only; client-facing pages get no AI text the agency hasn't accepted) |
| 7 | `*` | Not found | – |

Who actually gets the model on these screens:

- `AI_MODE` must be `full` for `ranking`/`configuration` (`partial` gives `findings` only).
- Anonymous visitors only with `AI_ANON_ENABLED=1` (caps: 3 calls a session, 20 per IP a day, $5 a day overall). **Production has it off**, so an anonymous visitor gets every rule-based fallback, including the findings. Signed-in agencies get the AI through the workspace intake (`/clients/new`), which has the same steps.
- With a free model (`…:free`) only `findings` runs: `ranking` and `configuration` read agency or client material and are `private`, so they fall back with reason `free-model-private` (D25).

## 2. Production check (2026-12-09)

- **Crawler: working.** `POST /api/onboarding/site-read` on three real sites (a London plumber, a Dallas plumber, a dental aligner company) returned `status: read` with title, headings and a 2,500-character excerpt, about 1 s each.
- **LLM in production: never ran.** `ai_calls` over 3 days: 49 calls, all fallbacks: `anonymous` (findings 25, configuration 13, ranking 9) and 2 older `no-model`. No signed-in call yet.
- Crawler quality note: on one site the headings started with cookie-banner text ("This website uses cookies", "Our use of cookies").

## 3. The problem: model answers thrown away

Signed in, locally, with the production model (`anthropic/claude-haiku-5.5`), one of three sites showed AI findings; the other two fell back because both attempts failed the rule check (`reason: invalid`). Measured on the same three sites, 3 runs each:

| Cause | Example | Where |
|---|---|---|
| A list quote isn't contiguous | `"Blocked Sinks · Blocked Toilets · Tap Repairs"`: every item is on the page, but `siteText` joins headings and links with ` · `, and the model skips items | `verbatim` in `tasks.ts` |
| A number not in the finding's own quote | a phone number or "24/7" that is elsewhere on the page | the number rule in `findingsTask.check` |
| An unknown icon | `"icon": "customer"` (not in the seven) | `FindingsOut` schema |
| Too long | a quote over 300 or a title over 80 characters | `FindingsOut` schema |
| All-or-nothing | one bad finding of three discards the other two; the service retries once, then falls back | `aiService.run` |

## 4. The fix (`6d62a0a`: `backend/src/ai/tasks.ts`, `backend/src/ai/service.ts`)

The rule stays: nothing is shown that isn't on the page. What changed is what counts as "on the page", and that one bad finding no longer sinks the good ones.

- **List quotes:** `quoted()` accepts a quote whose ` · `-separated items each appear on the page word for word (each at least 3 characters). A plain quote must still be verbatim.
- **Numbers:** a number in a finding's sentence must appear in its quote **or anywhere on the page**. Invented numbers are still refused.
- **Icon:** an unknown icon becomes `note` (decoration only).
- **Length:** quotes up to 2,000 characters are cut to 300 at an item or word boundary (a cut quote is still on the page); titles over 80 are cut at a word.
- **Repair before check:** a task may define `repair(output, input)`; `findingsTask` drops findings that break a rule and keeps the rest. The check then refuses an empty result (so the model is asked once more, then the rules apply). The cache path applies the same repair.
- **Prompt:** the icon must come from the list, the quote is one passage copied character for character, and the sentence uses no number the page doesn't have.

Usable answers, same 3 sites × 3 runs, before → after:

| Model | Before | After | Note |
|---|---|---|---|
| `nvidia/nemotron-3.5-lightning:free` | 6/9 | 8/9 | the miss was a provider HTTP 503; about 3 s; generic titles ("Business Overview") |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | 3/9 | 9/9 | about 7 s; good wording |
| `anthropic/claude-haiku-5.5` (production) | 3/9 | 8/9 | about 2 s; the miss was a title over 80 characters, then also fixed |

Tests: `backend/test/findingsRules.test.ts` (5: list quotes, one bad finding dropped, nothing supported refused, numbers on the page vs invented, icon and length). AI suites 24/24. Full backend 111/115 with 1 failure and 3 skipped; the failure was a 120 s timeout in `projectAi.test.ts` that moved between tests on rerun (one rerun timed out the access test, which makes no AI call), with the local `/api/health` at 2.2 s instead of ~0.3 s: Neon latency from this network (as in TD-Q6), not the change. CI decides.

## 5. Real-user check in Chrome (local, Nemotron)

Local stack: API `PORT=3110 AI_MODE=full AI_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free AI_ANON_ENABLED=1` (anonymous caps raised for testing), web `API_PORT=3110 npx vite --port 5190`. In Chrome as an anonymous visitor: typed `www.bakerbrothersplumbing.com` → Find opportunities.

- **Before the fix:** read in 13.6 s (mostly Neon latency), both model answers `invalid`; the page showed one rule-based line and no AI label.
- **After the fix:** three AI findings labelled "summarised by AI from the homepage": a multi-trade home services provider (plumbing, HVAC, electrical, water quality, attic insulation across Dallas/Fort Worth), reachable by phone, text, email and online booking, with recurring tune-ups, repairs, inspections and water-heater service.

Production wasn't checked this way: the browser wasn't signed in to production, and anonymous AI is off there.

## 6. Open items

| # | Item | Default / next step |
|---|---|---|
| M49-1 | Deploy the API with the fix (on `master` as `6d62a0a`, CI green 2026-12-09) | `cd backend && npm run build && cd .deploy && vercel deploy --prod` |
| M49-2 | Turn on anonymous AI in production (`AI_ANON_ENABLED=1`, needs `AI_EVAL_PASSED=1`, Q-V3) | Owner's call; until then visitors see rule-based findings |
| M49-3 | Client name: "Bakerbrothersplumbing" when the page title starts with a phone number (`inferName` falls back to the host) | Small domain fix; the model's own text has the real name |
| M49-4 | Cookie-banner text in the read's headings | Filter common consent phrases in the site reader |
| M49-5 | A free model for development and tests | `nvidia/nemotron-3-ultra-550b-a55b:free` for findings only; never for production (D25 keeps private tasks off free models) |
| M49-6 | Re-run the 30-site evaluation (`scripts/ai-eval.ts`) on the fixed rules | Before turning on anonymous AI |

## Session log

| Date | Done | Next |
|---|---|---|
| 2026-12-09 | Production crawler and ledger checked; failure causes measured on three sites and three models; findings fix with `repair`; Nemotron free models tried (findings only, by D25); real-user run in Chrome before and after. | M49-1 |
| 2026-12-10 | Documented (this file, route map, README, tech debt). | M49-1 |
