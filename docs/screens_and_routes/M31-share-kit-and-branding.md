# M31: Client share kit and branding

**Status:** Not started · **Started:** – · **Completed:** –
**Superseded (2026-12-08, D20):** client branding comes with the v34 `clientBrand.ts` (M32), and pricing, video, demo link and the brief become proposal assets (M37). D16 still applies. Kept for reference.
**Depends on:** M27 (can run before M28) · **Unlocks:** –
**Decision:** D16 (PM, 2026-12-07, [qna Q2.5](../qna/open-business-questions.md))

The PM's rules: the demo shows the **client's** branding, never the agency's. The agency name may be in the URL only, with no agency logo or watermark. What the agency can share with a client: **pricing, demo video, demo link, documentation (Markdown)**. Identical context may give identical demos across agencies.

## Today
- `/share/:templateId?n=&h=&k=&c=&a=` (stateless, `frontend/src/screens/Demo.tsx` `shareLink`): the demo with the client's **name** only. No logo or colours, no video, no pricing, no document.

## Tasks
- [ ] **Client branding from the homepage read:** extend the site reader to capture public brand hints (`og:image`/logo link, favicon, `theme-color`), stored with the reading. The demo uses the client's logo and an accent colour that passes contrast checks against the design tokens, with a neutral fallback. Never the agency's logo. The "Simulated · sample data" labels stay visible.
- [ ] **Share kit page:** one link shows the demo, the walkthrough video, the client's pricing and a "Download documentation (.md)" link. The agency picks which parts to include.
- [ ] **Pricing on the share kit:** only what the client pays (setup + monthly, from the estimate). Never agency cost, margin, rates or hours (product invariant). **(PM)** Confirm setup + monthly is the right shape.
- [ ] **Markdown documentation:** generated from the catalogue and the solution config: what it does, enabled capabilities, integrations and access needed, prerequisites, limitations, how it runs, maintenance. No internal economics. Same content for identical context.
- [ ] **Agency name in the URL only** (optional, D16): e.g. `/share/<agency-slug>/<templateId>?…`. The old URL form keeps working.
- [ ] Decide link storage: pricing and branding make the URL long and editable by anyone. Either sign the parameters (HMAC) or store the kit server-side. This also answers Q3.6 (expiry/revocation) later. Default: HMAC-signed stateless links.
- [ ] OG tags stay template-name only (no client pricing in previews).
- [ ] e2e + screenshots at 1440×900 and 390×844; axe clean.

## Done when
- [ ] A client opens one link and sees their own branding, the demo, the video, their price and can download the Markdown doc. No agency branding anywhere in the page.
- [ ] Definition of done (00-migration-rules §5); CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
