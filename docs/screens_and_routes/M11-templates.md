# M11: Templates (Phase 2)

**Status:** Done · **Started:** 2026-12-05 · **Completed:** 2026-12-05
**Depends on:** M10 · **Unlocks:** M12

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `templates` | `/templates` | none (the catalogue comes from `@agentkit/domain`) |
| `templates/:id?client=` | `/templates/:templateId?client=` | `GET /api/clients` (for the client picker) |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:344-393`

## Tasks
- [x] `/templates`: a grid of the 7 templates.
- [x] `/templates/:templateId`: details, integrations (logos never imply a live connection), walkthrough, demo with the canvas, prerequisites/limitations, and the "Use for a client" CTA → `/clients/add?template=` or straight into work for the `?client=` client.
- [x] With no client selected: the labelled neutral placeholder client ("Example business · simulated") defined in domain `conversation.ts`. It replaces the prototype's screen-level `sampleClient`.
- [x] Unknown id → not found.

## Done when
- [x] All 7 render, their videos play, and the demo works with and without a client.
- [x] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-05 | `/templates` (7 cards with walkthrough videos) and `/templates/:templateId` (demo with execution canvas, walkthrough video, who buys it, problem, starting economics, capabilities, integrations with "Nothing is connected yet", prerequisites/limitations, build/run, usage assumptions; `?with=` extension; unknown id → not found). Without a client the demo uses the domain `exampleDemoClient` ("Example business"), labelled "Example business · simulated" in the picker plus a line under the use bar. The picker writes `?client=` to the URL. e2e both viewports: 7 cards, every poster loads, a video plays (desktop), the demo answers with and without a client, one primary action, not found, no overflow. No backend change. | M12 |
| 2026-12-05 | **Deviations.** (1) Phase 1 bug fixed: walkthrough `src`/`poster` were relative paths, so on any nested route (e.g. `/start/opportunities`) they resolved to `/start/walkthroughs/…` and got the SPA's HTML: videos and posters never loaded in production. Now absolute. (2) The grid's per-card "Start building" is a secondary button (the prototype had seven `--cta` buttons on one screen). (3) With a client selected, the CTA starts the solution directly (`POST /api/work`) instead of the prototype's "See the fit" link, as this milestone's task asks. | |
