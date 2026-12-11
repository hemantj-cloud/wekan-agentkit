# Demo on the live site: stripe.com (2026-12-11)

Signed out, on https://wekan-agentkit.vercel.app after deploying M51–M53, at 1440×900. Stripe was chosen because its homepage can be read; nothing from it is kept in the product.

| # | Screen | What it shows |
|---|---|---|
| 01 | ![](01-start.jpg) | Start: a website box only (the sample business is gone) |
| 02 | ![](02-website-entered.jpg) | stripe.com entered |
| 03 | ![](03-reading.jpg) | Reading the website, findings typing in |
| 04 | ![](04-understanding.jpg) | "Here's what we learned": the tag says "Read live from stripe.com", with no "summarised by AI", so these are rule-based findings |
| 05 | ![](05-edit-what-we-found.jpg) | Edit or add information: every finding with its source |
| 06 | ![](06-opportunities.jpg) | Opportunities: API Connector, Approved Actions pack |
| 07 | ![](07-experience-scene.jpg) | Experience the product: the opening scene |
| 09 | ![](09-chat-reply.jpg) | The chat's reply after a pause; the footer says no live AI |
| 11 | ![](11-business-impact.jpg) | The business impact |
| 12 | ![](12-before-and-after.jpg) | Before and after |
| 13 | ![](13-why-this-solution.jpg) | Why this solution? |
| 14 | ![](14-ask-about-solution.jpg) | Ask about this solution: "Scripted helper … It isn't a live AI model" |
| 15 | ![](15-preview-ready.jpg) | The preview is ready; next is Google sign-in (not done here) |

## What this showed

- **No AI for signed-out visitors.** Production has `AI_MODE=full` and a model, but `AI_ANON_ENABLED` is not set, so findings, chat and answers use the rules until someone signs in. That needs `AI_EVAL_PASSED=1` and the owner's decision (Q-V3).
- **Fixed during the demo:** the first deploy told signed-out visitors "AI reads what you type" and "AI answers from this template's specification" although no model ran. `GET /api/ai/mode` now lists no tasks for a visitor without a workspace while anonymous calls are off. Screens 09 and 14 were taken after that fix.
- **Rule-based findings mislead:** "Handles changes that need sign-off" comes from the menu item "Authorization Boost", and "Takes orders online" from "Page references WooCommerce" (screen 05). This is the case for using the AI findings (M53).
