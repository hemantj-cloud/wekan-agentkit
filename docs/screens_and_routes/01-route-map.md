# Route map: prototype → WeKan AI Kit

The prototype repeats its workspace under `#/saved/…`, `#/workspace/…` and `#/demo/…`. WeKan AI Kit has one workspace per signed-in user, so those prefixes go. The API calls for each route are listed in [02-api-contract.md](02-api-contract.md).

## Public (anonymous session, no sign-in)

| Prototype | WeKan AI Kit | Screen | API used | Milestone |
|---|---|---|---|---|
| `#/` | `/` | Onboarding: client. A signed-in user with a workspace and no open draft is redirected to `/home`. | `GET/POST /api/onboarding`, `PATCH /api/onboarding` | M05 |
| `#/start` | `/start` | Resume at the draft's current stage | `GET /api/onboarding` | M05 |
| `#/start/reading` | `/start/reading` | Reading the homepage (v34, M35: the name is inferred; “Try a sample business” starts the labelled sample) | `POST /api/onboarding/site-read`, `POST /api/onboarding/sample` | M05, M35 |
| `#/start/questions` | → the draft's stage | Removed in M35 (questions move to Discovery); old links and stored drafts map to opportunities | – | M35 |
| `#/start/extra` | `/start/extra` | Understanding: up to three findings, “Edit or add information” (Client · What we found · Add information) | `PUT /api/onboarding` | M05, M35 |
| `#/start/opportunities` | `/start/opportunities` | Single-select picker, Experience (four acts), Why this solution? | `PUT /api/onboarding` | M06, M35 |
| `#/start/preview` | → the draft's stage | Removed in M35 (the Experience replaces it) | – | M35 |
| `#/start/economics` | → the draft's stage | Removed in M35 (economics move to Proposal); stored drafts map to save | – | M35 |
| `#/start/save` | `/start/save` | Reveal, then Google sign-in and agency details. Path A → `/projects/:id/discover/client?welcome`; Path B (sample) → `/projects/new?first` | `GET /api/auth/google/start`, `POST /api/onboarding/save` | M07, M35 |
| `#/share/:templateId?n=&h=&k=&c=&a=` | `/share/:templateId?n=&h=&k=&c=&a=` | Client-facing demo, no economics | none | M08 |

LLM calls before sign-in (M49): `/start/reading` runs the `findings` task inside `site-read`; `/start/opportunities` calls `POST /api/onboarding/ai/ranking` and `/ai/configuration` (`AI_MODE=full`). The other public screens make none. Anonymous visitors get the model only with `AI_ANON_ENABLED=1`. Details: [M49](M49-onboarding-ai-quality.md) §1.

Step guard: `allowedStage()` (prototype `Onboarding.tsx:22`, moving to `packages/domain`) runs on **both** sides. The server rejects a stage that isn't allowed, and the client redirects to the furthest allowed stage.

## Auth (backend routes reached through `/api`)

| Path | Purpose | Milestone |
|---|---|---|
| `/api/auth/google/start?returnTo=/start/save` | Redirects to Google | M03 |
| `/api/auth/google/callback` | Exchanges the code, upserts the user, upgrades the session, redirects to `returnTo` | M03 |
| `/api/auth/me`, `/api/auth/logout` | Current user, sign-out | M03 |

## Workspace (signed in; Phase 2)

| Prototype (after the scope prefix) | WeKan AI Kit | Milestone |
|---|---|---|
| `` / `home` | `/home` | M09 (M07 ships a minimal landing so save has a destination) |
| `clients` | `/clients` | M10 |
| `clients/new` + `intake/:step` | `/clients/new` + `/clients/new/:step` | M10 |
| `clients/new/:templateId` | `/clients/add?template=:templateId` | M10 |
| `clients/:id` | `/clients/:clientId` | M10 |
| `templates`, `templates/:id?client=` | `/templates`, `/templates/:templateId?client=` | M11 |
| `solutions/:id` | `/solutions/:workId` → redirect to the current stage | M12 |
| `solutions/:id/earnings\|explore`, `build`, `test` | `/solutions/:workId/economics\|build\|test` | M12 |
| `solutions/:id/preview\|deploy\|verify\|maintain` | `/solutions/:workId/preview\|deploy\|verify\|maintain` | M13 |
| `billing`, `billing/:clientId` | `/billing`, `/billing/:clientId` | M14 |
| `account` | `/account` | M15 |
| unknown | `*` → Not found | M00 |

The internal stage id stays `earnings`; only the URL segment and the label say "economics".

## Projects (v34, from M33)

A project is one client and one solution, in four stages. Ids in URLs are v34's; labels are Discovery, Proposal, Implementation, Operations.

| v34 | WeKan AI Studios | Screen | API | Milestone |
|---|---|---|---|---|
| `projects` | `/projects` (`?stage=discover\|sell\|deliver\|live`, `?archived`) | Projects list, ordered by what needs attention | `GET /api/workspace` | M33 |
| `projects/new` | `/projects/new` (`?template=`, `?client=`, `?first` for Path B) | Who is this project for? Existing or new client | `POST /api/projects` | M33 |
| `projects/<id>` | `/projects/:id` → the remembered stage and step, else where the work waits (`projectNext`) | Project shell: stage nav, Next link, revision trail | `PATCH /api/projects/:id` (position only) | M33 |
| `projects/<id>/discover/client\|questions\|understanding\|solutions\|scope` | same | Discovery | M36 actions | M36 |
| `projects/<id>/sell/economics\|proposal\|approval\|revision` | same | Proposal (revision only while changes are open) | M37 actions | M37 |
| `projects/<id>/deliver/setup\|build\|test\|review\|deploy\|verify` | same; locked to `sell/approval` while `implementationLocked` | Implementation | M38 actions | M38 |
| `projects/<id>/live/overview\|analytics\|versions\|monitoring\|configuration\|access\|usage\|history` | same | Operations | M39 | M39 |
| eight-phase, Design/Deliver/Manage and sales-kit links | mapped forward by `legacyPhase` | – | – | M33 |
| `solutions/<workId>/<stage>` | `/solutions/:workId/:stage` stays the v18 solution view until M38 replaces Implementation; then it redirects to the owning project (`stageAt`) | – | – | M38 |

`?c=<workId>` picks the solution on per-solution steps when an older project holds several.

## Dropped

`#/saved|workspace|demo` prefixes · `#/earlier` · the bare `solutions` alias (→ `/clients`) · the legacy step aliases `opportunity`, `demo`, `earnings`, `try`.
