# Scope change: rebuild the product layer on prototype v34

**Written:** 2026-12-08 · **Status:** adopted as the plan (D18–D21). The owner decided every question in §7 on 2026-12-08 (brand: WeKan AI Studios; all others as recommended). Only one external answer remains: NitroCloud's production URL, Studio API support and app cap (NitroStack, Q-V7)
**Source:** roadmap "WeKan AI Studios — Technical Implementation Assessment & Roadmap" (2026-12-08; byline "Avi"), shared by the PM, Dutta, stored as [roadmap-2026-12-08.pdf](roadmap-2026-12-08.pdf)
**Also:** the PM's product scope of the same day, compared in [01-product-scope.md](01-product-scope.md). It agrees with this plan and adds questions Q-V10 to Q-V13. The PM's "Studios core flow" page (gates, fixed rules, engineering's call, seven questions) is answered in [02-core-flow-answers.md](02-core-flow-answers.md).
**Milestones:** [M32](../screens_and_routes/M32-domain-resync-v34.md) → [M33](../screens_and_routes/M33-projects-schema-and-api.md) → [M34](../screens_and_routes/M34-llm-service.md) ∥ [M35](../screens_and_routes/M35-onboarding-v34.md) → [M36](../screens_and_routes/M36-discovery-and-scope.md) → [M37](../screens_and_routes/M37-economics-proposal-revisions.md) → [M38](../screens_and_routes/M38-implementation-v34.md) → [M39](../screens_and_routes/M39-operations-v34.md) → [M40](../screens_and_routes/M40-v34-verification-and-release.md)

## 1. What changed, in one paragraph

We ported prototype **v18**. The product is now **v34**, which adds 19 screen files (among them `Discover`, `Sell`, `Deliver`, `Live`, `Project`, `RevisionPage`, `Experience`, `Explore`, `Artifacts`, `Craft`, `Playground`, `Stationery`, `Widgets`), 9 logic modules (`scope`, `proposal`, `revision`, `scenarios`, `story`, `sandbox`, `brief`, `insurance`, `clientBrand`) and 6 CSS layers (corrected 2026-12-08). The platform we built (M00–M04, M08, M16, M17) stays. The product layer is rebuilt on top of it. The unit of work becomes a **project** (one solution, one client). The seven-stage solution stepper becomes four stages: **Discovery → Proposal (Sell) → Implementation (Deliver) → Operations (Live)**. A recorded, versioned **proposal approval** replaces "Client said yes: start building". An **LLM layer** is added. It proposes and the domain decides: no model output ever sets a price, authorises an action or moves a state machine.

## 2. Keep, adapt, relocate, build new

| Area | Today (v18 port) | v34 requirement | Change | Where |
|---|---|---|---|---|
| Platform: monorepo, Neon/Drizzle, sessions, Google OAuth, CSRF/limits/headers, workspace scoping, site reader + cache, Vercel, CI, cron | M00–M04, M08, M16, M17 | Same | **Keep** | – |
| Domain package | v18 rules, 55 tests | v34 `model`, `conversation`, `intake`, `discovery`, `pricing`, `catalogue`, `billing`, `advisor`, `walkthroughs` changed; 9 new modules | **Adapt** (re-sync) | M32 |
| Unit of work | `work` = one template for one client, several per client | `project` = exactly one solution; another solution is a new project | **Adapt** (migrate `work` → `projects` in place) | M33 |
| Onboarding questions | `/start/questions` | Asked in Discovery only while an answer changes the recommendation, scope or price | **Relocated** | M35, M36 |
| Onboarding economics | `/start/economics` | Lives in Proposal → Economics | **Relocated** | M35, M37 |
| Onboarding "extra" step | Notes, links, files | "Edit or add information" editor (Client · What we found · Add information) | Modified | M35 |
| Website analysis | One summary | Up to three titled findings with source quotes, editable (LLM, deterministic fallback) | Modified + **New** | M34, M35 |
| Opportunity selection | Ranked list, opportunity page | Single-select picker → Experience → Why → Continue | Modified | M35 |
| Demo | Scripted chat + canvas | Four-act experience; completion read from validated state (`scenarioOf`, `outcomeOf`); non-chat sandboxes; business artifacts; client branding | Modified + **New** | M32, M35 |
| Save and sign-in | Agency form → solution | Reveal → sign-in. Path A: project at `discover/client?welcome`. Path B (sample): nothing saved, `projects/new?first` | Modified | M35 |
| Discovery | Client detail page only | Client, questions, understanding (sourced evidence), solutions, scope | **New** | M36 |
| Scope of work | Capability toggles in Build | Acceptance criteria, rules, systems, responsibilities, custom requirements with feasibility; read-to-end confirmation; scope fingerprint | **New** | M36 |
| Commercial approval | "Client said yes" button | Versioned proposal (four assets), sharing, decision (approved / partial / changes / postponed / declined) with evidence and follow-up date | **New** | M37 |
| Requested changes | None | Revision: describe → clarify → before/after → one atomic write → guided review | **New** | M37 |
| Setup and access | Sandbox connect in Build | Simulated OAuth or a copyable client request; no credentials; after approval | Modified | M38 |
| Build | Capability configuration | Deterministic assembly that names the failing step and its fix | **New** (logic) | M38 |
| Review | None | Human review of the tested build before deploy | **New** | M38 |
| Production gate | Critical tests pass | Critical tests **and** approval of the current proposal version | Modified | M38 |
| Operations | Maintain | Eight views + Update solution (draft beside the live version) | Modified + **New** | M39 |
| Navigation | Home, Clients, Templates, Billing, Account | Home, Clients, Projects, Templates, Billing, Settings (seven tabs), Help | Modified | M39 |
| Routes | `/solutions/:workId/*` | `projects/<id>/<stage>/<step>` with legacy redirects | Modified | M33 |
| Billing, test suite, fingerprints, release resume | M12–M14 | Unchanged rules (keyed to projects) | **Keep** | – |

Nothing in today's scope is removed outright. "Relocated" means the logic is kept and moves to another stage.

## 3b. Deliberate differences from v34 (2026-12-08)

v34's `PRODUCT.md` says its structure, journeys, features and business logic are final. We follow it except where listed here; each difference is a decision, and the PM should see them together.

| v34 | Studios (agentkit) | Why | Decision |
|---|---|---|---|
| Simulated Google sign-in; data in the browser | Real Google sign-in, server sessions, Neon Postgres; rules re-checked on the server | Production app | D3–D5 |
| Prepared Star Health scenario; insurance desk grounded on it | Left out; the insurance capability keeps labelled fictional sandbox data | Star Health is a real company | Q-V4, migration rules §2 |
| Demo workspace, Prototype menu with three storage states, Fill demo data | Left out | Prototype tools; no sample data in production | D9 |
| Medline sample via "Try a sample client" | Kept, as a fixed fictional "Sample business", never saved | | Q-V4 · **Removed 2026-12-11 (owner): there is no sample business.** |
| NitroStack named in technical and pricing contexts; "Trusted by · NitroStack customers" logo line | NitroStack and NitroCloud never named; no customer logos; one Studios bill | PM answer | D23 |
| Seven templates | The Agency Templates PDF's 10 (Phase 2b, after M32) | PM answer | D22 |
| Team & permissions tab | Left out for now (single owner) | Changes access checks everywhere | Q-V6 |
| No AI | AI layer that only suggests, with rule-based fallbacks and caps | Roadmap | D19, Q-V3 |
| – | ~~CEO preview mode for Pablo~~ (dropped, D31) | Approval demo | D24, D31 |
| Clients matched by website | Same website **and** name = same client | Branches are separate clients | D15 |

## 3. Conflicts with our current docs and decisions

| Ours | v34 / roadmap | Resolution |
|---|---|---|
| `CLAUDE.md` "Out of scope: proposals, pitch decks, agreements and negotiation… the founder clicks *Client said yes*" | Versioned proposals, assets, approval and revisions are core | **Proposals and recorded approval are now in scope (D18).** Pitch decks and negotiation stay out unless the PM says otherwise. `CLAUDE.md` notes the change; the product section is rewritten when M32 lands. |
| Lifecycle Economics → Build → Test → Preview → Deploy → Verify → Maintain | Discovery → Proposal → Implementation → Operations (22 steps) | v34 wins (D18). The release engine and fingerprints are reused. |
| **D12**: Phase 2b (Agency Templates, M27–M30) before Phase 3 | The roadmap doesn't mention the Agency Templates expansion; it starts with the v34 domain re-sync | **The v34 rebuild runs first; Phase 2b is re-planned on the v34 catalogue after M32 (D20).** Adding 4 templates to the v18 catalogue now would be rewritten by the re-sync. Decided by the owner (Q-V2). |
| **M31** share kit (pricing, video, demo link, Markdown doc, client branding) | Proposal assets (walkthrough, interactive experience, brief in Markdown/PDF, estimate) + `clientBrand.ts` | **M31 is superseded** by M32 (client branding) and M37 (proposal assets). D16 still applies: no agency branding on client-facing views. |
| **D1** brand "WeKan AI Kit" | Product named "WeKan AI Studios" | **Decided: "WeKan AI Studios"** (owner, 2026-12-08, Q-V5; D1 updated). One constant in `frontend/src/brand.ts`; wordmark from v34 `src/product/Brand.tsx`. |
| `work_client_template_idx` unique on `(client_id, template_id)` | Partial approval: "the rest becomes its own project", which can be the same client and template | **M33 drops this unique index** (or replaces it with a rule in the domain). |
| D17: the agency pays hosting and AI usage | LLM in **anonymous** onboarding calls a paid model before any agency exists | The platform pays for anonymous calls. Default: anonymous visitors start on the deterministic fallback, with per-visitor, per-IP and global caps (Q-V3). |

## 4. Where the roadmap is out of date (status on 2026-12-08)

The roadmap was written from the tracker ZIP, not the code. Corrections, all verified today:

- **M17 B4–B7 are done and verified**, not "Unverified (open)": component tests (8 onboarding + 6 shell), empty-state e2e, shell audit, axe clean on every route at both viewports, keyboard-only pass 18/18 (two real fixes: route focus on lazy pages, visible focus rings). B8 recorder dry run done. M16 and M17 are Done.
- **Clients are no longer unique on `(workspace_id, host)`**: M17 C1 (D15) changed the rule to same host **and** same name; migration `0002` replaces the unique index. It is on dev and test; **production still needs `npm run db:migrate -- --prod`** before the next API deploy, and before the `work → projects` migration.
- **Test counts:** 55 domain, 63 backend, 17 frontend component tests; full signed-in e2e 156/156. CI is green on the last pushed commit (`71fcf81`); 11 local commits (C1, B7 fixes, docs) aren't pushed yet.
- **PM questions already answered on 2026-12-07** (roadmap §9 #5, and part of the M17 A4 list): who pays hosting and model usage = the agency, with spending limits and alerts (D17). Agency isolation, shared homepage cache, deterministic opportunities (D14), branches as separate clients (D15), client branding on demos (D16), anonymous onboarding unchanged (D13). Still open: Phase 3 order, live connections before approval, Google Drive verification.

## 5. Phase 3 (M18–M26) changes

Phase 3 stays the plan for making simulations real, behind the product rebuild. Changes from the roadmap:

- **M19 (real deploy): an API exists after all, but it isn't public.** The roadmap found no documented deploy API (dashboard Git/ZIP only) and a 10-app default cap per organisation. Checked 2026-12-08: persona-ai already deploys through NitroCloud's **Studio API** (`persona-ai/backend/src/adapters/nitrocloud.adapter.ts`, used by `deploy.service.ts`): Bearer API key; `GET /api/v1/studio/organizations`, `GET|POST /api/v1/studio/apps`, `POST /api/v1/studio/apps/deployments/presign` (returns a deployment id and an S3 presigned URL; env vars passed here), `PUT` the ZIP to S3, `POST /api/v1/studio/deployments/:id/upload-complete`, `POST …/:id/confirm`, `GET …/:id/status` (polled until live), `POST …/:id/reject`, `GET /api/v1/studio/deployments/current`. Only one pending deployment per account at a time. It isn't publicly documented, and persona's env points at a local NitroCloud (`http://localhost:4000`); agentkit's `NITROCLOUD_API_URL` is empty. **Plan:** M19 reuses this flow (one app per Production solution, one shared app for Dev, Staging and demos, deploys queued because only one can be pending). Still needed from NitroStack: the production base URL, confirmation that the Studio API is supported for this use, and the app cap.
- **M18 (MCP runtime)** adds a `sandbox` data driver: demo and production share the same tool handlers and differ only in the data driver and connection state.
- **M22 (live model)** merges into the LLM service (M34): one `ai/` service, OpenRouter, per-task prompts with zod output schemas, a per-workspace monthly spend cap and an `ai_calls` log. The demo engine is **hybrid**: scripted v34 engine by default, live model on sandbox tools behind a flag.
- **M21** adds the eight Operations views' data needs (usage against estimate, incidents).
- The 11-template expansion (Phase 2b) lands before M18, so the runtime gets one controller per final template.

## 6. New order (work queue)

1. **Owner:** get the v34 prototype source (commit `4a03724`) into `../Ui-inspiration` (or a sibling read-only folder). **M32 can't start without it**: the local `Ui-inspiration` is v18, and neither Downloads zip contains v34 modules.
2. **M32** domain re-sync (blocks every product milestone).
3. **M33** projects schema and API (production migration with a Neon branch backup first).
4. **M34** LLM service runs in parallel from M32 onward; **M35** onboarding after M33.
5. **M36** Discovery and scope → **M37** economics, proposal, approval and revisions → **M38** Implementation → **M39** Operations → **M40** verification and release.
6. **Phase 2b** (M27–M30) re-planned on the v34 catalogue, then **Phase 3** (M18–M26).

No effort estimates, as in the roadmap: the v34 source hasn't been seen, so M32 can't be sized yet.

## 7. Decisions on the open questions (owner, 2026-12-08)

**2026-12-08:** the owner chose **"WeKan AI Studios"** as the brand and accepted every other recommended answer below as the decision (D1, D21). The v34 repo and the wordmark were found the same day (Q-V1, Q-V5). One item still needs an outside answer: NitroCloud's production URL, API support and app cap (NitroStack, Q-V7). If the PM disagrees with a decision, record his answer here, in the README decision log and in the milestone named. Nothing here is built yet.

| Id | Question | Decision | Why | Applies to | Status |
|---|---|---|---|---|---|
| Q-V1 | v34 source | **Resolved 2026-12-08:** the repo is `github.com/abhishekd-afk/wekan-ai-studios` (public; HEAD `4a03724` "v34: final UI/UX refinement"), cloned read-only to `../wekan-ai-studios-v34`. | Diffable against v18, and later v34 changes can be pulled. | M32 (blocked without it) | Resolved |
| Q-V2 | Agency Templates (7 → 11) order | **Pause** until M32; then add the 4 templates on the v34 catalogue, before Phase 3. | M32 replaces the catalogue, discovery and demo-script modules that Phase 2b edits; doing it now means doing it twice. Before M18 so the runtime gets one controller per final template. | D20, M27–M30 | Decided (owner, 2026-12-08) |
| Q-V3 | LLM before sign-in, and spend caps | **Anonymous visitors start on the deterministic fallback** (findings from `evidenceFor` signals, `rank()` ranking). Switch the model on for them only after the 30-site evaluation passes (≥95% schema-valid, 100% quotes verbatim). Signed-in workspaces use the model from the start. Caps: anonymous ≈3 model calls per session plus a per-IP daily limit; per workspace a monthly cap (e.g. $20) with alerts at 50/80/100% and the fallback at the cap; a global daily budget for all anonymous use (figure set in M34 from measured cost per call). At any cap the user gets the fallback, never an error. | Anonymous calls are paid by the platform before any agency exists (D17 covers agencies only); abuse and cost risk; D19 already requires a fallback. | M34, M35 | Decided (owner, 2026-12-08) |
| Q-V4 | Path B (sample client) in production | **Yes: one fixed, fictional, labelled sample** ("Sample business"), defined on the server, never written to the database; no real company names. Use the prototype's fictional **Medline** scenario for it (the product scope requires prepared scenarios to be labelled; Star Health is real and stays out). | Gives agencies without a client a way in while keeping "no invented facts" and the honesty labels. | M35 | Decided (owner, 2026-12-08) · **Removed 2026-12-11 (owner): there is no sample business.** |
| Q-V5 | Brand name | **"WeKan AI Studios".** The wordmark is in the v34 repo: `src/product/Brand.tsx` (the official WeKan logo from `public/brand/wekan.svg`, lettering in the current text colour, with "AI Studios" set in type beside it; `aria-label="WeKan AI Studios"`). Port that component. | One constant (`frontend/src/brand.ts`) plus the page title; cheap to change. | M35 (D1 stays until answered) | Resolved |
| Q-V6 | Team members and roles | **Not now.** Single-owner workspaces; the Settings team tab is left out (or shown as "Coming soon"). Its own milestone after M40. | Memberships and role checks change `requireWorkspace` and the security of every route. | M39 | Decided (owner, 2026-12-08) |
| Q-V7 | NitroCloud deploy API, environments, app cap | persona-ai already deploys through NitroCloud's **Studio API** (`persona-ai/backend/src/adapters/nitrocloud.adapter.ts`, used by `deploy.service.ts`): Bearer API key; `GET /api/v1/studio/organizations`, `GET|POST /api/v1/studio/apps`, `POST /api/v1/studio/apps/deployments/presign` (returns a deployment id and an S3 presigned URL; env vars passed here), `PUT` the ZIP to S3, `POST /api/v1/studio/deployments/:id/upload-complete`, `POST …/:id/confirm`, `GET …/:id/status` (polled until live), `POST …/:id/reject`, `GET /api/v1/studio/deployments/current`. Only one pending deployment per account at a time. It isn't publicly documented, and persona's env points at a local NitroCloud (`http://localhost:4000`); agentkit's `NITROCLOUD_API_URL` is empty. **Decided:** M19 uses this Studio API; one app per Production solution, one shared app for Dev, Staging and demos; deploy stays simulated and labelled until we have a production URL. **Ask NitroStack:** (a) the production base URL, and whether the prod key works there; (b) is the Studio API supported for programmatic deploys from another product; (c) can the 10-app cap be raised per organisation? | The roadmap found no documented API; persona-ai's adapter targets an undocumented `localhost:4000`. | M19 | Decided; production URL and app cap needed from NitroStack before M19 | **Found 2026-12-08 (D30):** prod API `https://api.nitrostack.ai/api/v1`; Studio API covers persona-ai’s deploy flow; JWT via `nsk_live_` key; cap 3 apps per organisation unless an admin raises it.
| Q-V8 | Who pays hosting and model usage | **Answered 2026-12-07 (D17):** the agency pays, with spending limits and threshold alerts. The roadmap's §9 #5 is closed. | – | M21, M22, M34 | Answered (PM, 2026-12-07) |
| Q-V9 | Proposal asset rendering | **Markdown plus a browser-made PDF** (print stylesheet on the same template) first; the walkthrough stays a recorded video; each version's assets are frozen once shared. Server-side PDF/video later, only if clients need identical files or email attachments. | Headless Chrome on Vercel hits function size and time limits; browser output is enough for sharing. | M37 | Decided (owner, 2026-12-08) |
| Q-V10–Q-V13 | From the product scope: seven or eleven templates; per-app or per-organisation hosting price; who prices custom work; Dev/Staging environments | See [01-product-scope.md](01-product-scope.md) §3. **2026-12-08, PM:** Q-V10 = the PDF's 10 templates (D22); Q-V11 = no NitroStack/NitroCloud in the app, one Studios bill (D23) | – | Phase 2b, M36, M37, M19 | Q-V10, Q-V11 answered (follow-ups below); Q-V12 decided; Q-V13 folded into Q-V7 | **Answered 2026-12-08:** templates = Templates_Agency_Kit.pdf only (D26); prices not built, token usage recorded per agency (D27).

**Earlier open items (M17 A4 / Q3.4), decided the same day:**

| Id | Question | Decision | Applies to | Status |
|---|---|---|---|---|
| A4-1 | Phase 3 order | Keep the design's order: R2 → R1 → R5/R6 → R10 → R9 → R3/R4 → R7 → R8 → R11, after the v34 rebuild and Phase 2b. | Phase 3 | Decided (owner, 2026-12-08) |
| A4-3 | Live client connections before approval | **Sandbox only until the current proposal is approved**; live connections in Implementation → Setup and access. Matches v34, where setup comes after approval. | M38, M20 | Decided (owner, 2026-12-08) |
| Q4 | When to start Google Drive verification | **Start now:** Google's restricted-scope review takes weeks and starting costs nothing; Calendar can launch first meanwhile. | M20 (owner/PM action) | Decided; owner to start the verification |
| M17 follow-ups | Spending-alert thresholds; pause at 100% | 50 / 80 / 100% alerts; at 100% new model calls fall back to deterministic (nothing live is stopped); hosting keeps running. | M21, M34 | Decided (owner, 2026-12-08) |

### Paste-ready Slack message

> Hi Dutta, thanks for the v34 roadmap. We've mapped it onto our tracker (milestones M32–M40) and will follow its order, starting with the domain re-sync from the wekan-ai-studios repo (v34, commit 4a03724). One thing we need, then the decisions we've made so you can flag anything you disagree with:
>
> **Need from you (via the NitroStack team)**
> 1. **NitroCloud deploys:** persona-ai already deployed through NitroCloud's Studio API (create app → presigned ZIP upload → confirm → poll status), but its config pointed at a local NitroCloud. Could they tell us (a) the production base URL for that API and whether our prod key works there, (b) whether the Studio API is OK to use for programmatic deploys from AgentKit/Studios, and (c) whether the 10-app limit per organisation can be raised? Until then deploy stays simulated and labelled.
>
> **Decided (shout if you disagree)**
> 2. The product is renamed **WeKan AI Studios**, using the logo from the v34 prototype (WeKan mark + "AI Studios").
> 3. Agency Templates (7 → 11) move to right after the re-sync, on the v34 catalogue, so they aren't built twice.
> 4. AI before sign-in: anonymous visitors get the non-AI fallback until our 30-site test passes; signed-in agencies get the model from day one. Caps: ~3 model calls per anonymous session plus a per-IP daily limit, a monthly cap per workspace (~$20) with alerts at 50/80/100%, and a daily budget for all anonymous use. At a cap people get the fallback, never an error.
> 5. Sample client (Path B): one fixed, fictional, clearly labelled sample business that is never saved.
> 6. Team members: one owner per workspace for this release; members and roles as a separate milestone after it.
> 7. Proposal files: brief as Markdown plus a browser-made PDF, frozen once shared; server-side PDF/video later if clients need it.
> 8. Phase 3 order stays as proposed; live client connections only after the proposal is approved (sandbox before); we'll start Google Drive verification now since it takes weeks.
> 9. NitroCloud: one app per production solution, one shared app for dev/staging/demos.
> 10. Who pays hosting and AI usage is already settled (your answer on 12-07: the agency, with limits and alerts), so §9 #5 in the roadmap is closed.

### Follow-up Slack message (2026-12-08, after the PM's answers on templates and billing)

> Hi Dutta, thanks for the answers on templates and billing. We've recorded them: the app will use the 10 templates from the Agency Templates PDF, and it won't mention NitroStack or NitroCloud anywhere; agencies get one WeKan AI Studios bill. Two follow-ups so we build the right thing (we'll use the defaults in brackets until you say otherwise):
>
> 1. **Which templates exactly?** Today's seven are Knowledge & Action, Lead Qualification & Booking, Reactivation, Client Onboarding, Briefing, Requests and Shopify. The PDF's 10 overlap with five of them, add four new ones (Self-Service & Resolution, Sales & CRM, Collections, Document Review) and #10 "AI-Native SaaS Integration". Should we (a) keep the seven and add the four new ones, so all ten PDF use cases are covered (11 templates), or (b) ship exactly the PDF's ten, dropping Reactivation and Client Onboarding and adding #10? *(Default: (a), with #10 left out because it reads as our own pitch rather than something an agency sells to a client.)*
> 2. **What does Studios charge?** With one Studios bill, the hosting and AI-usage prices are Studios' prices, not NitroStack's. Are they the same figures as NitroStack's per-app plans and token rates, or a markup? Per app or per workspace, and in USD? *(Default: today's figures, shown as Studios rates labelled "illustrative" until you confirm.)*

### From the v34 UI check (2026-12-08)

| Id | Question | Default until answered | Applies to |
|---|---|---|---|
| Q-V14 | v34's Branding tab puts the agency's name (and colour) on proposals; D16 says client-facing demos carry only the client's branding. Where may the agency's name appear? | On the proposal brief only, never on demos or the share page | M37, M39 | **Answered 2026-12-08 (D28): yes, the agency’s name is on proposals.**
| Q-V15 | v34's Notifications tab saves four preferences but sends nothing. Do agencies need real notifications at launch? | Preferences only; real agency alerts (spending, failures) with M24 | M39, M24 | **Answered 2026-12-08 (D29): not at launch.**

### Slack paragraph: preview for Pablo (D24, 2026-12-08) — dropped (D31), don't send

> *Preview for Pablo*
> We'd like Pablo to see the full product without the cost limits. His Google account gets a preview mode: AI on from the first screen, the demo chat on the live model, and a higher spending cap, on a separate preview link so production isn't affected. The product's rules stay on, because they're what he's approving: AI suggests, but prices, approvals, tests and deploys always come from fixed rules. Deploys stay simulated and labelled until NitroStack confirms its production API. Best demo: Pablo enters the website of one of WeKan's real clients and watches it go from findings to a proposal. We'd aim for this once Discovery and Proposal are built (M37). Does that timing work, and which client would he like to use?

## 8. Risks

- **Domain drift:** `model.ts` and `conversation.ts` changed by 600+ lines each. Port the v34 tests first; keep all rules in `packages/domain`.
- **LLM over-reach:** enforce "the LLM proposes, the domain decides" with output schemas, deterministic validation and review.
- **Production `work → projects` migration:** Neon branch backup, dry run, verify script (the M19 pattern). Apply the pending C1 migration first.
- **Slow Neon from this machine** (300–1000 ms, and the router DNS issue of 2026-12-08) slows database tests; keep CI on its own `agentkit_ci` database.
