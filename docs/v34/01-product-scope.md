# v34 product scope: what it adds to the plan

**Written:** 2026-12-08 · **Source:** "WeKan AI Studios — Product Scope" (2026-12-08; byline "Avi"), shared by the PM, Dutta ([PDF](product-scope-2026-12-08.pdf)) · **Companion to:** [00-scope-change.md](00-scope-change.md) (the roadmap comparison)

The scope document describes the v34 prototype's product: who it's for, the public onboarding, the four project areas, the core entities, what's in and out of scope, and the gaps between the prototype and the intended product. **It agrees with the roadmap and with our plan (D18–D21); nothing in it reverses a decision.** Its "gaps" describe the browser-only prototype; several are already closed in agentkit (real Google sign-in, Neon storage, server-side site reader, sessions).

## 1. Confirms the plan

| Scope document | Where in our plan |
|---|---|
| Project = one template for one client; a second solution is a new project copying the client context; nothing merges across projects | D18, M33, M36 |
| Onboarding: website → findings (≤3, sourced) → edit/enrich → ranked opportunities with quoted evidence → interactive MVP to a validated outcome → "Why this solution?" → sign-in carries everything into Discovery (Path A) or starts fresh (Path B). No economics in onboarding; never claims anything was sent, connected or deployed | M35 |
| Discovery: evidence separated by source; questions only while they change recommendation, scope or price; one template configured; scope confirmed and fingerprinted, changes mark downstream stale | M36 |
| Economics formula; extras and Implementation Assistance never preselected; versioned proposal of four assets, new version once shared; decisions (approved, in part, changes requested, postponed, declined); revisions applied in one write | M37 |
| Setup via the system's own authorisation or a copyable request, never credentials; deterministic build naming the failing step; fingerprint-bound tests; per-environment releases that resume; Production needs passing tests **and** approval of the current proposal | M38 |
| Operations views; Update solution keeps the live version serving until the full gate passes | M39 |
| Billing counts only verified live releases, pipeline shown separately | Already agentkit's rule (`packages/domain/src/billing.ts`) |
| Discovery input: public homepage only; documents read in the browser; links never opened | Already agentkit's behaviour (site reader; `Onboarding.tsx` reads the first 8,000 characters of text files in the browser) |
| Studios configures and deploys onto NitroStack, never reimplements it | M18, M19 |

## 2. New rules to add

| Rule (scope §) | Action | Milestone |
|---|---|---|
| **Out of scope:** contracts, e-signature, negotiation, **sending email or messages**, CRM, client payment collection; client portal, client accounts, client-side approval (§5) | Proposal assets are shared by link or downloaded; Studios never emails the client. Agency notifications (spending alerts, M24) stay in scope (Settings → notifications) | M37, M24 |
| Client-facing output is the shareable demo and walkthrough, **hiding agency economics** (§5) | Share page never shows cost, margin or hours; the brief/estimate show the client price only | M37 |
| **Don't show NitroStack's customers as Studios customers** (§5). The v34 repo has `public/brand/nitrostack-customers/` | Don't copy those logos into agentkit or use them as social proof | M35 |
| Prepared summaries (Star Health, fictional Medline) must be labelled as prepared (§2) | Star Health is a real company: stays out (migration rules §2). Use the prototype's **fictional Medline** scenario as the Path B sample, labelled "Sample business" (refines Q-V4) | M35 |
| Custom connectors out of scope, only estimated at 16 build hours (§5) | Already in M36; keep it a line item, never a build | M36, M38 |
| Settings: agency profile, branding, team, commercial defaults, notifications (§3) | Team stays out for now (Q-V6); the other five tabs (Profile, Agency, Branding, Commercial defaults, Notifications) plus Security in M39 | M39 |

## 3. New open questions (gaps table, §6)

| Id | Question | Recommended answer | Milestone |
|---|---|---|---|
| Q-V10 | **Seven or eleven templates?** The scope says "a fixed catalogue of seven"; our Phase 2b adds 4 from the Agency Templates PDF | **Answered 2026-12-08 (PM, D22): use the PDF's 10 templates.** Default until the mapping is confirmed: keep the seven and cover all ten PDF use cases (plan §2); PDF #10 stays out. Follow-up in [00-scope-change.md §7](00-scope-change.md) | Phase 2b |
| Q-V11 | **Hosting price: per app or per organisation?** The scope flags a conflict in NitroStack's published pricing; assistance rates are unpublished | **Answered 2026-12-08 (PM, D23): the app never names NitroStack or NitroCloud; the agency gets one WeKan AI Studios bill.** Default until Studios' prices are given: today's figures labelled illustrative. Follow-up in [00-scope-change.md §7](00-scope-change.md) | M37 (`rates` table) |
| Q-V12 | **Who prices and delivers custom (out-of-template) work?** | The agency: Studios records it with a feasibility verdict and "quote pending" and never prices it | M36, M37 |
| Q-V13 | **Development and Staging environments:** NitroCloud's docs describe neither | Folded into Q-V7 (ask NitroStack); until then they're labels on the shared Dev/Staging app | M19 |

Already decided, consistent with the scope's open items: client-side approval and contracts stay out (agency records the decision, M37); real model for demos is hybrid behind a flag (D19); revision analysis and the Explore assistant move to the LLM with a deterministic fallback (M34, D19); multi-user agencies later (Q-V6); real NitroStack deploy via the Studio API pending NitroStack (Q-V7).
