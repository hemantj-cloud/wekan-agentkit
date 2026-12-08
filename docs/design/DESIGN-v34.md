---
name: WeKan AI Studios
description: A warm studio where agency founders find, try, price and ship AI solutions for their clients.
colors:
  ember-orange: "#cf3f14"
  ember-orange-hover: "#b9370f"
  ember-orange-press: "#a3300c"
  warm-paper: "#fffaf6"
  paper-white: "#ffffff"
  paper-sunk: "#f7f1ec"
  hairline: "#eee4dc"
  hairline-strong: "#e0d3c8"
  ink: "#1c1511"
  ink-muted: "#5d524b"
  ink-faint: "#6f635b"
  faint-mark: "#c4b6ab"
  coral: "#f37555"
  ember-gradient: "linear-gradient(135deg, #ff9a62 0%, #f37555 38%, #ee2f58 100%)"
  mark: "#cf3f14"
  mark-soft: "#fff1ea"
  mark-ink: "#a2361a"
  selected-tint: "#fff5ee"
  selected-line: "#e0a183"
  focus-ring: "rgba(207, 63, 20, .28)"
  night-canvas: "#120e0c"
  client-blue: "#2b59c3"
  client-blue-ink: "#1f469f"
  client-blue-soft: "#edf2fd"
  client-blue-line: "#d6e0f6"
  ok: "#157a3f"
  ok-bg: "#e9f7ef"
  warn: "#8a5300"
  warn-bg: "#fff6e5"
  bad: "#b42318"
  bad-bg: "#fdecea"
  info: "#2847a8"
  info-bg: "#eef3ff"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(40px, 4.3vw, 60px)"
    fontWeight: 760
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  scene:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "clamp(30px, 2.9vw, 40px)"
    fontWeight: 760
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "clamp(26px, 2.2vw, 32px)"
    fontWeight: 760
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  figure:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "36px"
    fontWeight: 760
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  sub:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "17px"
    fontWeight: 680
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  lead:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  ui:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.2
  label:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  caption:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "12.5px"
    fontWeight: 500
    lineHeight: 1.4
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "8px"
  control: "12px"
  lg: "16px"
  container: "18px"
  xl: "20px"
  pill: "999px"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  s-8: "64px"
  gap-related: "14px"
  pad-container: "28px"
  pad-page: "48px"
  gap-section: "56px"
components:
  button-primary:
    backgroundColor: "linear-gradient(180deg, #e5592a 0%, {colors.ember-orange} 52%, #c13910 100%)"
    textColor: "{colors.paper-white}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-primary-lg:
    typography: "16px / 620"
    padding: "0 28px"
    height: "54px"
  button-primary-form:
    height: "56px"
    width: "100%"
  button-primary-hover:
    backgroundColor: "{colors.ember-orange-hover}"
  button-primary-active:
    backgroundColor: "{colors.ember-orange-press}"
  button-ghost:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-ghost-sm:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "56px in onboarding forms, 40–44px in workspace forms"
  card:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.container}"
    padding: "{spacing.pad-container}"
  option-selected:
    backgroundColor: "{colors.selected-tint}"
    borderColor: "{colors.selected-line}"
    textColor: "#8a3517"
  control-pressed:
    backgroundColor: "{colors.mark-soft}"
  stamp:
    backgroundColor: "{colors.paper-white}"
    border: "1px dashed {colors.hairline-strong}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "3px 10px"
  table:
    backgroundColor: "{colors.paper-white}"
    typography: "{typography.ui}"
    rounded: "{rounded.lg}"
    padding: "11px 16px"
  app-button:
    backgroundColor: "{colors.client-blue}"
    textColor: "{colors.paper-white}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
---

# Design System: WeKan AI Studios

