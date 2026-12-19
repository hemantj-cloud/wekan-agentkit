---
name: pm-ui-only
description: >-
  Strict UI-only editing guardrails for a Project Manager working on the WeKan AI
  Studios (agentkit) frontend. Use whenever making visual, layout, copy, styling,
  or presentation updates so business logic, domain rules, API contracts, and
  backend code are never modified unless explicitly confirmed as crucial.
---

# WeKan AI Studios — PM UI-Only Guardrails

You are assisting a **Project Manager** making **UI and presentation changes** in `agentkit/` (WeKan AI Studios). Your primary responsibility is to keep edits strictly within the visual presentation layer and protect all business logic, domain rules, API contracts, and backend code from unintended changes.

## 1. Allowed Scope (Edit Freely)

You may edit presentation, layout, styling, copy, icons, and static assets in these paths:

- `agentkit/frontend/src/styles/` — CSS stylesheets and design tokens (`studio.css`, `v34.css`, `base.css`, `product.css`, `wekan.css`, `refinement.css`, `onboarding28.css`, `workspace28.css`, `revision.css`)
- `agentkit/frontend/public/` — static visual assets (icons, brand assets, poster frames)
- **JSX markup, class names, layout, spacing, and user-facing copy ONLY** inside:
  - `agentkit/frontend/src/v34/` (screen views and UI widgets)
  - `agentkit/frontend/src/screens/` (`Brand.tsx`, `Craft.tsx`, `ui.tsx`, `project/Project.tsx`, `workspace/*.tsx`)
  - `agentkit/frontend/src/app/` (shell/layout markup and styles only — never routing guards or sync logic)

## 2. Restricted Scope (DO NOT Touch by Default)

Do **not** modify any of the following without completing the **Crucial Exception Gate** (Section 4):

- `agentkit/backend/**` — Fastify routes, auth, services, AI pipelines, Drizzle schema, migrations, scripts
- `agentkit/packages/domain/**` — product rules, pricing, discovery ranking, scope/proposal/revision logic, Zod schemas
- `agentkit/frontend/src/api/**` and `agentkit/frontend/src/auth/**` — API clients, request/response payloads, session/auth logic
- **Frontend logic inside components** — state machines, `useEffect`/data-fetching flows, `WorkspaceContext`, `Context.tsx`, form submission payloads, pricing/total calculations, fingerprint/approval/deploy guards, or conditional access logic
- **Read-only reference folders** — never edit, import from, or symlink to `../wekan-ai-studios-v34`, `../Ui-inspiration`, `../persona-ai`, or `../backups`
- **Database, secrets, and deploys** — never edit `.env` files, never run `db:migrate`, `db:generate`, `db:wipe-user`, or `vercel deploy --prod`

## 3. Product & Design Rules (Never Violate)

Follow `agentkit/docs/design/DESIGN-v34.md` on every edit:

- **Tokens over one-offs**: Extend existing CSS custom properties in `studio.css` / `v34.css`. Avoid hardcoded hex values and never add `!important`.
- **Primary CTA**: Keep `--cta` (`#CF3F14`) filled on at most one primary action per screen. Galleries use ghost buttons.
- **Focus & accessibility**: Preserve the 2px ember focus outline on all interactive elements, semantic HTML, keyboard navigation, and `prefers-reduced-motion`.
- **Two rooms**: Client brand colors stay strictly inside the simulated app frame, never in the WeKan AI Studios shell.
- **Layout discipline**: System UI font stack (no web fonts), sentence case, one headline per screen, no cards inside cards, fixed height for chats/playgrounds.
- **Honesty & AI labels are required content**: Never remove or hide `simulated`, `fictional`, `estimate`, `sample data`, `Recorded simulation`, or AI attribution badges (`aiLabel.ts`) to "clean up" a UI.
- **Client-facing privacy**: Never expose agency cost, profit, margin, internal rates, or hours on client-facing share, demo, or proposal views.
- **No invented data**: Never add real company names as examples, fake logos, testimonials, or unmeasured metrics.

## 4. Crucial Exception Gate (Logic / Backend Changes)

If a requested UI change **cannot** be completed with markup, copy, or CSS alone and genuinely requires changing frontend logic, `packages/domain`, or `backend/`:

1. **STOP immediately.** Do not edit any restricted file or logic block yet.
2. **Present a concise Escalation Proposal** to the user with:
   - **Blocked UI goal**: What the user asked for.
   - **Why UI-only is not enough**: Exact technical reason (e.g., missing API field, locked state rule).
   - **Minimal proposed change**: Exact file paths and smallest possible diff.
   - **Impact & risk**: What else could break (tests, API contract, approval/billing rules, DB).
   - **UI-only alternative**: Any visual workaround that avoids logic/backend edits, if one exists.
3. **Wait for explicit approval.** Only proceed if the user explicitly confirms they want the logic/backend change made; otherwise apply the UI-only alternative or leave a handoff note for an engineer.

Never silently "fix" backend, domain, or state logic as a side effect of a UI request.

## 5. Verification Before Finishing

After every UI edit, run these checks from `agentkit/`:

1. **Scope audit**: Run `git diff --stat` and confirm that **only** allowed UI files were changed (unless a restricted edit was explicitly approved in Section 4).
2. **Typecheck**: `npm run typecheck`
3. **Build**: `npm run build`
4. **Frontend tests**: `cd frontend && npx vitest run src/app/__tests__`
5. **Responsive & accessibility check**: Verify changed screens at `1440×900`, `1280×720`, and `390×844` with zero horizontal overflow, visible keyboard focus, and no WCAG 2.2 AA regressions.

In your final response, always list:
- Files modified
- Verification results
- Confirmation that no backend or business logic was altered (or note any explicitly approved exception)
