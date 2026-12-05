# M16: Release hardening (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M00–M15

## Tasks

### Demo-data sweep
- [ ] `grep -rniE "sample|fill demo|fictional|prototype|\.example|medline|awl|maple|localStorage" frontend/src backend/src packages/domain/src` returns only honesty labels and labelled conversation content.
- [ ] No import from `../Ui-inspiration` or `../persona-ai`.
- [ ] Fill in a table of the remaining "Simulated" labels and the backend work that will remove each one.

| Label location | Removed when |
|---|---|
| | |

### Tests
- [ ] Playwright covers: onboarding, add client both ways, import, solution Economics → Maintain, billing totals, share page without economics, sign-out.
- [ ] Screenshot run on every route at 1440×900 and 390×844 with no horizontal overflow (port `Ui-inspiration/tests/screenshots.mjs`).
- [ ] CI (GitHub Actions): typecheck, build, unit, backend tests against a Neon branch or `agentkit_test`, and e2e.

### Security and quality
- [ ] Rate limits (site-read, auth, mutations), Helmet-style headers, CSRF header check everywhere, cookie flags, workspace scoping on every query (tests), and no secrets in logs.
- [ ] Accessibility: focus on route change, dialog focus trap, keyboard nav, labelled icons; reduced motion respected.
- [ ] Code-split Demo/Diagram; lazy-load videos.
- [ ] Expired session/draft cleanup via a Vercel cron.

### Walkthroughs
- [ ] Port `Ui-inspiration/scripts/record-walkthroughs.mjs`, and re-record any template whose demo changed. Keep the "Recorded simulation · sample data" label.

## Done when
- [ ] All milestones are `Done`; CI is green; the sweep is clean; production smoke test passes.

## Session log
| Date | Done | Next |
|---|---|---|
