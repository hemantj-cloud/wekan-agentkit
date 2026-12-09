# Open business questions for the PM

Raised 2026-12-04, before Phase 2 (M09+). Each question gives the facts from the current code, then a suggested answer. Record the PM's decision in the **Decision** line and copy settled ones into the Decisions table in [../screens_and_routes/README.md](../screens_and_routes/README.md).

Status legend: `Open` · `Decided` · `Deferred`

---

## Q1: Bringing back agencies who stop halfway through onboarding

**Status:** Decided (2026-12-07) · **Blocks:** onboarding follow-up, analytics

Right now Google sign-in only happens at the last step (save). Before that the visitor is anonymous. Their progress is saved on our side and linked to a browser cookie that lasts 30 days (`agentkit/backend/src/auth/session.ts:10`).

- If they come back **in the same browser within 30 days**, they continue where they stopped.
- If they switch device or browser, clear cookies, or wait more than 30 days, the progress is lost. Unfinished anonymous progress is deleted after 30 days (`session.ts:70-73`).
- **We don't have their email or name before sign-in, so we have no way to contact them.**

Options:

- **A)** Keep it as is. No follow-up, and we only track where people drop off (anonymous numbers per step).
- **B)** An optional "Email me this so I can finish later" on the opportunities screen. That sends a magic link to their draft plus 1–2 reminder emails (for example after 1 day and after 3 days), with an unsubscribe link.
- **C)** Move Google sign-in earlier, right after the questions and before opportunities. We'd always know who they are, but this goes against the "show value before sign-in" rule.

**Suggested:** B, plus the drop-off tracking from A.

Questions for the PM:
- Is it OK to send these emails (consent, which sender address)?
- How many reminders, and how far apart?
- Should we keep drafts longer than 30 days?

**Decision (PM, 2026-12-07):** **A, keep it as is.** No "Email me this", no reminders, no other follow-up for now. Revisit later. (README D13.)

---

## Q2: The same client added by two different agencies

**Status:** Decided (2026-12-07) · **Blocks:** M10 (Clients), opportunities screen

Example: BigPictureSoft adds 7-Eleven, and WeKan also adds 7-Eleven.

How it works today:

- Each agency's workspace is completely separate. Neither can see that the other has 7-Eleven, and neither can see the other's notes, answers, prices or solutions.
- We cache the reading of a client's homepage **by website, across all agencies** (`site_reads_cache`, primary key `host`). Both agencies get the same reading of 7eleven.com.
- The opportunities list comes from the homepage reading, the agency's answers and the agency's notes (`packages/domain/src/discovery.ts`, which always gives the same output for the same inputs). So if two agencies give similar answers, **they see almost the same opportunities.**

Decisions needed:

1. **Visibility:** should agencies stay fully separate?
   *Suggested:* yes. Never show "another agency is working with this client", because that leaks one agency's sales pipeline to a competitor.
2. **Shared homepage reading:** is it OK to share the cached reading between agencies? It only uses the public homepage.
   *Suggested:* yes, but refresh it after about 7 days, and let any agency force a re-read.
3. **Opportunities screen:** should two agencies get the same list?
   *Suggested:* yes. The list is based on facts, and each agency's own answers and notes are what make theirs different. We shouldn't make results random just to look different.
4. **Same client, different branches** (for example 7-Eleven US and 7-Eleven Japan, or a parent company and a brand): do we treat them as one client or several?
   *Suggested:* inside one agency, warn when the website is already used and allow saving anyway. Across agencies it doesn't matter.
5. **Client-facing share/demo page:** should it look identical for both agencies, or carry each agency's branding?
   *Suggested:* it's the same today; add the agency's name and logo later.

**Decision (PM, 2026-12-07):**

1. **Visibility:** agencies stay fully separate. (D14)
2. **Shared homepage reading:** sharing the cached reading across agencies is fine, since it's public homepage information. Today's cache (10 minutes, keyed by host) already does this. No change. (D14)
3. **Opportunities:** identical inputs may give identical opportunities. No artificial randomness. Not an edge case. Matches today's code. (D14)
4. **Branches:** each branch is a **separate client** (e.g. 7-Eleven US and 7-Eleven Japan can have different segments, rules and sites). No parent-child or company model. Keep it simple. (D15) **Conflicts with today's code:** one client per website per workspace, and adding a client with an existing website silently updates the old one (`findClient`/`upsertClient` in `packages/domain/src/model.ts:115-126`, DB index `clients_workspace_host_idx`). Fixed in M17 C1 (2026-12-07).
5. **Share/demo page** (D16):
   - The demo shows the **client's** branding, not the agency's, so the simulation looks real. Today it uses the client's name only (no logo or colours): tracked in M31.
   - It's fine for demos and videos to look identical across agencies when the context is identical.
   - The agency's name may appear in the **URL**, never in the artifact itself. No agency logo or watermark.
   - Shareable resources are limited to **pricing, demo video, demo link and documentation (Markdown)**. Today only the demo link exists: tracked in M31.

---

## Q3: Other questions before Phase 2 (Home, Clients, Billing, Account)

**Status:** Open (3.4 partly decided 2026-12-07; the rest still open)

