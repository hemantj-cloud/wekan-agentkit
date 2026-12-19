# PM UI-Only Skill (`pm-ui-only`)

This folder contains a ready-to-use AI agent skill (`SKILL.md`) for a Project Manager working on the **UI / presentation layer** of WeKan AI Studios (`agentkit/`).

## What This Skill Does

When added to the PM's AI coding assistant, it ensures the agent:

- **Edits only UI & presentation files** (`frontend/src/styles/`, `frontend/public/`, and JSX markup/copy/layout in `frontend/src/v34/`, `frontend/src/screens/`, and `frontend/src/app/`).
- **Protects backend, domain, and frontend logic** (`backend/`, `packages/domain/`, `frontend/src/api/`, `frontend/src/auth/`, state/hooks, routing guards, DB migrations, and deploys).
- **Enforces a "Crucial Exception Gate"**: if a UI request truly requires a logic or backend change, the agent stops, explains why, lists the exact minimal change and risks, offers any UI-only workaround, and waits for explicit approval before touching restricted code.
- **Follows WeKan AI Studios design & product rules** (`docs/design/DESIGN-v34.md`, honesty/AI labels, client-facing privacy, accessibility).
- **Runs a scope audit and verification** (`git diff --stat`, `npm run typecheck`, `npm run build`, frontend tests, and responsive checks) before finishing.

---

## How the PM Adds This Skill

Send the `SKILL.md` file (or this whole `pm-ui-skill/` folder) to the PM and have them copy `SKILL.md` into the skill directory for their tool.

### Option A: Antigravity (Recommended)

Choose **Global** (applies on the PM's machine without modifying the shared Git repo) or **Workspace-local** (inside their local clone):

1. **Machine-local / Global (recommended so it doesn't restrict full-stack engineers in Git):**
   ```bash
   mkdir -p ~/.gemini/config/skills/pm-ui-only
   cp agentkit/docs/pm-ui-skill/SKILL.md ~/.gemini/config/skills/pm-ui-only/SKILL.md
   ```
2. **Project-local (only in the PM's local repo clone — do not commit if other engineers shouldn't have UI-only restrictions):**
   ```bash
   mkdir -p agentkit/.agents/skills/pm-ui-only
   cp agentkit/docs/pm-ui-skill/SKILL.md agentkit/.agents/skills/pm-ui-only/SKILL.md
   ```

Resulting folder structure:

```text
~/.gemini/config/skills/
└── pm-ui-only/
    └── SKILL.md
```

### Option B: Claude Code

1. **Machine-local / Global (recommended):**
   ```bash
   mkdir -p ~/.claude/skills/pm-ui-only
   cp agentkit/docs/pm-ui-skill/SKILL.md ~/.claude/skills/pm-ui-only/SKILL.md
   ```
2. **Project-local (in the PM's local clone only):**
   ```bash
   mkdir -p agentkit/.claude/skills/pm-ui-only
   cp agentkit/docs/pm-ui-skill/SKILL.md agentkit/.claude/skills/pm-ui-only/SKILL.md
   ```

---

## How to Use It

1. Start a new conversation in the `agentkit/` workspace after copying `SKILL.md`.
2. Ask for any UI change normally (the agent auto-discovers the skill from its description), or mention it explicitly in the prompt:
   > "Use the `pm-ui-only` skill. Update the spacing and button copy on the Proposal page."
3. If the agent hits a **Crucial Exception Gate** (meaning the request needs a backend or logic change), either:
   - Choose the **UI-only alternative**,
   - **Hand off** the agent's escalation summary to an engineer, or
   - Explicitly reply to **approve** the minimal logic/backend change if it is truly crucial.

## Quick Verification After Installing

Start a fresh chat and ask:
> "What are my allowed and restricted files under the `pm-ui-only` skill?"

If the agent lists `frontend/src/styles/` as allowed and `backend/` + `packages/domain/` as restricted behind the Crucial Exception Gate, the skill is active and working.
