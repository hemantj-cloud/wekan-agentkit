# M32b: Design system v34

**Status:** Done locally, waiting for the owner's review and CI (same working tree as M32, branch `m32-domain-resync`, not committed) · **Started:** 2026-12-08 · **Completed:** – (after review and a green CI run)
**Depends on:** – (can run beside M32 and M33) · **Unlocks:** M35, M36, M37, M38, M39 (every v34 screen)
**Plan:** [../v34/00-scope-change.md](../v34/00-scope-change.md) · **Added:** 2026-12-08, from the check of v34's UI against the plan (gap 1)

v34 replaced the visual layer. Its `DESIGN.md` (533 lines: ember orange, warm paper, ink, client blue, motion and focus tokens) and six CSS layers loaded after `wekan.css` (`refinement.css`, `onboarding28.css`, `workspace28.css`, `revision.css`, `studio.css`, `v34.css`) are the target look. `studio.css` is v34's canonical layer: one definition of each shared primitive. Port it once, so the v34 screens in M35–M39 reuse it instead of copying CSS screen by screen.

## How it was done (2026-12-08)

agentkit's `product.css`/`wekan.css` were v18's with ~37 lines changed (brand, focus rings, contrast). Like M32, a three-way merge (base v18, ours agentkit, theirs v34) with conflicts resolved to v34, whose `studio.css` has its own focus and contrast system; `wekan.css` came out identical to v34's, `product.css` keeps three agentkit focus fixes. The six later layers are copied unchanged (no external assets; no sample data or NitroStack copy in CSS). The current v18 screens use the same class names v34 kept, so they take the v34 look without markup changes.

## Tasks
- [x] Read `../wekan-ai-studios-v34/DESIGN.md` and `DESIGN-AUDIT.md`; make v34's `DESIGN.md` binding in `agentkit/CLAUDE.md` (replacing Ui-inspiration's) and copy it to `docs/design/DESIGN-v34.md`. *(With a header listing our deliberate differences: client colour from `theme-color`, no NitroStack credit line or customer carousel (D23), no sample scenarios. `DESIGN-AUDIT.md` is v34's own audit log, not ported.)*
- [x] Port the token layer (colours, type, spacing, radii, motion, springs, focus) from `studio.css` / `v34.css` into `frontend/src/styles/`, extending the current tokens; no one-off values. *(All eight v34 layers in v34's load order in `main.tsx`, then `base.css`.)*
- [x] Port the shared primitives: buttons, fields, stamps, tables, the proposal pack, the integration hub, the warm wash, `SuccessMark`, `Hl` (highlight), `useReadToEnd` (from `Craft.tsx`). *(CSS primitives come with `studio.css`/`v34.css`; `frontend/src/screens/Craft.tsx` is v34's file (also `useTyping`, `Typed`, `useTypedFindings`, `SceneArt`, `Glyph`), with a test in `src/app/__tests__/craft.test.tsx`. The proposal pack and hub markup arrive with their screens in M36/M37.)*
- [x] Rules kept: one `--cta` primary per screen, fixed-size chats, reduced motion respected, ember tints (never black) for selection, progress and focus. *(As v34 has them. v34's `.switch` "on" state is still ink-black in its own `product.css`; kept as v34 ships it.)*
- [x] Copy rule (D23): v34 copy that names NitroStack or NitroCloud is rewritten when ported. *(No CSS names it; the intro credit line and customer carousel are left out.)*
- [x] Re-check the existing screens still pass at both viewports (they move to v34 screens later in M35–M39).
- [x] Fonts: v34 loads no web fonts (system UI stack). Geist's `@font-face`, the preload in `index.html` and Geist in `clientBrand.ts` are removed; the font file stays in `public/fonts/` (TD-V8).

Two regressions found and fixed in `base.css`: the top bar showed the logo mark twice (agentkit's small-screen mark rule was lost in the merge), and three fields lost their keyboard focus indicator (the free-text answer, the notes box, the link field; v34's layers set `outline: none` on them).

## Done when
- [x] Tokens and primitives are in place and used by at least the shell and the onboarding start screen; `shots.mjs --all` (no overflow, axe clean) and `keyboard.mjs` pass.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met. *(Met locally; CI runs once the owner commits and pushes.)*

## Session log
| Date | Done | Next |
|---|---|---|
| 2026-12-08 | Milestone written from the v34 UI check. | Start beside M32/M33. |
| 2026-12-08 | v34 stylesheet stack ported (three-way merge + six layers), `Craft.tsx` with tests, DESIGN-v34.md binding, Geist dropped, two regressions fixed. Tests: typecheck ✓; frontend 20 ✓ (17 + 3 craft); signed-in e2e 156/156 ✓; `shots.mjs --all` 38 shots, no overflow, axe clean ✓; keyboard 17/17 ✓; onboarding start checked at both viewports, no overflow. | Owner review; then **M33**. |