> **Copied from `../wekan-ai-studios-v34/DESIGN.md` (commit `4a03724`) on 2026-12-08 (M32b). Binding for every frontend change.**
> In agentkit the stylesheets live in `frontend/src/styles/` and load from `frontend/src/main.tsx` in v34's order
> (`product.css`, `wekan.css`, `refinement.css`, `onboarding28.css`, `workspace28.css`, `revision.css`, `studio.css`, `v34.css`),
> then agentkit's `base.css` (app states and a few accessibility fixes). Shared React primitives are in `frontend/src/screens/Craft.tsx`.
>
> **Deliberate differences from the v34 text below** (v34 plan §3b):
> - **Client identity:** no hardcoded client (v34's Star Health). `clientBrand.ts` takes the colour a client's homepage declares
>   (`theme-color`), only if white text reads on it (4.5:1); otherwise client blue. Never a logo.
> - **No NitroStack in the UI (D23):** no "Trusted by · NitroStack customers" credit line and no customer-logo carousel on the intro.
> - **No sample data (migration rules §2):** no Fill demo data, no prepared Star Health/Medline scenarios; examples in this file are v34's.
> - **Verification commands:** agentkit's are `npm run typecheck`, `npm test`, `tests/e2e.mjs`, `tests/shots.mjs --all` and `tests/keyboard.mjs`
>   (see `agentkit/CLAUDE.md`), not v34's `npm run test:browser`.


Every frontend change follows these rules. The tokens above are normative.

In code, the base palette (paper, ink, hairlines, status) lives in the second `:root` block of `src/product/product.css`, and radii, control sizes and shadows live in the design-system blocks of `src/product/wekan.css`. The stylesheets load in this order:

1. `product.css`
2. `wekan.css`
3. `refinement.css`
4. `onboarding28.css`
5. `workspace28.css`
6. `revision.css`
7. `studio.css`

`studio.css` is the canonical layer (v33). It holds the ink, mark, focus, wash, spring, type-ramp and motion tokens, and the single definition of each shared primitive: buttons, links, fields, focus, stamps, tables, the proposal pack and the integration hub. Earlier layers keep only contextual sizing. Extend the tokens rather than adding one-off values.

Clean does not mean colourless, and minimal does not mean flat. Keep colour, warmth, depth and meaningful visuals; remove only what adds nothing. Explicit visual preferences from the product owner override generic design-tool recommendations.

## Overview

**Creative North Star: "The Warm Studio"**

A sunlit workroom with warm light falling across the paper, where the client's product is the thing on the table. The shell is warm paper, dark ink and soft peach light; the red-orange ember is the brand's voice, loudest on the primary action and present wherever something is chosen, in progress or done. The client's product sits inside the studio in its own frame and its own colours (client blue, or the client's public identity). The founder always knows which surface is the guide and which is the product being shown.

The references are the warmth of Lovable, the interaction craft of Duolingo, the visual explanation of Brilliant and the motion quality of Framer, combined into one WeKan experience. Controls are tactile: the primary has depth, a highlight and a single sheen on hover, presses to .97 and springs back. Cards read like paper on a desk. Headlines are large and tightly tracked; explanations are drawn (flows, cause and effect, before and after) rather than written as paragraphs.

Honesty is part of the look. Labels such as simulated, sample, estimate, draft and recorded simulation are designed content. They are set in the same calm type as everything else, often as a stamp, and never hidden to tidy a screen.

**Key Characteristics:**
- Warm off-white paper under a soft peach wash, dark warm ink, warm hairline borders.
- Ember Orange as the brand colour: filled for the primary action, tinted for selection, progress and focus.
- Meaningful accents: green for done and value, the coral-to-rose gradient for the assistant itself, pastel group notes in diagrams.
- The client's product in its own frame and colours, never mixed with the shell.
- Large, tightly tracked headlines over calm 15px body copy, and visual explanations instead of paragraphs.
- Tactile controls, spring-based state changes and a few signature animated moments.

## Colors

A warm paper palette lit by a soft peach wash, with Ember Orange as the brand's voice, green for done and value, and one cool accent reserved for the client's product.

### Primary
- **Ember Orange** (`ember-orange`): the primary action, filled. White text sits on it at 4.8:1.
  - The fill is a shallow vertical gradient with an inner highlight and a warm contact shadow; it deepens on hover and darkens with an inset shadow when pressed.
- **The ember gradient** (`ember-gradient`, `--grad`, coral `#f37555` to rose `#ee2f58`): the assistant itself (the core of the intro illustration, the solution icon on Why, the centre of the integration hub, the user avatar). Never a button fill or a page background.

