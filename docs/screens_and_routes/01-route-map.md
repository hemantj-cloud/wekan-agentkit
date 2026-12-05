# Route map: prototype → WeKan AI Kit

The prototype repeats its workspace under `#/saved/…`, `#/workspace/…` and `#/demo/…`. WeKan AI Kit has one workspace per signed-in user, so those prefixes go. The API calls for each route are listed in [02-api-contract.md](02-api-contract.md).

## Public (anonymous session, no sign-in)

| Prototype | WeKan AI Kit | Screen | API used | Milestone |
|---|---|---|---|---|
| `#/` | `/` | Onboarding: client. A signed-in user with a workspace and no open draft is redirected to `/home`. | `GET/POST /api/onboarding`, `PATCH /api/onboarding` | M05 |
| `#/start` | `/start` | Resume at the draft's current stage | `GET /api/onboarding` | M05 |
| `#/start/reading` | `/start/reading` | Reading the homepage | `POST /api/onboarding/site-read` | M05 |
| `#/start/questions` | `/start/questions` | 1–3 adaptive questions | `PATCH /api/onboarding` | M05 |
| `#/start/extra` | `/start/extra` | Anything else (note, links, files) | `PATCH /api/onboarding` | M05 |
| `#/start/opportunities` | `/start/opportunities` | Opportunities + opportunity page | `PATCH /api/onboarding` | M06 |
| `#/start/preview` | `/start/preview` | Interactive preview | `PATCH /api/onboarding` | M06 |
| `#/start/economics` | `/start/economics` | Economics calculator | `PATCH /api/onboarding` | M07 |
| `#/start/save` | `/start/save` | Save: Google sign-in, then save | `GET /api/auth/google/start`, `POST /api/onboarding/save` | M07 |
| `#/share/:templateId?n=&h=&k=&c=&a=` | `/share/:templateId?n=&h=&k=&c=&a=` | Client-facing demo, no economics | none | M08 |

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

## Dropped

`#/saved|workspace|demo` prefixes · `#/earlier` · the bare `solutions` alias (→ `/clients`) · the legacy step aliases `opportunity`, `demo`, `earnings`, `try`.
