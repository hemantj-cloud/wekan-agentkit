/*
 * Onboarding walk, shared by the signed-out onboarding (`/`, `/start/*`) and the workspace's Add client (`/clients/new/*`):
 * Website → reading → What we understand (points edited in place, the composer) → the idea page (walkthrough, sections, the
 * floating bar). Signed out, the idea's actions open the sign-up dialog; the walk ends on the idea page.
 */
export async function walk(page, { at, check, label, site, shot = async () => {} }) {
  const stage = s => new RegExp(at + '/' + s);
  const local = /^(localhost|127\.0\.0\.1)$/.test(new URL(page.url()).hostname);
  {
    // v34 journey 1: an empty or invalid website is refused on the spot, announced and nothing is read.
    const field = page.getByLabel(/Enter your client’s website/);
    await field.fill('not a website');
    await page.getByRole('button', { name: /See what we find/ }).click();
    const err = page.getByText(/That website doesn’t look right/);
    check(await err.waitFor({ timeout: 5000 }).then(() => true, () => false) && (await field.getAttribute('aria-invalid')) === 'true' && !stage('reading').test(new URL(page.url()).pathname), label + ': an invalid website is refused with a message and nothing is read');
    await field.fill(site);
    // Sample data utilities exist only in local development builds, labelled, and fill nothing on the Website step.
    const dev = page.getByRole('group', { name: /Local development: sample data/ });
    check(local ? (await dev.count() === 0 || await dev.getByRole('button', { name: 'Fill demo data' }).isDisabled()) : (await page.getByText(/Fill demo data|Try a sample client/).count()) === 0,
      label + ': no sample data utilities ' + (local ? 'active on the Website step' : 'in a deployed build'));
    await page.getByRole('button', { name: /See what we find/ }).click();
  }
  await page.waitForURL(stage('(reading|extra)'));
  // Reading: one line, its verb changing; nothing else to press. A failed read offers Continue; a read moves on by itself.
  if (stage('reading').test(page.url())) {
    const line = await page.locator('.lp-reading-line').innerText({ timeout: 3000 }).catch(() => '');
    check(!line || /^(Reading|Scanning|Understanding|Connecting|Shaping the idea) .+…?\.{0,3}$/.test(line.trim()), label + ': reading shows “[verb] [domain]…” (' + line.trim() + ')');
    // The illustration's pause control (WCAG 2.2.2) shows only on keyboard focus.
    check(!line || await page.locator('main button:not(.ill-toggle)').count() === 0, label + ': reading has nothing else on screen');
  }
  const failed = page.getByRole('heading', { name: /We couldn’t read/ });
  await Promise.race([page.waitForURL(stage('extra'), { timeout: 60_000 }), failed.waitFor({ timeout: 60_000 })]).catch(() => {});
  const unread = await failed.isVisible().catch(() => false);
  if (unread) {
    await shot('reading-failed');
    await page.getByRole('button', { name: /^Continue/ }).click();
  }
  await page.waitForURL(stage('extra'), { timeout: 30_000 });
  const h1 = page.locator('main h1');
  await h1.waitFor();
  await page.waitForTimeout(1200);
  await shot('understanding');
  const points = await page.locator('.lp-point').count();
  if (!unread) check(/^What we understand about .+/.test(await h1.innerText()) && points >= 1 && points <= 5, label + ': What we understand shows 1 to 5 points (' + points + ')');
  check(!/\b(AI|gaps?|problems?|opportunit(y|ies))\b/.test(await page.locator('.lp-points').innerText().catch(() => '')), label + ': the points never mention AI, gaps, problems or opportunities');
  // Something's off? opens the points in place (Save only after a change) and the composer for what the website doesn't say.
  const off = page.getByRole('button', { name: /^Something’s off\?/ });
  if (await off.isVisible().catch(() => false)) await off.click();
  const edit = page.locator('.lp-point').first().getByRole('button', { name: /^Edit: / });
  if (await edit.isVisible().catch(() => false)) {
    await edit.click();
    const card = page.locator('.lp-point.editing');
    const save = card.getByRole('button', { name: 'Save' });
    check(await save.isDisabled(), label + ': a point saves only after a change');
    await card.getByRole('textbox', { name: 'Headline' }).fill('Edited in the e2e run');
    await save.click();
    check(await page.getByText('Edited by you').first().isVisible(), label + ': an edited point says “Edited by you”');
  }
  const composer = page.getByRole('textbox', { name: 'Know something the website doesn’t say?' });
  await composer.fill('They miss calls when the team is busy.');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  check(await page.locator('.cmp-flash').filter({ hasText: /^Added\./ }).waitFor({ timeout: 5000 }).then(() => true, () => false), label + ': the composer says what an addition changed');
  await shot('editor');
  const done = page.getByRole('button', { name: 'Done editing' });
  if (await done.isVisible().catch(() => false)) await done.click();
  const next = page.locator('.lp-know-foot button.btn-primary');
  check(/^See (what you can sell|the closest fits for) .+/.test((await next.innerText()).trim()), label + ': the next step names the client');
  await page.waitForFunction(() => !document.querySelector('.lp-know-foot button.btn-primary')?.disabled, null, { timeout: 30_000 }).catch(() => {});
  await next.click();
  await page.waitForURL(stage('opportunities'));
  await page.locator('.lp-hero h1').waitFor();
  await page.waitForTimeout(1500);
  await shot('opportunities');
  const heading = await page.locator('.lp-hero h1').innerText();
  check(/^An AI (assistant|agent|workflow) that /.test(heading) && heading.split(/\s+/).length <= 10, label + ': the idea headline starts “An AI … that” in 10 words or fewer (' + heading + ')');
  check(/ FOR /.test((await page.locator('.lp-pill').innerText()).toUpperCase()), label + ': the pill names the AI type and the client');
  check(await page.getByText('Simulation for visual understanding only. This is a mock-up, not the real product.', { exact: true }).isVisible(), label + ': the video carries the simulation notice');
  const bar = (await page.locator('.lp-bar').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check(!/390/.test(String(page.viewportSize()?.width)) ? /(Idea|Closest fit) \d+ of \d+/.test(bar) : true, label + ': the bar says which idea of how many (' + bar + ')');
  const steps = await page.locator('.lp-steps > li').count(), rows = await page.locator('.lp-ba tbody tr').count();
  check(steps >= 4 && steps <= 5 && rows >= 3 && rows <= 4, label + ': 4–5 steps and 3–4 before/after rows (' + steps + ', ' + rows + ')');
  check(await page.locator('.lp-limits li').count() === 6, label + ': three things it does and three it doesn’t');
  // The walkthrough plays the conversation, step by step, with measured time.
  await page.getByRole('button', { name: /^Play the walkthrough/ }).click();
  await page.waitForTimeout(5800);
  const time = await page.locator('.wt-time').innerText().catch(() => '');
  check(/^0:0[5-9] \/ \d+:\d\d$/.test(time) && await page.locator('.wt-chapters [aria-current="step"]').count() === 1, label + ': the walkthrough plays its chapters (' + time + ')');
  // The floating bar appears once the hero's button has scrolled away.
  check(await page.locator('.lp-float.on').count() === 0, label + ': no floating bar while the hero’s button is in view');
  await page.locator('#lp-limits').scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  check(await page.locator('.lp-float.on').count() === 1, label + ': the floating bar appears after the hero');
  await shot('idea-scrolled');
  return { unread, heading };
}

/** Signed out: Continue, Unlock and See other ideas open one sign-up dialog that traps focus and closes on X, Esc or outside. */
export async function signUpGate(page, { check, label, shot = async () => {} }) {
  const dialog = page.getByRole('dialog', { name: 'Your first AI solution is ready' });
  const hero = page.locator('.lp-hero').getByRole('button', { name: /^Continue with this idea/ });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await hero.click();
  check(await dialog.waitFor({ timeout: 5000 }).then(() => true, () => false), label + ': Continue opens the sign-up dialog');
  await shot('signup');
  const text = await dialog.innerText();
  check(/Now make it client-ready\./.test(text) && /Continue with Google/.test(text) && /No credit card needed\./.test(text), label + ': the dialog shows the idea, Continue with Google and the small print');
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  check(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog'))), label + ': focus stays in the dialog');
  await page.keyboard.press('Escape');
  check(await dialog.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false), label + ': Esc closes the dialog');
  check(await page.evaluate(() => /Continue with this idea/.test(document.activeElement?.textContent ?? '')), label + ': focus returns to Continue');
  await page.getByRole('button', { name: /Unlock for more details/ }).click();
  check(await dialog.waitFor({ timeout: 5000 }).then(() => true, () => false), label + ': Unlock opens the same dialog');
  const box = await dialog.boundingBox();
  await page.mouse.click(Math.max(4, (box?.x ?? 40) - 20), 8 + (box?.y ?? 40) / 2);
  check(await dialog.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false), label + ': a click outside closes the dialog');
  const others = page.getByRole('button', { name: 'See other ideas' });
  if (await others.isVisible().catch(() => false)) {
    await others.click();
    check(await dialog.waitFor({ timeout: 5000 }).then(() => true, () => false), label + ': See other ideas opens the same dialog');
    await dialog.getByRole('button', { name: 'Close' }).click();
    check(await dialog.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false), label + ': X closes the dialog');
  }
}