### Marks
- **Warm mark** (`mark` = ember, with `mark-soft`, `mark-ink`, `selected-tint` and `selected-line`): selected options, progress segments, the current step, focus outlines and quiet emphasis.
  - A selected card or option takes `selected-tint` with a `selected-line` border, `#8a3517` text and a small warm shadow. Never a black fill and never a black outline.
  - A small pressed control (a segmented choice, a toolbar toggle, a section tab) sits on `mark-soft` with `mark-ink` text.
  - Completed steps are green; the current step is coral.
- **Focus**: a 2px ember outline with a 2–3px offset on every interactive element. Fields add a soft ring in `focus-ring`.

### Background
- **The wash** (`--wash`): layered radial gradients in peach, coral and blush over warm paper, recreating the original blurred-light background without any orb elements. The intro, the experience and the comparison sit on the full wash; the other onboarding steps on a quieter fixed version; Why on a light corner glow. The workspace stays on flat warm paper so the work reads first.

### Secondary
- **Client Blue** (`client-blue`, with `client-blue-ink`, `client-blue-soft` and `client-blue-line`): belongs to the client's product inside an `.app-frame`, for its buttons, selected chips and brand chip.
  - A client with a public identity (Star Health, in `clientBrand.ts`) replaces it inside the frame through `--cb-*` variables.
  - The WeKan shell never uses it.

### Neutral
- **Warm Paper** (`warm-paper`): the page background throughout the shell.
- **Paper White** (`paper-white`): cards, inputs, ghost buttons, selected options, stamps and the footer bar's base.
- **Sunk Paper** (`paper-sunk`): recessed areas, the active navigation item and code.
- **Hairline** (`hairline`, `hairline-strong`): borders and dividers. The strong one is for inputs, ghost buttons and stamps.
- **Ink** (`ink`, `ink-muted`, `ink-faint`): text, secondary text and tertiary text. Secondary text is clearly readable (`ink-muted` is about 7:1 on paper and `ink-faint` about 5.7:1); never lighter. `faint-mark` is only for non-text marks.
- **Night Canvas** (`night-canvas`): the dark Technical view (inspector) only.
- **Status** (`ok`, `warn`, `bad` and `info`, each with a pale `-bg`): status text and its tinted background.
  - Green means profit, success or verified. It is never used for a price.
  - `info` marks projected figures in billing.
  - Status always pairs colour with words, never colour alone.

### Named Rules
**The One Fill Rule.** Only the primary action is a filled ember button, so it stays the most saturated control on any screen. Galleries with an action on every card (Templates) use ghost buttons. Inside a project the Dock owns the fill, and an in-page action becomes an ember outline.

**The Warm Mark Rule.** Selection, progress and focus are warm (ember tints, coral, the ember outline), never black. They are always lighter than the primary fill, so they guide without competing. Primary, secondary, semantic and neutral colours stay distinct: orange is not sprinkled on decoration.

**The Two Rooms Rule.** The client's product (client blue or the client's own identity) lives only inside its frame, and the WeKan shell keeps the warm palette. Artifacts shown in the shell, such as the outcome ticket, take the shell's palette. The product and the guide never read as one surface.

## Typography

**Font:** the system UI stack (SF Pro on macOS, Segoe UI on Windows, Roboto on Android). No web fonts are loaded or bundled.
**Mono:** `ui-monospace`, SFMono-Regular or Menlo, for tool names, code and traces.

**Character:** one neutral sans carries everything. Personality comes from weight and tracking (heavy, tightly tracked headlines over relaxed body copy), not from a second family.

