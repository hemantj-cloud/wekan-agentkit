# M00: Monorepo foundation

**Status:** Done · **Started:** 2026-12-03 · **Completed:** 2026-12-03
**Depends on:** nothing · **Unlocks:** everything

## Goal

Set up an npm-workspace monorepo in `agentkit/` with a frontend shell (design system, primitives, router, layout) and a backend skeleton (Fastify, env validation, health route), wired together through `/api`. No product screens and no database yet.

## Source (read-only)

- `Ui-inspiration/{package.json,vite.config.mjs,tsconfig.json,index.html,src/main.tsx}`
- `Ui-inspiration/src/product/wekan.css` (the v16–v18 token blocks), `product.css`, `ui.tsx`
- `Ui-inspiration/src/product/App.tsx:113-127` (topbar, banners), `Workspace.tsx:53-63` (sidebar)
- `Ui-inspiration/public/`
- `persona-ai/backend/src/server.ts`, `index.ts` (the `buildServer()` pattern, error normalisation)

## Tasks

### Repo
- [x] Root `package.json` with workspaces `frontend`, `backend`, `packages/*`, and the scripts `dev` (both apps), `build`, `typecheck`, `test`, `lint`.
- [x] Root `.gitignore`: `node_modules`, `dist`, `.env`, `.env.*` (except `.env.example`), `.vercel`, `test-results`.
- [x] Shared `tsconfig.base.json` (strict).
- [x] `agentkit/CLAUDE.md`: add the **Commands** section and the ports (frontend 5173, backend 3100).

### Frontend (`frontend/`)
- [x] Vite + React 18.3 + TS + `react-router-dom` + `lucide-react`.
- [x] Vite `server.proxy`: `/api` → `http://localhost:3100`.
- [x] `src/brand.ts`: `export const PRODUCT_NAME = 'WeKan AI Kit'`.
- [x] `src/styles/tokens.css` (v16–v18) + `base.css` (reset, typography, buttons, `.page`, `.lede`, `.eyebrow`, `.banner`, `.skip`). Only rules that are used.
- [x] Fonts (`geist-latin.woff2` + `geist-OFL.txt`), `brand/wekan.svg`, `brand/integrations/*.svg`, `walkthroughs/*`. **Not** `awl.png`.
- [x] `src/ui/`: `Field`, `Toggle`, `Segmented`, `Disclosure`, `Status`, `Money`, `Dialog`, `useFlash`/`Flash`, `NumberInput`, `Dock`, `TopbarSlot`, `BrandMark`, `reduceMotion`. **No `FillDemo`.**
- [ ] `src/app/`: a router with every route from [01-route-map.md](01-route-map.md) as a placeholder; `PublicLayout` (topbar with wordmark only, **no Prototype menu**); `WorkspaceLayout` (sidebar with agency name → `/account`, nav Home · Clients · Templates · Billing); skip link; offline banner; a `StatusBanner` context (auto-hides after 7 s); NotFound; a route-level ErrorBoundary; scroll-to-top on navigation.
- [x] `src/api/client.ts`: the fetch wrapper described in [02-api-contract.md](02-api-contract.md).

### Backend (`backend/`)
- [x] Fastify 4 + TS (tsx watch for dev, tsc for build), `@fastify/cookie`, `@fastify/cors` (dev only), zod.
- [x] `src/config/env.ts`: zod-validated env. Phase 1 requires `DATABASE_URL`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_APP_URL`. **No defaults for secrets.** Mark them optional until the milestone that needs them.
- [x] `src/server.ts` `buildServer()`: error handler with the shape `{ error: { code, message } }`, CSRF header check on mutating routes, request logging without cookies or secrets.
- [x] `GET /api/health` → `{ ok: true, version }`.
- [x] `.env.example` with names only.
- [x] Vitest + `fastify.inject` test for `/api/health`.

## Removed in this milestone
- The Prototype menu, the mode dialogs, scope labels, `FillDemo`, `awl.png`.

## Done when
- [x] `npm run dev` at the root starts both apps, and `http://localhost:5173` shows the shell. The frontend calls `/api/health` through the proxy, and the result shows in dev tools.
- [x] `npm run typecheck`, `npm run build` and `npm test` pass.
- [x] Shell checked at 1440×900 and 390×844.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-03 | Monorepo (npm workspaces: packages/domain, backend, frontend). Frontend Vite+React 18+React Router; backend Fastify 4 + zod env. **Deviations:** frontend dev port is **5180** (5173 is the prototype's own dev server); prototype CSS copied whole (product.css + wekan.css) plus base.css for Geist + new states; components kept in `src/screens/` (flat) instead of `features/*`. | see README pointer |
| 2026-12-03 | The workspace sidebar layout comes with M09; Phase 1 only uses the public top bar. | M09 |
