# Migration rules (apply to every milestone)

Read `agentkit/CLAUDE.md` and `Ui-inspiration/DESIGN.md` first. `Ui-inspiration/` and `persona-ai/` are read-only: copy from them, never import from, edit, or symlink to them.

## 1. Keep (port, adapting only imports, routing and data access)

- **Product rules** go into `packages/domain`: `catalogue`, `pricing`, `discovery` (minus fixtures), `intake` (minus `demoAnswer`), `conversation`, `advisor`, `billing`, `suite`, `tabular`, `walkthroughs`, and `model` (minus the demo, migration and simulator code). Screens and API handlers call these modules and never re-implement them.
- **Design tokens and visual layer:** the `v16`/`v17`/`v18` blocks of `wekan.css`, plus the `product.css` rules that screens actually use.
- **UI primitives** from `ui.tsx`, except `FillDemo`.
- **Assets:** `public/fonts/*` (with the OFL licence), `public/brand/wekan.svg`, `public/brand/integrations/*.svg`, `public/walkthroughs/*`.
- **Honesty labels:** Simulated, Sandbox, Estimate, Illustrative, "Recorded simulation · sample data", Projected / Manual / Simulated / Actual. Remove a label only when the thing it describes has become real.
- **The interactive sales demo** (chat + execution canvas) and its labelled scripted content.

## 2. Strip (never copy)

| Prototype item | Where | Why |
|---|---|---|
| `samples.ts` (all of it) | `src/product/samples.ts` | Prefilled demo values |
| `FillDemo` + every `<FillDemo …/>` | `ui.tsx:89`; Onboarding, Opportunity, Earnings, Workspace, Solution | Fills forms with samples |
| Prototype menu, the three storage modes, `session.ts`, `resetDemo`, the "empty workspace" dialog | `App.tsx:41-63,134-162`, `session.ts` | Prototype-only state switching; replaced by the backend |
| `demoWorkspace()` | `model.ts:374` | Populated sample agency |
| `migrateV7`, `legacy.ts`, the Earlier page, `legacyStages`/`oldStages` | `model.ts:453`, `legacy.ts`, `Workspace.tsx:549` | Earlier-prototype migrations |
| `fictionalSites`, `examples`, `fictionalRead`, `preparedRead`, the Medline prepared read, `isFictionalHost`, `origin: 'fictional'` | `discovery.ts:149-245`, `Workspace.tsx:214` | Fake homepage reads |
| `demoAnswer` | `intake.ts:181` | Feeds Fill demo data only |
| `applySampleSetup` / `sampleSetup` | `model.ts:248`, `Solution.tsx:155` | Demo shortcut |
| `simulateIncident`, `simulateTraffic`, the `runTests` `'timeout'` inject, and their buttons | `model.ts:185,334,364`, `Solution.tsx:279,479-480` | Developer simulators |
| Simulated Google sign-in (fictional account picker, `google-simulated`) | `Onboarding.tsx:405-460`, `App.tsx:96-99` | Replaced by real Google OAuth (M03/M07) |
| "Prototype…" copy | various | Not production wording |
| `awl.png` | `public/brand` | Demo-client logo |

Neutral input placeholders are allowed.

## 3. Replace

| Prototype | WeKan AI Kit |
|---|---|
| Hash routes parsed by hand | React Router, see [01-route-map.md](01-route-map.md) |
| `useWorkspace(mode)` / `update(mode, fn)` on localStorage | Typed API client `frontend/src/api/` + query hooks, see [02-api-contract.md](02-api-contract.md) |
| Whole-workspace `structuredClone` edits | Specific API calls (PATCH draft, POST save…). The server validates with zod schemas from `packages/domain`. |
| Vite plugin `/api/site` | Backend endpoint `POST /api/onboarding/site-read` |
| Simulated sign-in | Google OAuth on the backend + `frontend/src/auth/` context |

## 4. Target structure

```
agentkit/
  package.json              npm workspaces: frontend, backend, packages/*
  packages/domain/          product rules + zod API schemas/types (no I/O)
  backend/
    src/
      server.ts             buildServer() (Fastify), used by tests and Vercel
      index.ts              local listen
      config/env.ts         zod-validated env; refuses to start without required vars
      db/                   client.ts, schema/*.ts, migrations/ (drizzle-kit)
      auth/                 google.ts, session.ts (cookie + store), guards
      routes/               health, auth, onboarding, (Phase 2: clients, work, billing…)
      services/             onboarding.service.ts, site-reader/ (SSRF-guarded)
    tests/                  vitest + fastify.inject against the agentkit_test DB
    .env.example  .env (gitignored)  vercel.json
  frontend/
    public/                 fonts/, brand/, walkthroughs/
    src/
      app/                  router, shell, providers, NotFound, ErrorBoundary
      brand.ts
      api/                  fetch client, endpoint functions, hooks
      auth/                 AuthProvider (GET /api/auth/me)
      ui/                   primitives
      features/onboarding/  opportunity/  economics/  share/  (Phase 2: home/ clients/ templates/ solutions/ billing/ account/)
      styles/               tokens.css, base.css
    tests/                  vitest (units), playwright (e2e)
    vercel.json             rewrites /api/* → backend
```

## 5. Definition of done (every milestone)

- [ ] Every route in the milestone renders at its path, and deep links survive a hard refresh.
- [ ] All data comes from the backend; nothing is prefilled. A grep for `sample|Fill demo|fictional|prototype|\.example|localStorage` in the new code returns only honesty labels (and UI-only preferences, if any, with a comment).
- [ ] Empty, loading and error states exist for every API call. Async content reserves its final space.
- [ ] Screens and handlers take their rules only from `packages/domain`.
- [ ] Every new endpoint has zod request/response validation and a backend test against the `agentkit_test` database.
- [ ] Visually checked against the prototype and the `Ui-inspiration/review/v9` screenshots at **1440×900** and **390×844**, with no horizontal overflow; one `--cta` per screen; reduced motion respected.
- [ ] `npm run typecheck`, `npm run build` and `npm test` pass from the `agentkit/` root.
- [ ] No secret appears in code, docs or git history.