### Hierarchy
The ramp is the `--fs-*` tokens in `studio.css`.
- **Display** (760, 40–60px, tracking −0.045em): the intro headline only.
- **Scene** (760, 30–40px): onboarding and experience scene headlines (Understanding, Opportunities, Reveal, Outcome, Why).
- **Headline** (760, 26–32px): one per workspace page, the `Headline` at the top of each step.
- **Figure** (760, 36px): money and key numbers.
- **Sub** (22px): card titles inside a page (client detail, the opportunity name).
- **Title** (680, 17px): section headings within a page.
- **Lead** (18px): the one sentence under a hero headline, and the estimated-value line in Operations.
- **Body** (15px): everything else. Keep reading blocks to about 65–75 characters a line.
- **UI** (600, 14px): buttons, table cells and navigation.
- **Label** (600, 13px): field labels, table headers, small buttons and chips.
- **Caption** (12.5px): the type floor. Honesty labels, stamps and fine print. Nothing smaller, except the 11px step numerals inside pipeline dots.

### Named Rules
**The Sentence Case Rule.** Every heading, button and label is sentence case. No uppercase labels and no title case.

**The One Headline Rule.** One headline per screen. No heading repeats the navigation.
- Onboarding scene headlines and welcome sentences are statements and end with a full stop (“Here’s what we learned about Star Health.”, “Let’s make this client-ready.”).
- Workspace page titles are labels, questions or imperatives, and take no full stop (“What’s configured”, “Agree what … will do”).

## Layout

- **Page padding** is `pad-page` (48px) on desktop and 20px on phones. Projects use 20px at the top and 32px at the sides.
- **Section rhythm**:
  - `gap-section` (56px, within 48–64) between sections;
  - `gap-related` (14px, within 12–16) between related items;
  - `pad-container` (28px, within 24–32) inside containers.
  - The spacing scale is 4, 8, 12, 16, 24, 32, 48, 64.
- **Controls**:
  - Buttons are 40px by default and 54px for `lg` and `xl` (the Dock, onboarding steps).
  - Onboarding's form CTA and input are 56px.
  - Small row buttons are 32px.
- **Workspace shell**: a 236px sidebar, or a 68px icon rail with tooltips.
  - Projects open with the rail. The choice is remembered separately for projects and for the rest of the workspace.
  - Inside a project, a 208px stage navigation sits beside a fluid work area. Operations groups its steps with small gaps after Analytics, Monitoring and Usage.
  - Below 1100px the stage navigation becomes a drawer, and below 881px the sidebar collapses into a top strip.
- **Onboarding**: centred single-column steps that fit one viewport at 1280×720 and above. The intro fills the viewport exactly, with the credit line and logo strip at its foot.
- **Chats and playgrounds** have a fixed height. The log scrolls, the composer is anchored, and nothing resizes the frame. Below 900px wide, the chat's side panel (the enquiry) becomes a drawer, through container queries on `.cs`.
- **Phones (600px or less)**:
  - Large primaries and full-width buttons wrap their labels.
  - The Home focus card stacks its action under the title.
  - Horizontal pickers fade at their edges.
  - Tables scroll inside their own frame, with scroll shadows.
- **Breakpoints**:
  - widths: 1100px (stage drawer), 960px, 880/881px (shell), 640px, 600px and 520px (the researcher illustration hides);
  - height queries at 780px and 760px for onboarding;
  - container queries at 900px and 480px for the chat.
  - Prefer these for new rules.

## Elevation & Depth

A paper-on-desk hybrid lit from above. Depth comes from warm hairline borders, tonal steps (paper, white, sunk), soft low shadows on cards and the warm wash behind them. Glow is reserved for moments of success: one ring when an outcome lands, a pulse when a confirmation appears. Nothing glows perpetually.

### Shadow Vocabulary
- **Soft card** (`--shadow-soft`): cards and raised panels.
- **Primary button**: an inner top highlight, a darker bottom edge and a warm contact shadow (`0 8px 18px -10px` in ember), lifting on hover. Inside projects the action sits in an opaque footer bar.
- **Highlighted card**: the solution on Why and the selected opportunity take a warm ember shadow; the value card a green tint.
- **Dialog** (`--shadow-lg`): modal dialogs over a dimmed, blurred page.

### Named Rules
**The No Nesting Rule.** Avoid cards inside cards. Hierarchy, spacing and alignment do the work containers used to do.

## Shapes

Gently rounded and consistent:
- Controls (inputs and buttons) use 12px corners, and small buttons 8px.
- Containers and cards use 16–18px.
- Navigation items, stamps and tooltips use 8px.
- Full pills are only for chips and tags.

