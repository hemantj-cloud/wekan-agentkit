# M37: Economics, proposal, approval and revisions

**Status:** Done locally, except the CEO session and the optional live conversation · **Started:** 2026-12-08 · **Completed:** 2026-12-08 (locally)
**Depends on:** M36 · **Unlocks:** M38
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W5 (part 2) / Phase C in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/sell/{economics,proposal,approval,revision}`. Supersedes most of M31 (share kit); D16 still applies.

## Tasks
- [x] Economics moved into the project (`economics()`, `Earnings`); published rates from the versioned `rates` table; extras off by default; never LLM. *(v34 `Sell.tsx` and `Earnings.tsx` ported to `frontend/src/v34/`; Fill demo data removed (no sample data). Rates still come from `published` in `pricing.ts`, labelled illustrative; the versioned `rates` table stays for when Studios publishes prices (M37-3).)*
- [x] Proposal versions: walkthrough, interactive experience link, solution brief (Markdown + PDF, `brief.ts`), estimate; regenerate in place before sharing, a new version after; `changedAssets`. Client view never shows cost or margin. *(`generateProposal` regenerates in place before sharing and makes a new version after; `changedAssets` marks what changed.)*
- [x] Client-facing resources: share page + version-scoped interactive experience; client branding only in the demo (D16). *(The interactive-experience link is the public `/share/:template` page (`PUBLIC_APP_URL`, not the prototype's hash link); client branding only in the demo.)*
- [x] The agency's name (from Settings → Branding) on the proposal document and share page header (D28, 2026-12-08). *(Brief: “Prepared by <agency>”. Share page header: “Interactive demo for <client> · from <agency>” (`by` in the link).)*
- [x] Decisions (append-only): approved, approved in part (approved part = new version, rest = its own project), changes requested, postponed, declined (hold, or delete with typed confirmation, not while live); evidence and follow-up date. Replaces "Client said yes". *(v34's decision dialog. The server refuses a decision on an unshared version (409 `NOT_SHARED`) and computes the agreement itself when a version is approved (a forged agreement is ignored). Delete goes through `DELETE /api/projects/:id`, refused while live (409 `PROJECT_LIVE`).)*
- [x] Revisions (`revision.ts`): describe → clarify → before/after → one atomic `mutate()` write → guided review Solution → Scope → Economics → Proposal; implementation locked until the new version is approved; anything live keeps serving. *(`RevisionPage.tsx` ported; Confirm changes is one edit, so one sync and one transaction. Atomicity of `applyRevision` itself: `packages/domain/test/v34-revision.test.ts`.)*
- [x] Asset rendering ([Q-V9](../v34/00-scope-change.md), decided): brief as Markdown plus a browser-made PDF (print stylesheet on the same template); walkthrough stays a recorded video; each version's assets frozen once shared. Server-side PDF/video only if clients need it later. *(As v34: Markdown + print-to-PDF brief, recorded walkthrough, frozen once shared (`persistProjects`).)*
- [x] Out of scope (product scope §5): Studios never emails or messages the client, no contracts, e-signature, CRM, payments, client portal or client-side approval. Assets are shared by link or download. *(Nothing is sent from the app; the page says so.)*
- [x] Rates (D23, answers [Q-V11](../v34/01-product-scope.md)): one WeKan AI Studios bill for hosting and AI usage; never name NitroStack or NitroCloud. Until the PM gives Studios' prices, today's figures are Studios rates labelled illustrative (not "published"), with their "checked on" date. Remove Earnings' three NitroStack mentions (TD-D5). *(Earnings and Sell say “WeKan AI Studios rates, illustrative … checked <date>”; the three NitroStack mentions in Earnings and three in Sell removed (TD-D5).)*
- [x] ~~CEO preview for Pablo (D24)~~ **Dropped (D31, 2026-12-08).** *(script written: [../v34/ceo-preview-demo-script.md](../v34/ceo-preview-demo-script.md). The preview deployment, dry run and session are owner actions, listed in the README.)*
  - original task: CEO preview for Pablo (D24), once Discovery and Proposal work end to end: a separate preview deployment (own env: `PREVIEW_EMAILS`, `AI_ANON_ENABLED=1`, its own database, not production), a written 15-minute demo script through all four stages starting from a real WeKan client's website (one or two backup sites ready), a dry run, then the session with Pablo. State up front that deploy is simulated and labelled (Q-V7). Record his decision in the README.

- [x] Commercial defaults from Settings (v34 UI check, 2026-12-08): hourly rate, target setup and monthly margins, proposal validity (days); new estimates start from them, existing projects keep their own figures; blank = illustrative defaults. *(The domain already seeds new estimates from `settings` (`model.ts`); the Settings form that edits them comes with Settings in M39 (M37-4).)*

- [x] A shared proposal waiting for a decision shows on Home with its follow-up date; closing that question records nothing (v34 alignment check, 2026-12-08). *(Home now uses v34's project rows: Needs attention, Waiting on clients (“Proposal v2 · shared Dec 8 · follow up …”), In progress, Live, On hold.)*
- [x] Cancelling a requested change discards the revision draft and changes nothing (v34 alignment check, 2026-12-08). *(Cancel deletes the draft; the sync now replaces records instead of merging, so a deleted field is deleted on the server too (test).)*

- [ ] Optional (M35-7, from M34-2) *(not started; was deferred to after the CEO preview, M37-5; the preview is dropped (D31), so this waits for a product decision)*
  - original task: Optional (M35-7, from M34-2): a live model conversation in the interactive experience, behind preview mode (D24) and the M34 caps, with the scripted sandbox as fallback.

## Decided here (defaults, PM to confirm)

| # | Question | Default taken | Why |
|---|---|---|---|
| M37-1 | Who records the agreement Production checks? | The server, from the stored project, when a shared version is approved (`projectSync.ts`); the page's copy is ignored | D19: prices and approvals come from rules, not the browser |
| M37-2 | Where does the interactive-experience link point? | The public share page on `PUBLIC_APP_URL`, with the agency's name in its header (D28) | The prototype's link only works where the prototype runs |
| M37-3 | Published `rates` table vs v34's `published` constants | Keep v34's figures, labelled illustrative with their checked date, until Studios publishes prices (D23) | Same numbers either way today; the table is ready for real prices |
| M37-4 | Settings → commercial defaults | Domain support now; the form with Settings (M39) | Settings is one v34 page; split it and it ships twice |
| M37-5 | Live model conversation in the interactive experience | Deferred until after the CEO preview; preview dropped (D31), now waits for a product decision | Optional; the scripted sandbox is deterministic for the demo |

Paste-ready Slack question for the PM (Dutta):

> Hi Dutta, the proposal stage is rebuilt: economics, proposal versions, the client's decision, and requested changes that become v2 after a guided review. Two checks. 1) The interactive-experience link the agency sends now says “Interactive demo for <client> · from <agency>” at the top. Is the agency's name OK there, or only on the brief? 2) Hosting and AI rates are labelled “WeKan AI Studios rates, illustrative, checked 2 Dec 2026”. When will Studios' real prices be ready, and should we hide the figures until then?

## Done when
- [x] e2e: v1 → changes requested ("send into their Salesforce CRM", "a weekly report") → v2 from Economics (`frontend/tests/project.e2e.mjs`, run from `tests/e2e.mjs` signed in, desktop); revision atomicity in `packages/domain/test/v34-revision.test.ts` (injected failure applies nothing). *(Two projects for one client: the M36 sync test “another solution starts a separate project”.)*
- [x] Every figure in the brief equals `economics()`; the definition of done in 00-migration-rules.md §5 is met. *(The brief and proposal read `economics()` through `generateProposal`; axe clean on economics, proposal, approval, revision and Home after one fix (keyboard-scrollable scenario table); both viewports, no overflow.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Ported `Sell`, `Earnings`, `RevisionPage`; decisions and agreement on the server; jsonb key order no longer breaks frozen-version checks (`canon` in `services/workspace.ts`); sync replaces records (deleted fields stay deleted); Home on projects; share page names the agency; demo script for D24. Tests: sync 6, projects 8, e2e journey. | M38 (Implementation). Owner: preview deployment for Pablo. |
