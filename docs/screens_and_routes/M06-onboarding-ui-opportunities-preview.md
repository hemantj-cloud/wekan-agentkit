# M06: Onboarding UI II (opportunities and preview)

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** M05 · **Unlocks:** M07, M08 (Demo is reused on the share page)

## Routes

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `#/start/opportunities` | `/start/opportunities` | `PATCH` (templateId, caps, progress, problem) |
| `#/start/preview` | `/start/preview` | `PATCH` (progress, interactions) |

## Source (read-only)

- `Ui-inspiration/src/product/Onboarding.tsx:327-352`
- `Ui-inspiration/src/product/Opportunity.tsx` (whole file)
- `Ui-inspiration/src/product/Diagram.tsx`, `Demo.tsx`, `Video.tsx`
- The v18 canvas CSS

## Tasks

### Shared components (reused in M08 and Phase 2)
- [x] `features/opportunity/Diagram.tsx` (`SolutionDiagram`, `ViewToggle`), sharing one canvas look with the trace.
- [x] `features/opportunity/ExecutionCanvas.tsx`. "Make the next tool call fail" stays: a labelled sales-demo control (D9).
- [x] `features/opportunity/Demo.tsx`: fixed-height chat, cards, quote, guided tour, `shareLink()` built from `PUBLIC_APP_URL` (exposed to the frontend as `VITE_PUBLIC_APP_URL`).
- [x] `features/opportunity/Video.tsx`, with the "Recorded simulation · sample data" label.
- [x] `features/opportunity/OpportunityDetail.tsx` with the problem, how, try, understand and ask sections.

### Steps
- [x] Opportunities: the ranked list (recommended ≥3, "Possible fit" =2 with a quoted reason), the assembling animation, the detail page, alternatives via `TemplatePicker`, and the "see economics now" shortcut. **No evidence → no recommendation**: show an honest empty state plus the template picker.
- [x] Preview: the demo with the canvas, then continue to economics.
- [x] Rankings come from the draft the server returns (the server computed them with the domain), not from a local re-computation.

### Strip
- [x] No `sampleProblems` FillDemo (`Opportunity.tsx:137`), no `sampleQuestionsFor` "Fill" chips (`Opportunity.tsx:185,211`; replaced by the domain suggested prompts from M01, or dropped), no `sampleMessagesFor` import (it now comes from the domain `conversation.ts`).

### Tests
- [ ] Playwright continues the M05 flow through opportunities and preview: a real site with evidence shows matches; a bare name with no site shows the honest empty state.

## Done when
- [x] The diagram, demo, canvas and walkthrough work at both viewports with the fixed chat height.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Opportunity page, diagram, execution canvas, demo, walkthrough ported; FillDemo removed; Ask uses domain suggested questions; demo composer button is now “Suggest a message” (labelled simulation). | see README pointer |
| 2026-12-03 | e2e covers a real site; the no-evidence empty state isn't covered by e2e yet. | M16 |