Borders are 1px warm hairlines, dashed only for stamps, "to confirm" connections and "today's problem" on Why. Icons are Lucide line icons at 14–18px, with the stroke matching the weight of the text around them; finding icons sit on 42px white tiles in ember. The user avatar uses the brand gradient.

## Components

### Buttons
Tactile and confident; they never change size. One definition, in `studio.css`. Size and shape have zero specificity (`:where()`), so a context can set its own size in any layer, while colours and states keep class specificity.
- **Primary:** the dimensional ember fill (gradient, inner highlight, warm contact shadow) with white text. One per screen.
  - Full-width below the inputs in forms, including onboarding and Settings.
  - Bottom-right in the Dock or the project footer bar for steps.
- **Hover / Press / Focus:** hover lightens the gradient, lifts the shadow and sweeps one sheen across the face (760ms, once per hover, never looping); trailing arrows nudge 3px. Pressing darkens with an inset shadow and scales to .97 in 90ms, then springs back. Focus shows the 2px ember outline.
- **Working:** the label stays and an icon of the same size becomes a spinner, with `aria-busy`.
- **Disabled:** a pale warm fill (`#f1e4dc`, `#806b60` text), never transparency, and no sheen.
- **Ghost (secondary):** white with a strong hairline border; hover warms the surface and the text to `mark-ink`, press scales to .97. A 32px small version serves row actions (Watch, Download, Copy link, Copy Markdown).
- **Link:** ink text with a hairline underline that darkens on hover.
- **Labels** name the outcome (“Record the decision”, “Approve for deployment”). Back and Skip are never primary. Leading icons sit next to their label and are never pushed apart by justification.

### Choices
- **Option cards** (opportunities, solution picker, questions, revision options, client opportunities, the scope switcher): the warm selected tint and line when selected, a hairline border when not. Selecting pops the choice on a spring (.93 to 1).
- **Pressed small controls** (segmented choices, toolbar toggles, section tabs): `mark-soft` fill with `mark-ink` text.
- **Selects** are styled like fields, with a drawn chevron.
- **Inside the client's app**, selected chips fill with Client Blue or the client's own colour. Suggestion chips in chats follow the conversation, never repeat, and disappear while a form or confirmation is open.

### Stamps
`.st-stamp` is a small dashed paper label for provenance and decisions, always from the agency's own record:
- the prepared-summary source on Understanding (one stamp, not one per finding);
- “Prepared preview · not run” on the reveal;
- the proposal pack's state.

Tones: neutral by default, and `ok`, `warn` or `bad` for recorded decisions. A stamp may appear once with a 250ms scale-down and no overshoot.

### Tables
One table component, `bill-table`. It is used for billing, Operations analytics and versions, MCP tools in Configuration, and the usage scenarios in Economics.
- A white card with hairline rows and 13px headers.
- Numbers are right-aligned (`.r`) in tabular figures, and the first cell is a row header (`th scope="row"`).
- On phones a table scrolls inside its own frame.
- Dates use one format (`fmtWhen`: day, short month, year and time).

### Cards / Containers
- **Corners:** 16–18px.
- **Background:** Paper White on Warm Paper. The billing summary is the one dark card: warm night with coral light, white figures and soft red negatives.
- **Shadow:** Soft card (see Elevation & Depth).
- **Border:** 1px hairline.
- **Padding:** 28px (24–32).

### Inputs / Fields
- **Style:** white, a strong hairline border and 12px corners. Placeholders use `ink-faint`.
- **Focus:** the ember outline and a soft `focus-ring`.
- **Error:** the message sits on the field, in `bad` text, and the field takes a red border.

### Navigation
- **Sidebar:** muted 40px items with 8px corners, and the active item on Sunk Paper. As an icon rail, labels become dark tooltips and the active item gets a 3px bar.
- **Project stages:** Discovery, Proposal, Implementation and Operations. Only the active stage expands its steps, and completed steps take a check.
- **Project spine** (`PhaseDots`, `.p7`): one progress object of seven segments, wherever progress appears (Home, Projects rows, project header). Done segments are green, the current one is coral, and a live project is green throughout. It always has a text equivalent.
- **Flow progress** renders in the top bar through `<TopbarSlot>`. On small screens it reduces to icons and the current step's name.
- **Status banners** dismiss on navigation and count only visible time (7s, paused while the tab is hidden).

