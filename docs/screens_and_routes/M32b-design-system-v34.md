# M32b: Design system v34

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** – (can run beside M32 and M33) · **Unlocks:** M35, M36, M37, M38, M39 (every v34 screen)
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Added:** 2026-12-08, from the check of v34's UI against the plan (gap 1)

v34 replaced the visual layer. Its `DESIGN.md` (533 lines: ember orange, warm paper, ink, client blue, motion and focus tokens) and six CSS layers loaded after `wekan.css` (`refinement.css`, `onboarding28.css`, `workspace28.css`, `revision.css`, `studio.css`, `v34.css`) are the target look. `studio.css` is v34's canonical layer: one definition of each shared primitive. Port it once, so the v34 screens in M35–M39 reuse it instead of copying CSS screen by screen.

## Tasks
- [ ] Read `../wekan-ai-studios-v34/DESIGN.md` and `DESIGN-AUDIT.md`; make v34's `DESIGN.md` binding in `agentkit/CLAUDE.md` (replacing Ui-inspiration's) and copy it to `docs/design/DESIGN-v34.md`.
- [ ] Port the token layer (colours, type, spacing, radii, motion, springs, focus) from `studio.css` / `v34.css` into `frontend/src/styles/`, extending the current tokens; no one-off values.
- [ ] Port the shared primitives: buttons, fields, stamps, tables, the proposal pack, the integration hub, the warm wash, `SuccessMark`, `Hl` (highlight), `useReadToEnd` (from `Craft.tsx`).
- [ ] Rules kept: one `--cta` primary per screen, fixed-size chats, reduced motion respected, ember tints (never black) for selection, progress and focus.
- [ ] Copy rule (D23): v34 copy that names NitroStack or NitroCloud is rewritten when ported.
- [ ] Re-check the existing screens still pass at both viewports (they move to v34 screens later in M35–M39).

## Done when
- [ ] Tokens and primitives are in place and used by at least the shell and the onboarding start screen; `shots.mjs --all` (no overflow, axe clean) and `keyboard.mjs` pass.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met.

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Milestone written from the v34 UI check. | Start beside M32/M33. |
