/*
 * v34 onboarding walk (M35), shared by the signed-out onboarding (`/`, `/start/*`) and the workspace's Add client (`/clients/new/*`):
 * website → reading → understanding (findings, editor) → opportunities (Experience, Why) → reveal.
 */
export async function walk(page, { at, check, label, site, sample = false, shot = async () => {} }) {
  const stage = s => new RegExp(at + '/' + s);
  if (sample) await page.getByRole('button', { name: /Try a sample business/ }).click();
  else {
    // v34 journey 1: an empty or invalid website is refused on the spot, announced and nothing is read.
    const field = page.getByLabel(/Enter your client’s website/);
    await field.fill('not a website');
    await page.getByRole('button', { name: /Find opportunities/ }).click();
    const err = page.getByText(/That website doesn’t look right/);
    check(await err.waitFor({ timeout: 5000 }).then(() => true, () => false) && (await field.getAttribute('aria-invalid')) === 'true' && !stage('reading').test(new URL(page.url()).pathname), label + ': an invalid website is refused with a message and nothing is read');
    await field.fill(site);
    check(!(await page.content()).includes('Fill demo data'), label + ': no Fill demo data on the client step');
    await page.getByRole('button', { name: /Find opportunities/ }).click();
  }
  await page.waitForURL(stage('(reading|extra)'));
  // A failed read offers Continue; a read moves on by itself.
  const failed = page.getByRole('heading', { name: /We couldn’t read/ });
  await Promise.race([page.waitForURL(stage('extra'), { timeout: 60_000 }), failed.waitFor({ timeout: 60_000 })]).catch(() => {});
  const unread = await failed.isVisible().catch(() => false);
  if (unread) {
    await shot('reading-failed');
    await page.getByRole('button', { name: /^Continue/ }).click();
  }
  await page.waitForURL(stage('extra'), { timeout: 30_000 });
  await page.getByRole('button', { name: /Edit or add information/ }).waitFor();
  await page.waitForTimeout(1500);
  await shot('understanding');
  const text = await page.locator('main').innerText();
  if (sample) check(/Sample business · illustrative, not a real company/.test(text), label + ': the sample business is labelled');
  // The editor: correct a finding, or add a note when there are none.
  await page.getByRole('button', { name: /Edit or add information/ }).click();
  const dialog = page.locator('dialog.ed2');
  if (await dialog.getByRole('button', { name: /Edit finding 1/ }).isVisible().catch(() => false)) {
    await dialog.getByRole('button', { name: /Edit finding 1/ }).click();
    await dialog.getByLabel('Finding 1 title').fill('Edited in the e2e run');
  } else {
    await dialog.getByRole('tab', { name: /Add information/ }).click();
    await dialog.getByRole('textbox').first().fill('They miss calls when the team is busy.');
  }
  await shot('editor');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.st-nudge button.btn-primary').click();
  await page.waitForURL(stage('opportunities'));
  await page.waitForTimeout(1500);
  await shot('opportunities');
  const heading = await page.locator('main h1').innerText();
  // The Experience opens on its scene; the Why page opens and closes.
  await page.getByRole('button', { name: /Experience the product/ }).click();
  const begin = page.getByRole('button', { name: /Let’s begin/ });
  check(await begin.waitFor({ timeout: 10_000 }).then(() => true).catch(() => false), label + ': the Experience opens on its scene');
  await shot('experience');
  // v34 journeys 6 and 33 (sample business, deterministic): the guided walkthrough performs the real steps, pauses and resumes,
  // reaches a finish line, and the session survives closing until Restart.
  if (sample) {
    const xp = page.locator('.xp');
    await begin.click();
    await xp.getByRole('button', { name: 'Guided walkthrough', exact: true }).click();
    await xp.locator('.cs-user').first().waitFor({ timeout: 10_000 }).catch(() => {});
    await xp.getByRole('button', { name: 'Pause', exact: true }).click().catch(() => {});
    const at = await xp.locator('.cs-log > *').count();
    await page.waitForTimeout(1500);
    check(at > 0 && await xp.locator('.cs-log > *').count() === at, label + ': the guided walkthrough types real steps and stops while paused');
    await xp.getByRole('button', { name: 'Resume', exact: true }).click().catch(() => {});
    check(await xp.getByRole('button', { name: /See the business impact/ }).waitFor({ timeout: 45_000 }).then(() => true, () => false), label + ': the walkthrough reaches a finish line (business impact offered)');
    check(await page.locator('.xp.act-try').count() === 1, label + ': the walkthrough leaves the product open');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /Experience the product/ }).click();
    await page.locator('.xp.act-try').waitFor({ timeout: 10_000 }).catch(() => {});
    check(await page.locator('.xp .cs-user').count() > 0, label + ': closing and reopening keeps the session');
    await page.locator('.xp').getByRole('button', { name: 'Restart', exact: true }).first().click();
    await page.waitForTimeout(800);
    check(await page.locator('.xp .cs-user').count() === 0, label + ': Restart clears the session');
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /Why this solution\?/ }).click();
  await page.waitForTimeout(800);
  await shot('why');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.locator('.st-continue button').click();
  await page.waitForURL(stage('save'));
  await page.waitForTimeout(800);
  await shot('reveal');
  return { unread, heading };
}