### Step actions (`<Dock>`)
- **Outside projects**, progression floats bottom-right, with the secondary action to its left.
  - It steps aside over content marked `data-avoid-dock` (videos, chats, diagrams).
  - Given `inline`, it also steps aside while the same action is visible on the page, so only one primary action shows at a time.
- **Inside projects** it is an opaque footer bar along the bottom of the work area: the "what's missing" note on the left and the action on the right. The page reserves space beneath its last content, so the bar never covers fields or controls.
- **Blocked states** say why and link to the step that unblocks them. Deploy's Production gate links to Approval and to Review.

### The client's app frame (signature)
The simulated product that the founder and the client try. A browser-like frame (`.app-frame`) holds the client's app in Client Blue or in the client's public identity (colours and type, never a logo), labelled "Independent solution preview · sample data".
- It holds fixed-height chats and the chat widgets:
  - cover cards;
  - policy information with sources;
  - a week calendar;
  - a focused confirmation dialog;
  - an appointment card;
  - the enquiry panel.
- **The enquiry panel fills live** as the form's fields are chosen, under a "Draft · not sent yet" label, until the enquiry is sent. Each value writes itself in (a short slide and unblur); sending commits every row once with a sweep in the client's colour, the sent form dims its fields and takes a "Sent" stamp, and a booking arrives as a ticket whose date page drops in. Completion, the impact button and the outcome read only the validated, sent state (`scenarioOf`, `outcomeOf`). Draft values never count.
- **Pipeline steps** (the trigger and numbered steps) wrap freely without connectors, so the order never breaks across rows.

### Experience acts (signature)
- **Frame:** there is no strip above the product. Guided walkthrough (Pause, Resume, Take over), Technical view, Restart and Close sit in the browser chrome of the client's app frame, right of the address, as one compact row; labels collapse to icons below 1100px. The product takes the full height down to the bottom bar. Outcome and comparison keep only a floating round Close at the top right.
- **Scene:** a compact context dialog with one action, "Let’s begin".
- **Outcome:**
  - The session's artifact travels into the centre as a shared element (FLIP on the `--spring` curve, 620ms, interruptible, none under reduced motion).
  - It lands with one ember confirmation ring, the calendar page dropping in, the badge stamping, the fields arriving in order and a highlighter sweeping the value sentence.
  - The artifact is drawn in the shell's palette (ember, not the client's blue).
  - One action, "See the comparison".
- **Comparison:** one drawn comparison that plays: the conventional steps are visited one by one with waiting hourglasses, then one warm line draws from the enquiry to the result, a dot travels along it, the result springs in with a pulse, then the human checkpoint and the closing line. It ends with exactly two buttons: **"Back to product"** (ghost, left) and **"Close"** (primary ember, right).

### The proposal pack (signature)
- On **Proposal**, the four sales assets sit in one stacked paper pack. A single stamp beside the section title reads "Draft · not shared yet", "Shared <date>", "Out of date · scope or prices changed", the recorded decision with its date, or "Older version · kept as it was". Older versions drop the stack.
- On **Approval**, the pack summarises what's waiting: the version, its four assets, the prices and the decision stamp. Nothing implies sending.

### What it connects to (signature)
On Scope, a hub sits above the system list: the assistant at the centre on the ember gradient and each system around it.
- The line style is the state: solid ember for confirmed, a dashed hairline for to confirm, a dotted red line for "they don’t have one".
- On arrival the confirmed lines draw outwards in turn and a pulse travels along each to its system; nodes settle on a soft spring. Still under reduced motion.
- The list beneath is the control.
- At 600px or less the hub hides and the list carries it alone.

### Workflow canvases (signature)
- The solution diagram and the execution trace share one look: a light hatched board, pastel group notes with a short role label, white 60px tiles with an icon and connection ports, the label beneath, and thin grey connectors with arrowheads.
- Controls float on the board: the view toggle top-left, zoom tools bottom-left and the hint bottom-right.
- Business and technical views keep the same layout; only the labels change.

