# M41: Close the gaps found by the PM review pack

**Status:** Phase A done (PR #3, `e2ba127`, deployed 2026-12-09); Phase B waits for the PM, Phase C for the catalogue · **Started:** 2026-12-09 · **Completed:** –
**Depends on:** M40 (live on `master`) · **Source:** [../PM-REVIEW.md](../PM-REVIEW.md) §6–§8 (written 2026-12-09)

The PM review pack compared the code with the plan and found 12 differences (§8) and 13 open questions (§6). Not every gap should be closed now:

- Some are **cheap and clearly right**: fix them before Dutta reviews.
- Some are **product questions**: wait for his answer instead of guessing.
- Some would be **thrown away by the new 10-template catalogue (D26)**: do them inside that milestone.

Every phase ends by updating `docs/PM-REVIEW.md`, so the document always matches the code.

## Phase A: fix now, before sending the review pack (about half a day)

| # | Gap (PM-REVIEW §) | Task | Files | Check |
|---|---|---|---|---|
| A1 ✅ | AI findings carry no AI label (§8 #1, §6 Q5) | Where a finding has `by: 'ai'`, show "Summarised by AI from the homepage" next to its source. Edited findings keep "Edited by you". | `frontend/src/v34/Onboarding.tsx` (~l.319), `frontend/src/v34/Discover.tsx` (~l.208) | Component test with an AI finding and a rule-based one; e2e signed in with `AI_MODEL` set (fake provider); axe clean at 1440 and 390 |
| A2 ✅ | Tracker out of date (§8 #4, #6, #7, #12) | README table: M32–M39 Done, M40 In progress, add M41; tick M33's production migration; feature inventory V5–V13 ✅; remove or fix the `phase2.md` link (TD-Q7) | `docs/screens_and_routes/README.md`, `M33-…md`, `03-feature-inventory.md`, `docs/tech-debt.md` | Read through |
| A3 ✅ | `CLAUDE.md` says the screens are v18 (§8 #5) | Rewrite "Where the code is": screens are v34 in `frontend/src/v34/`; only Templates and Share still use v18 helpers (until Phase C) | `CLAUDE.md` | Read through |
| A4 ✅ | M34 reads as if all AI tasks are live (§8 #2) | Add a line to M34: only website findings are used; the six others wait for PM Q6 | `M34-llm-service.md` | Read through |
| A5 ✅ | Branch protection "needs GitHub Pro" (§8 #10) | Update TD-Q5: the repo is public, so it's free. **Owner:** require CI on `master` | `docs/tech-debt.md`; GitHub settings | Settings page shows the rule |
| A6 ✅ | Last `master` CI run cancelled (§8 #11) | Re-run it (the PR for this milestone does that anyway) | – | Green run on `master` |
| A7 ✅ | **Update the review pack** | §3 (AI row), §6 Q5 → "Done", §7.2, §8 rows #1, #2, #4–#7, #10–#12 → "Fixed in M41 (commit …)", §10.5 (AI label check now `grep -rn "by === 'ai'" frontend/src`), header commit and date | `docs/PM-REVIEW.md` | Every §10.5 check passes as written |
| A8 ✅ | Release | One branch and PR; CI green; merge; deploy web (A1 is a frontend change). No migration. | – | Production e2e: `BASE=https://wekan-agentkit.vercel.app node tests/e2e.mjs` |

✅ = done and verified on the branch. A6 and A8 close after the merge and deploy (owner go-ahead).

**Found while doing Phase A (not fixed: outside Phase A, waits for an OK):**
- The Add client intake read (`POST /api/clients/intake/site-read`, `routes/clients.ts`) doesn't call the model, so a signed-in agency adding a client gets rule-based findings; the onboarding read and a client's re-read do call it. PM-REVIEW §8 #13.
- The client detail page (`screens/workspace/Clients.tsx` → v18 `screens/Opportunity.tsx`) also uses the v18-era `screens/Demo.tsx`: add it to C1. PM-REVIEW §8 #3 updated.
- A1 also labels the findings in "Why this solution" (`v34/Explore.tsx`), which shows the same findings with their sources.

Then send the PR link and the Slack message to Dutta.

## Phase B: after Dutta answers (only what he says yes to)

| # | Question (PM-REVIEW §6) | Task if yes | Size |
|---|---|---|---|
| B1 | Q6 AI suggestions in Discovery | Wire `rankingTask`, `requirementsTask`, `scopeWordingTask` as labelled "AI suggestion" chips the agency accepts one at a time; new endpoint(s) under `/api/projects/:id/ai/*` with the M34 caps | Medium (1–2 days) |
| B2 | Q7 live solution after a post-approval scope change | Home row "Needs re-approval" for a live project whose agreement is stale | Small |
| B3 | Q8 share link integrity | HMAC-sign share links (`SHARE_SECRET`), refuse edited ones with a friendly page | Small–medium |
| B4 | Q4 AI before sign-in | Owner sets `AI_ANON_ENABLED=1` on the API project and redeploys; watch `ai_calls` for a week | Config only |
| B5 | Q2 Studios prices | Fill the `rates` table, drop the "illustrative" label | Depends on his answer |
| B6 | **Update the review pack** | Move each answered question from §6 to §5 with the decision and its D number; update §3 and §7 | – |

## Phase C: inside the 10-template catalogue milestone (D26), not before

**Moved (2026-12-09):** C1, C3 and C4 are tasks E4, E5 and E8 of [M45](M45-kit-experience-and-screens.md); C2 and C5 are R1 and R3 of [M48](M48-kit-verification-and-release.md). The table below is kept for history.

These gaps sit on per-template code that the catalogue replaces. Fixing them now means doing them twice.

| # | Gap | Task |
|---|---|---|
| C1 | Share page, Templates page and the client detail page's opportunity panel use the v18-era demo (§8 #3) | Move all three to v34's `Experience` (as Onboarding and Discover do), per new template |
| C2 | Walkthrough videos recorded from the old demo | Re-record for the 10 templates with `scripts/record-walkthroughs.mjs`; keep "Recorded simulation · sample data" |
| C3 | v18 leftovers (TD-V1, TD-V9) | Delete `packages/domain/src/v18.ts` and `POST /api/work`, `POST /api/clients` with `templateId`, once C1 removes the last callers; update backend tests |
| C4 | Journey 31 (insurance multi-turn) partly covered | Browser checks per new template's finish lines instead |
| C5 | **Update the review pack** | §3 catalogue row, §7, §8 #3 → fixed; remove the "seven templates" line |

Journeys 32 and 33 (illustration motion, guided takeover and reduced motion) aren't template-specific: add their browser checks to Phase A if there's time, otherwise to C.

## Not gaps (leave as is)

- `projects` beside `work` (§8 #8) and five Settings tabs (§8 #9): deliberate decisions, already in §5.
- Releases in `work.data` jsonb (TD-P3), real deploy, integrations and email: Phase 3, blocked on NitroCloud access (§6 Q3).

## Done when
- [x] Phase A merged and deployed; production e2e passes; `docs/PM-REVIEW.md` §8 shows no open doc-lag rows. *(2026-12-09: `e2ba127`, web deployed, production e2e 45/45, `master` CI green.)*
- [ ] Phase B: every PM answer recorded (README decision log + PM-REVIEW §5) and built where he said yes.
- [x] Phase C tasks moved into the catalogue milestone's file (M45, M48; 2026-12-09).

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-09 | Plan written from the review pack's §6–§8. | Phase A. |
| 2026-12-09 | Phase A on branch `m41-review-gaps`, PR #3: A1 AI label (`v34/aiLabel.ts`; onboarding, Discover, Why this solution; edits drop it), A2–A5 docs, A7 review pack (every §10.5 check re-run as written). Checks: typecheck; domain 183/183; frontend 25/25 (7 new in `aiLabel.test.tsx`); backend 93/93 (18 min); signed-out e2e 45/45; A1 browser check with the real model at 1440×900 and 390×844 (labels, axe, overflow, keyboard edit); `shots.mjs --all` 62 screenshots, no overflow, no axe violations; `keyboard.mjs` 23/23. Found: intake read doesn't call the model (PM-REVIEW §8 #13); client detail page uses the v18 demo (added to C1). | Owner go-ahead → merge, deploy web, production e2e, close A6/A8 and §8 #11. Owner: branch protection (TD-Q5). |
| 2026-12-09 | PR #3 merged by the owner (`e2ba127`). Web deployed to production on the owner's go-ahead (`dpl_GpjBdWnoNdkwi2J6tcTNBo8Sba4c`, aliased to https://wekan-agentkit.vercel.app); no API deploy or migration. Production e2e: first run stalled at 30/45 (TD-Q6), rerun 45/45. | Green CI on `master` → A6 and PM-REVIEW §8 #11. |
| 2026-12-09 | `master` CI on `e2ba127` green on re-run ([run](https://github.com/hemantj-cloud/wekan-agentkit/actions/runs/48150522979); attempt 1 cancelled by the shared test-DB concurrency group, TD-Q8). A6 closed, PM-REVIEW §8 #11 fixed. | Send the PR link and the Slack message to Dutta; Phase B on his answers. |