| # | Question | Today | Blocks | Decision |
|---|---|---|---|---|
| 3.1 | **Teams:** do agencies need to invite colleagues? If so, do roles matter (owner/member)? | Each Google account gets exactly one workspace (`workspaces_owner_idx` in `backend/src/db/schema.ts`) and there are no teammates. | M09, M15 | – |
| 3.2 | **Second Google account:** if the same agency signs in with a different Google account, should we group accounts by company email domain? Should we allow personal @gmail.com sign-ups at all? | They get a new, empty workspace. | M09, M15 | – |
| 3.3 | **Signed-in user starts onboarding again** from the landing page: should that add a new client to their existing workspace, or send them to Home? | Not decided. | M09, M10 | – |
| 3.4 | **Billing price model:** per live solution per month, per client, or based on usage? Who pays: the agency through us, or the agency's client directly? Which currency or currencies? | The rule is "we only bill verified live releases". | M14 | **Partly decided (2026-12-07):** the **agency pays** hosting and AI usage, since it owns the client relationship. There must be **spending limits and threshold alerts** for agency consumption (D17). Price model and currency still open. |
| 3.5 | **Economics:** should agencies be able to set their own currency and rates? | Default hourly rates and costs are in USD. | M12 | – |
| 3.6 | **Share links:** do we need expiry, revocation or "client viewed this"? Any of those means storing the links on our side. | Links contain everything they need in the URL, never expire, can't be revoked, and we can't see if anyone opened them. | M08 follow-up | – |
| 3.7 | **Deleting a client:** should we archive clients instead, so billing records survive? | Deleting a client also deletes all their solutions, including release and billing history. | M10, M14 | – |
| 3.8 | **Client data and privacy:** how long do we keep what agencies type about their clients (notes, answers, uploaded files)? Do we need terms of service or a data agreement before launch? | Not defined. | M16 | – |
| 3.9 | **Client said yes:** should we record anything when the agency clicks "Client said yes: start building", such as the agreed price or a date? | The client's approval happens outside the app (no proposals or contracts). | M12 | – |

**Priority:** 3.1, 3.2 and 3.4 shape the data model for M09/M10, so they need answers first.

## Q-V: the v34 roadmap (2026-12-08)

The PM's roadmap moves the product to prototype v34 ([plan](../v34/00-scope-change.md)). The questions (Q-V1 to Q-V9, plus the earlier A4/Q3.4 items), were **decided by the owner on 2026-12-08** (brand "WeKan AI Studios"; all others as recommended, D21). The v34 repo and wordmark were found the same day. Still external: NitroCloud's production URL, Studio API support and app cap (NitroStack). The Slack message in that plan's §7 tells the PM what was decided. Q3.9 ("Client said yes": record a price or date?) is answered by v34: decisions are recorded with evidence and a follow-up date (M37).

---

## Q-P2b: Phase 2b and the review pack (2026-12-09)

**Status:** Open · drafted 2026-12-09 for Dutta (PM) as one Slack message with a link to [../PM-REVIEW.md](../PM-REVIEW.md). Record each answer in the **Decision** column, then in the milestone file named in **Source** and, if it changes behaviour, in the decision log.

Phase 2b (the ten Agency Kit templates, PR #7) is live. Where the PDF was silent we took the recommended default; questions 1–6 ask the PM to confirm it. Questions 7–18 are the open items in PM-REVIEW §6 and §8 #13.

| # | Question | Default today | Source | Decision |
|---|---|---|---|---|
| 1 | Sell the Approved Actions pack and the Carrier Connector pack on their own, or only with the connector/desk they depend on? | On their own, dependency in prerequisites | M44-3 | – |
| 2 | Hide the Read-only SaaS App until there's a named paying client, or show it with that condition? | Shown with the condition | M44-4 | – |
| 3 | Value assumptions per template (minutes saved, volumes)? | Illustrative, labelled (D27) | M44-5 | – |
| 4 | Per-client hours: Database Connector under 4 h, API Connector under 3 days, SaaS App Starter 35–70 h, Read-only 15–25 h? | As listed | M44-6 | – |
| 5 | “Confirm before acting” can be switched off only for self-approved changes; licensed agent, lawyer, manager and second-person approvals always ask? | Yes | M44-11 | – |
| 6 | Old solutions mapped instead of archived: Lead desk → Operations Desk, Shopify app → SaaS App Starter, Knowledge/Briefing → Database Connector, Requests → Approved Actions? | Mapped (production: 1 solution, 45 drafts) | M47-1 | – |
| 7 | Studios prices for hosting and AI: per app or per workspace, USD, markup? | Illustrative figures until ~4 weeks of `ai_calls` data | PM-REVIEW §6 Q2 | – |
| 8 | Ask NitroStack for a production organisation, a live API key and an app cap above 3? | Deploy stays simulated | §6 Q3 | – |
| 9 | Turn on AI findings before sign-in (`AI_ANON_ENABLED=1`)? | Off; we recommend on with the caps | §6 Q4 | – |
| 10 | After a post-approval scope change: keep serving the approved version and add a “needs re-approval” row on Home? | Keeps serving; no Home row yet | §6 Q7 | – |
| 11 | Sign share links (HMAC) before anything price-related goes into them? | Unsigned, no prices | §6 Q8 | – |
| 12 | No Team tab until members exist; brand colour unused for now? | As stated | §6 Q9 | – |
| 13 | No live model in the interactive demo for this release? | Scripted | §6 Q10 | – |
| 14 | Turn on branch protection for `master` (free now the repo is public)? | Off (owner action) | §6 Q11 | – |
| 15 | Start Google Drive restricted-scope verification now? | Not started (owner action) | §6 Q12 | – |
| 16 | Decisions stay append-only (a typo is fixed by a new decision)? | Append-only | §6 Q13 | – |
| 17 | Use the AI findings on the Add client intake read too (one-line change)? | Rule-based there | §8 #13 | – |
| 18 | Production now runs `AI_MODE=full` (all six AI suggestions on, owner's call 2026-12-09). Want any of them off? | `full` | §6 Q6 | – |