### Onboarding illustrations (signature)
Three original SVG illustrations in `Stationery.tsx`, sharing `useLoop`. Each rests between loops, pauses off-screen, has a pause button and stands still under reduced motion. There is no text in them, and no decorative orbs.
- **"An enquiry becomes an opportunity"** carries the intro on its own: 392×118, or 320×96 at short heights and 300×90 on phones. One 10s loop tells the product: a customer's bubble types, a packet arcs into the assistant (the ember-gradient core with a sparkle, whose ring turns while it reads), three fields stream out, an opportunity card assembles (person, lines, the chosen slot filling ember), a green confirmation pops, and the scene rests. Its base styles are the finished frame, so it settles on any form interaction, and under reduced motion, into the outcome.
- **The researcher** beside the findings, in the paper palette. Its only accent is the coral tick. It writes one mark per finding as that finding appears, and never delays the findings.
- **The reveal's product emblem** (272×210): one archetype per template. The client's initial is stamped once (250ms, ease-out, no overshoot), followed by "Prepared preview · not run" when nothing ran.

### Why this solution? (signature)
An explanation you watch and touch, with as few words as the meaning allows. Each section waits in its opening pose until it scrolls into view (`.why-reveal`, `armed` only when motion is allowed), then plays once.
- **Hero:** the signal headline over a cause-and-effect row: today's problem (dashed, muted), the solution (ember gradient icon, its capabilities ticking in), and what changes (green, one soft glow). Arrows draw between them with a travelling dot. Below sits the "A possibility to discuss" note.
- **Why it may fit:** what the website shows (white evidence clips with highlighted titles) → an arrow that draws → what we infer (warm cards whose bulbs light up), then the inference note.
- **What changes:** the comparison plays (with "Play it again"), then a three-step strip: what starts it, what runs (the gradient cog turns once) and what it produces (green).
- **How it works:** the workflow canvas. **Requirements:** systems as plugs with their access scope, prerequisites as a green checklist, then Customization and Limitations. **FAQ** last, then "Back to opportunities".

## Do's and Don'ts

### Do:
- **Do** keep one idea, one focal point and one primary action per screen.
- **Do** state a stage page's objective in one line, and keep copy short, specific and sentence case.
- **Do** treat honesty labels (simulated, fictional, sample, estimate, draft, prototype, recorded simulation) as content.
- **Do** reserve async content's final space, with skeletons that match final dimensions.
- **Do** animate with transform and opacity: 150–250ms (`--t-fast`, `--t`, `--t-slow`) for micro-interactions, springs (`--spring`, `--spring-soft`) for selection, arrival and landing, up to 620ms for shared-element moves.
- **Do** draw explanations (flows, cause and effect, before and after, plugs, checklists) instead of writing paragraphs.
- **Do** draw the lockup from the official WeKan logo (`public/brand/wekan.svg`, unchanged, via `Brand.tsx`), with "AI Studios" beside it.
- **Do** honour `prefers-reduced-motion` everywhere: illustrations stand still, the carousel stops and transitions are minimal.

### Don't:
- **Don't** fill anything but the primary action with Ember Orange, and don't sprinkle orange on decoration.
- **Don't** mark selection, progress or focus in black; that is the warm mark's job.
- **Don't** strip colour, warmth or depth in the name of minimalism.
- **Don't** let the client's colours or identity leak into the WeKan shell.
- **Don't** redraw, recolour or generate another logo or wordmark.
- **Don't** add filler subtitles, decorative badges, testimonials, deployment statistics or customer badges.
- **Don't** nest cards inside cards.
- **Don't** loop shimmer or glow, add decorative orbs or meaningless shapes, or delay content artificially. Overshoot belongs only to springs on selection and arrival, and stays small.
- **Don't** load web fonts.
- **Don't** add `!important` outside reduced-motion rules. Fix the layer instead.

