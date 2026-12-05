# M11: Templates (Phase 2)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M10 · **Unlocks:** M12

## Routes and API

| Prototype | WeKan AI Kit | API |
|---|---|---|
| `templates` | `/templates` | none (the catalogue comes from `@agentkit/domain`) |
| `templates/:id?client=` | `/templates/:templateId?client=` | `GET /api/clients` (for the client picker) |

## Source (read-only)
- `Ui-inspiration/src/product/Workspace.tsx:344-393`

## Tasks
- [ ] `/templates`: a grid of the 7 templates.
- [ ] `/templates/:templateId`: details, integrations (logos never imply a live connection), walkthrough, demo with the canvas, prerequisites/limitations, and the "Use for a client" CTA → `/clients/add?template=` or straight into work for the `?client=` client.
- [ ] With no client selected: the labelled neutral placeholder client ("Example business · simulated") defined in domain `conversation.ts`. It replaces the prototype's screen-level `sampleClient`.
- [ ] Unknown id → not found.

## Done when
- [ ] All 7 render, their videos play, and the demo works with and without a client.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
