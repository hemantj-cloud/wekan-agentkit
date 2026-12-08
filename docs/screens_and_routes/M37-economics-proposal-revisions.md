# M37: Economics, proposal, approval and revisions

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M36 · **Unlocks:** M38
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Roadmap:** W5 (part 2) / Phase C in [../v34/roadmap-2026-12-08.pdf](../v34/roadmap-2026-12-08.pdf)

`projects/:id/sell/{economics,proposal,approval,revision}`. Supersedes most of M31 (share kit); D16 still applies.

## Tasks
- [ ] Economics moved into the project (`economics()`, `Earnings`); published rates from the versioned `rates` table; extras off by default; never LLM.
- [ ] Proposal versions: walkthrough, interactive experience link, solution brief (Markdown + PDF, `brief.ts`), estimate; regenerate in place before sharing, a new version after; `changedAssets`. Client view never shows cost or margin.
- [ ] Client-facing resources: share page + version-scoped interactive experience; client branding only in the demo (D16).
- [ ] The agency's name (from Settings → Branding) on the proposal document and share page header (D28, 2026-12-08).
- [ ] Decisions (append-only): approved, approved in part (approved part = new version, rest = its own project), changes requested, postponed, declined (hold, or delete with typed confirmation, not while live); evidence and follow-up date. Replaces "Client said yes".
- [ ] Revisions (`revision.ts`): describe → clarify → before/after → one atomic `mutate()` write → guided review Solution → Scope → Economics → Proposal; implementation locked until the new version is approved; anything live keeps serving.
- [ ] Asset rendering ([Q-V9](../v34/00-scope-change.md), decided): brief as Markdown plus a browser-made PDF (print stylesheet on the same template); walkthrough stays a recorded video; each version's assets frozen once shared. Server-side PDF/video only if clients need it later.
- [ ] Out of scope (product scope §5): Studios never emails or messages the client, no contracts, e-signature, CRM, payments, client portal or client-side approval. Assets are shared by link or download.
- [ ] Rates (D23, answers [Q-V11](../v34/01-product-scope.md)): one WeKan AI Studios bill for hosting and AI usage; never name NitroStack or NitroCloud. Until the PM gives Studios' prices, today's figures are Studios rates labelled illustrative (not "published"), with their "checked on" date. Remove Earnings' three NitroStack mentions (TD-D5).
- [ ] CEO preview for Pablo (D24), once Discovery and Proposal work end to end: a separate preview deployment (own env: `PREVIEW_EMAILS`, `AI_ANON_ENABLED=1`, its own database, not production), a written 15-minute demo script through all four stages starting from a real WeKan client's website (one or two backup sites ready), a dry run, then the session with Pablo. State up front that deploy is simulated and labelled (Q-V7). Record his decision in the README.

- [ ] Commercial defaults from Settings (v34 UI check, 2026-12-08): hourly rate, target setup and monthly margins, proposal validity (days); new estimates start from them, existing projects keep their own figures; blank = illustrative defaults.

- [ ] A shared proposal waiting for a decision shows on Home with its follow-up date; closing that question records nothing (v34 alignment check, 2026-12-08).
- [ ] Cancelling a requested change discards the revision draft and changes nothing (v34 alignment check, 2026-12-08).

## Done when
- [ ] e2e: Path B journey with two projects, v1 → changes requested ("send into their Salesforce CRM", "a weekly report") → v2 from Economics; revision atomicity test (injected failure applies nothing).
- [ ] Every figure in the brief equals `economics()`; the definition of done in 00-migration-rules.md §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