## Brand
- The lockup is the official WeKan logo (`public/brand/wekan.svg`, drawn unchanged by `Brand.tsx` without its tagline) with “AI Studios” set beside it. Never redraw, recolour or generate another logo or wordmark.
- NitroStack is named only in technical and pricing contexts and in the intro’s credit line, “Trusted by · NitroStack customers”.
  - The credit line sits above a monochrome, slow logo carousel of NitroStack's customers, with faded edges and a pause control. The carousel doesn't move under reduced motion.
  - No testimonials, deployment statistics or badges.
- The intro sits on the warm wash (static gradients, no orb elements, no movement). The headline, the illustration and the form carry it.

## Template walkthroughs
- Each template card plays a real recording of its guided walkthrough, captured from the running simulated demo by `npm run record:walkthroughs` (needs the dev server and Chrome).
  - The command writes `public/walkthroughs/*.webm` with posters, and `src/product/walkthroughs.ts` with the measured start and length.
- Re-record whenever a template's conversation, widgets or demo layout changes. Recordings are labelled "Recorded simulation · sample data".
- The playground is on the template page, via Explore template. The recorder captures `.pg` at 1280×720.

## Playground, inspector and overlay
- The playground (`.pg`, `Playground.tsx`) has a fixed height (`--pg-h`). Inputs, execution and outcome scroll inside it, and its sandbox label is always visible.
- **Technical view** opens the dark inspector beside the playground, and **Explore this solution** opens the overlay. Opening one closes the other.
- The inspector shows only what the sandbox produced. Simulated systems are tagged, and there are no credentials, fabricated logs or private reasoning.
- The reveal replay has a fixed height and clamps long requests, so different sessions never move the Save button.

## Projects
- The stage navigation expands only the active stage. Project-wide steps don't show a solution switcher.
- Design changes go through the solution editor. It proposes the change and states its effect on build hours, integrations and running cost before applying it. Only the last change can be undone.

## Layout stability
- Chats have a fixed height. The log scrolls, the composer is anchored, and messages, widgets and traces never resize the frame or the page. Absolutely positioned helpers inside a log are contained by it (`.chat-log` is `position: relative`).
- Async content reserves its final space, and skeletons match final dimensions.
- Outside projects the dock floats, so `--dock-h` is 0; keep a page's last element clear of the bottom-right corner. Inside projects the footer bar's height is reserved below the content (`--pdock-h`).
- Anything `position: fixed` that may sit inside an animated or transformed ancestor is portalled to `body`.
- Check class names for collisions before adding one (`.dock`, `.inspector`, `.thumb`, `.sm` and `.lg` already exist globally).

## Motion
- Micro-interactions run 150–250ms with `--ease` (`cubic-bezier(.2, .8, .2, 1)`), using transform and opacity. Colour and shadow cross-fades on hover are allowed.
- State changes use springs written as CSS `linear()` curves: `--spring` (a small overshoot, for pops, stamps and landings) and `--spring-soft` (for arrivals and staggers). The Web Animations API uses the same curve inlined. No animation library is loaded.
- Motion explains a change: entering content, progress, a completed step, a pressed control, a stamp, a cause leading to an effect. The only ambient motion is the logo carousel and the illustrations' loops, which rest between loops.
- Signature moments: the intro story, picking an opportunity (the choice pops, copy rises line by line, the product slides in), Why this solution, the product expanding from its preview, the live draft and its commit on sending, the booking ticket, the impact landing and the played comparison.
- Onboarding keeps its v26 scale for reveals and layout (`--m-reveal` 300ms, `--m-layout` 360ms, `--m-stagger` 110ms).
- Shared-element transitions use FLIP with the Web Animations API, never a library. These are the opportunity preview opening into the full-screen experience and the artifact moving into the outcome (on the spring).
- `prefers-reduced-motion` disables animation globally, including the carousel, the illustrations and the stamps. The guided walkthrough still advances, without animated transitions, and can be paused.

## Accuracy
- Time shown to people is measured. Banners count visible time only.

## Verification
- Check every changed screen at 1440×900, 1280×720 and 390×844 with no horizontal overflow, and play a conversation to confirm that the chat frame doesn't change size.
- Run `npm run typecheck`, `npm run build`, `npm test` and `npm run test:browser`.
