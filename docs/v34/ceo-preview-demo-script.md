# CEO preview: 15-minute demo script (D24)

> **Dropped on 2026-12-08 (D31).** Kept for reference only; the walk-through still matches the product if a demo is wanted later.

For the session with Pablo once the preview deployment exists (owner action, see below). It walks all four stages from a
real WeKan client's website. Times are targets; skip a step rather than run over.

## Before the session (owner)

- [ ] Preview deployment, separate from production: its own database (a Neon branch, not production), `PREVIEW_EMAILS` = Pablo's Google account and the presenter's, `AI_ANON_ENABLED=1`, the AI keys and caps from M34 (`backend/.env.example`), `AI_EVAL_PASSED=1` once the nightly eval is green.
- [ ] Pick the client website (Pablo's choice, asked in the D24 Slack paragraph) plus **two backup sites** that read well. Check each with a dry run the day before: the homepage reads (not "couldn't read"), at least two findings, a solution that fits.
- [ ] Dry run of the whole script on the preview link, timed, in a fresh browser profile. Note anything slower than 5 s.
- [ ] Say up front: **deploys are simulated and labelled** (Q-V7) until the production API is confirmed; hosting and AI rates are **illustrative** (D23).

## Script

| Time | Stage | What to do | What to say |
|---|---|---|---|
| 0:00 | Start | Open the preview link signed out. | "This is what an agency sees the first time." |
| 0:30 | Onboarding | Enter the client's website. Wait for the reading screen; open one finding and its quote. | "It reads their homepage. Every finding quotes the page; nothing is invented." |
| 2:00 | Onboarding | Answer the one or two extra questions; show the opportunities; keep one. Sign in with Google, agency name, Create. | "The suggestions are ranked by rules; the AI only words them." |
| 3:30 | Discovery | Client details → Questions (answer one, skip one) → What we understand → Solutions (open the interactive preview) → Scope, scroll to the end, Confirm scope. | "Confirm only unlocks after reading the whole scope. That's the agreement the price is built on." |
| 7:00 | Proposal | Economics: change the monthly price; show the margin moving. Generate the proposal; open the solution brief PDF; copy the interactive-experience link and open it in a private window. | "The client view never shows cost or margin. Your agency's name is on the brief." |
| 9:30 | Proposal | Continue → "Requested changes": type "send the answers into their Salesforce CRM and add a weekly report". Clarify, Review (before/after), Confirm. Walk Solution → Scope → Economics → v2. | "Nothing changes until you confirm, then everything changes together. v1 stays exactly as the client saw it." |
| 12:00 | Proposal | Continue → Approved. | "Approval records the agreement that production checks." |
| 12:30 | Implementation | Setup & access, run the tests, a simulated deploy (labelled). | "Production needs the approved version and passing tests." |
| 14:00 | Operations | Home: the project with its next step; Waiting on clients. | "Every project says what it needs next." |
| 15:00 | Close | Ask for the decision. | "Approve to go to the first agencies, or what must change first?" |

## If something fails

- Homepage doesn't read: switch to a backup site (say so; it happens with sites that block readers).
- AI is slow or capped: the rule-based version runs without it; say "this is the fallback, it works without the model".
- Anything else: the sample business on the first screen ("Try a sample business") shows the same flow without saving.

## After

Record Pablo's decision, the date and any conditions in [`../screens_and_routes/README.md`](../screens_and_routes/README.md) under Decisions.
