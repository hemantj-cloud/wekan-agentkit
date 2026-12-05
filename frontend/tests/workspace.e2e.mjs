/*
 * Signed-in workspace checks, run by e2e.mjs for each viewport after the onboarding save.
 * The workspace holds what the e2e onboarding saved: "E2E Studio" with "Test Client desktop" and one solution.
 */
export async function run({ page, label, BASE, OUT, check, overflow }) {
  const shot = name => page.screenshot({ path: `${OUT}/${label}-ws-${name}.png`, fullPage: true });
  const settle = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]'), null, { timeout: 30_000 }); await page.waitForTimeout(400); };
  const noOverflow = async what => check(!(await overflow(page)), `${label}: ${what} has no horizontal overflow`);
  const ctaCount = () => page.locator('.btn-primary:visible').count();

  // M09 Home
  await page.goto(BASE + '/home');
  await settle();
  const home = await page.locator('main').innerText();
  check(/What’s next/.test(home) && /Test Client desktop/.test(home), `${label}: home shows What’s next for the saved solution`);
  check(/E2E Studio/.test(await page.locator('.sidebar').innerText()), `${label}: sidebar shows the agency name from the API`);
  check(await ctaCount() === 1, `${label}: home has one primary action`);
  await noOverflow('home');
  await shot('home');
  await page.reload();
  await settle();
  check(/What’s next/.test(await page.locator('main').innerText()), `${label}: /home survives a hard refresh`);
}
