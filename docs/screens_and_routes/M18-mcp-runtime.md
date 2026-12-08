# M18: MCP server runtime per template (Phase 3, R2)

**Status:** Not started · **Started:** – · **Completed:** –
**v34 roadmap (2026-12-08):** add a `sandbox` data driver so the demo and production share the same tool handlers and differ only in the data driver and connection state (the sandbox driver has no credentials). Input is the `solution.json` produced by M38's deterministic build.
**Depends on:** M17 · **Unlocks:** M19, M22
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| Surface | Change |
|---|---|
| new workspace `mcp-runtime/` | `@nitrostack/core` app, one controller per template, tools from `catalogue.ts` |
| `POST /api/runtime/*` | runtime → API calls with a release key (sandbox data until M20) |

## Source (read-only)
- `persona-ai/mcp-template/` (`app.module.ts`, `config/flags.ts`, `api/client.ts`, `controllers/`)

## Tasks
- [ ] Add `mcp-runtime/` as an npm workspace; `@nitrostack/core` + `@nitrostack/cli`; reads `solution.json` at start-up (schema in `@agentkit/domain`, zod).
- [ ] Tool names and descriptions come from `catalogue.ts` capabilities (`tool` field); a unit test fails if a capability has no handler or a handler no capability.
- [ ] `CodeModeTransform` with `alwaysVisible` = the template's core capabilities; only the solution's enabled capabilities are registered.
- [ ] `consequential` tools honour `config.approval` (propose → confirm), matching the suite's approval tests.
- [ ] Controllers for all 7 templates against **sandbox** data served by `/api/runtime/sandbox/*` (the same sample data the demo uses, labelled).
- [ ] Release-key guard on `/api/runtime/*` (SHA-256 hash lookup, timing-safe; ported from persona `auth/api-key.guard.ts`).
- [ ] `npm run dev -w mcp-runtime` locally with a hand-written `solution.json`; MCP inspector `tools/list` and one journey per template via `execute`.
- [ ] Scenario suite (`suite.ts`) can run against the runtime over MCP (flag), not yet used by the Test screen (that is M22).
- [ ] Add the commands to CLAUDE.md.

## Honesty labels removed by this milestone
None yet (the Test screen switches in M22, Deploy in M19).

## Done when
- [ ] Every template runs locally as an MCP server whose tools match the enabled capabilities.
- [ ] The scenario suite passes over MCP for every template with sandbox data.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
