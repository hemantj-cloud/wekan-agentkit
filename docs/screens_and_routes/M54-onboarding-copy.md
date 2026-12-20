# M54 · Evidence and sign-up in onboarding

## Session log

2026-12-20 — Implemented the four-topic understanding page, evidence completion, inline edits, the shared Idea page for ten templates, the presenter and email sign-in. Public onboarding and workspace intake share the draft guard. Project Idea keeps its own navigation. No proposals were rewritten.

## Copy and evidence

- Offer, buyers, experience and purchase appear in that order. Each point references a URL and excerpt. Incomplete reads offer another read or a public link. Private notes can inform ranking without becoming website quotations.
- The model can write the four points and the problem and solution. Reviewed template copy controls the walkthrough scenario, limits, approval steps and what-if cases. The table compares action counts at the beginning and end of that fictional request. It does not measure the customer's existing business.
- The copy version, source content, client name, point edits and selected template determine whether generated content can be reused. Older cache entries can be dropped while the draft retains client data and original findings.
- The fallback identifies topics using English phrases. Check unusual phrasing, abbreviations, multiple buyer groups and sites in other languages manually. The rules cannot prove factual entailment or reading level.

## Editorial review for each new site or template

- [ ] Read the headlines alone. They should name the business, buyers, experience and purchase process in order without promoting a solution.
- [ ] Check each explanation against its excerpt. Explain any unfamiliar term in simple language. Each subtext or answer highlights one meaningful phrase.
- [ ] Check figures against their units, source and year. Mark hypothetical behaviour with “can” or “may”.
- [ ] Confirm that the problem, outcome, three exceptions, example and approval steps describe the same supported idea. Check the table against the example.
- [ ] Check the simulation notice, pinned Continue action, keyboard focus and both sign-in paths.

## Verification

The local run used Node 24 and an isolated PostgreSQL database named `agentkit_test`. Typecheck, build and 480 Vitest tests passed. Playwright used Chrome with a fixture website reader in rules mode. The onboarding checks covered 1440×900, 1280×720 and 390×844, axe WCAG A/AA checks and horizontal overflow. The keyboard pass covered focus indicators, dialog trapping and restoration. A reduced-motion mobile run with an injected email sender returned to the same unlocked idea and saved a project. Google callback and model response tests used doubles.

## Release steps

1. Check for existing accounts sharing a case-insensitive email before applying migration 0006. Resolve any collisions with verified owners. The migration creates a unique index without merging records.
2. Apply the migration before deploying the API. It permits email-only users and creates a table of session-bound verification digests. Codes expire after ten minutes with five attempts and a one-minute resend interval.
3. Set `EMAIL_ENDPOINT`, `EMAIL_FROM` and `EMAIL_TOKEN` in the API environment. The endpoint accepts HTTPS POST with Bearer authorization and JSON fields `from`, `to` (array), `subject` and `text`. Use a verified sender.
4. Verify real delivery, Google OAuth and model-generated text in a configured preview before release. No production migration or deployment was performed.
