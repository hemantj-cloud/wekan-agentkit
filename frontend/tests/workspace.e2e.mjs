/*
 * Signed-in workspace checks, run by e2e.mjs for each viewport after the onboarding save.
 * The workspace holds what the e2e onboarding saved: "E2E Studio" with "Test Client desktop" and one solution.
 */
/** Unique per run, so names never collide with data a kept (E2E_KEEP=1) run left behind. */
const RUN = Date.now().toString(36).slice(-5);

export async function run({ page, label, BASE, OUT, check, overflow, SITE = 'stripe.com', signin }) {
  const shot = name => page.screenshot({ path: `${OUT}/${label}-ws-${name}.png`, fullPage: true });
  const settle = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]'), null, { timeout: 30_000 }); await page.waitForTimeout(400); };
  const noOverflow = async what => check(!(await overflow(page)), `${label}: ${what} has no horizontal overflow`);
  const ctaCount = () => page.locator('.btn-primary:visible').count();

  // M09 Home
  await page.goto(BASE + '/home');
  await settle();
  const home = await page.locator('main').innerText();
  check(/What’s next/.test(home) && /Test Client desktop/.test(home), `${label}: home shows What’s next for the saved solution`);
  check(/E2E Studio/.test((await page.locator('.ws-name').getAttribute('title')) ?? '') && (label === 'mobile' || /E2E Studio/.test(await page.locator('.sidebar').innerText())), `${label}: sidebar shows the agency name from the API`);
  check(await ctaCount() === 1, `${label}: home has one primary action`);
  await noOverflow('home');
  await shot('home');
  await page.reload();
  await settle();
  check(/What’s next/.test(await page.locator('main').innerText()), `${label}: /home survives a hard refresh`);

  // M10 Clients list
  await page.goto(BASE + '/clients');
  await settle();
  check(/Test Client desktop/.test(await page.locator('main').innerText()), `${label}: clients lists the saved client`);
  check(await ctaCount() === 1, `${label}: clients has one primary action`);
  await noOverflow('clients');
  await shot('clients');

  // Short form, then the duplicate guard
  const short = `Harbor E2E ${label} ${RUN}`;
  await page.goto(BASE + '/clients/add');
  await page.getByLabel('Client name').fill(short);
  await shot('add-client');
  await page.getByRole('button', { name: /Add client and find opportunities/ }).click();
  await page.waitForURL(/\/clients\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await settle();
  check((await page.locator('h1').first().innerText()) === short, `${label}: short form opens the new client`);
  await page.goto(BASE + '/clients/add');
  await page.getByLabel('Client name').fill(short);
  await page.getByRole('button', { name: /Add client and find opportunities/ }).click();
  await page.getByRole('link', { name: 'Open it' }).waitFor({ timeout: 30_000 });
  check(true, `${label}: duplicate client is refused with a link to the existing one`);

  // Import a real CSV (one new row, one duplicate, one without a name)
  await page.goto(BASE + '/clients');
  await settle();
  const csv = `name,website,notes\n${short},,\nImported E2E ${label} ${RUN},,Busy on weekends\n,nameless.com,\n`;
  await page.locator('input[type=file]').setInputFiles({ name: 'clients.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('dialog').getByRole('button', { name: /Import 1 client/ }).waitFor({ timeout: 30_000 });
  const preview = await page.getByRole('dialog').innerText();
  check(/already in your clients/.test(preview) && /without a name/.test(preview), `${label}: import preview flags the duplicate and the nameless row`);
  await shot('import-preview');
  await page.getByRole('dialog').getByRole('button', { name: /Import 1 client/ }).click();
  await page.getByText(/Imported 1 client/).waitFor({ timeout: 30_000 });
  check(/Imported E2E/.test(await page.locator('main').innerText()), `${label}: imported client is listed`);

  // Export
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Export CSV/ }).click()]);
  const exported = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  check(exported.startsWith('name,website,needs,notes,solutions') && exported.includes(short), `${label}: export CSV has the clients`);

  // Client detail: note edit persists, not-found state
  await page.goto(BASE + '/clients');
  await settle();
  await page.getByRole('link', { name: new RegExp(`Imported E2E ${label} ${RUN}`) }).click();
  await settle();
  await page.locator('summary', { hasText: 'What we know' }).click();
  await page.getByLabel('Notes').fill('They lose leads after hours and want bookings online.');
  await page.locator('h1').first().click();
  await page.waitForTimeout(2500);
  await page.reload();
  await settle();
  await page.locator('summary', { hasText: 'What we know' }).click();
  check(/after hours/.test(await page.getByLabel('Notes').inputValue()), `${label}: client note persists after a hard refresh`);
  check(await ctaCount() <= 1, `${label}: client detail has at most one primary action`);
  await noOverflow('client detail');
  await shot('client-detail');
  await page.goto(BASE + '/clients/00000000-0000-0000-0000-000000000000');
  await settle();
  check(/Client not found/.test(await page.locator('main').innerText()), `${label}: unknown client shows not found`);

  // Full intake (desktop only: it is the onboarding journey, covered at both sizes above)
  if (label === 'desktop') {
    await page.goto(BASE + '/clients/new');
    await settle();
    check(/Who’s your next client\?/.test(await page.locator('main').innerText()), 'intake: opens the workspace client step');
    await shot('intake-client');
    await page.getByLabel('Client name').fill('Intake E2E ' + RUN);
    // A different site from the onboarding client keeps this run independent (the same website with another name would be a separate client, D15).
    await page.getByLabel('Client website').fill(process.env.SITE2 ?? 'vercel.com');
    await page.getByRole('button', { name: /Find opportunities/ }).click();
    await page.waitForURL(/\/clients\/new\/(reading|questions)/);
    await page.waitForURL(/\/clients\/new\/questions/, { timeout: 40_000 }).catch(async () => { await page.getByRole('button', { name: /Answer a few questions/ }).click(); });
    await answerQuestions(page);
    await page.waitForURL(/\/clients\/new\/extra/, { timeout: 30_000 });
    await page.locator('.step-dock').getByRole('button', { name: /See opportunities/ }).click();
    await page.waitForURL(/\/clients\/new\/opportunities/);
    await page.waitForTimeout(3000);
    for (let i = 0; i < 6 && !/\/clients\/new\/save/.test(page.url()); i++) {
      // The Dock tucks itself away (inert) while the same action is visible in the page, so click whichever is on screen.
      const btn = page.locator('.step-dock:not(.tucked) button.btn-primary, main button.btn-primary:visible').first();
      await btn.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(2000);
    }
    check(/\/clients\/new\/save/.test(page.url()), 'intake: reached the save step without sign-in');
    await shot('intake-save');
    await page.getByRole('button', { name: /Save and continue building/ }).click();
    await page.waitForURL(u => !/\/clients\/new/.test(u.toString()), { timeout: 30_000 });
    await page.goto(BASE + '/clients');
    await settle();
    check(new RegExp('Intake E2E ' + RUN).test(await page.locator('main').innerText()), 'intake: saved client appears in the list');
  }

  // M11 Templates
  await page.goto(BASE + '/templates');
  await settle();
  check(await page.locator('.template-grid > li').count() === 7, `${label}: templates shows all 7`);
  const posters = await page.evaluate(async () => Promise.all([...document.querySelectorAll('video')].map(v => fetch(v.poster).then(r => r.ok && /image/.test(r.headers.get('content-type') ?? '')))));
  check(posters.length === 7 && posters.every(Boolean), `${label}: every walkthrough poster loads`);
  check(await ctaCount() <= 1, `${label}: templates has at most one primary action`);
  await noOverflow('templates');
  await shot('templates');
  if (label === 'desktop') {
    await page.locator('.template-grid > li').first().getByRole('button', { name: /Play walkthrough/ }).click();
    const played = await page.waitForFunction(() => { const v = document.querySelector('.template-grid video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 20_000 }).then(() => true).catch(() => false);
    check(played, 'templates: a walkthrough video plays');
  }

  await page.goto(BASE + '/templates/leads');
  await settle();
  const tpl = await page.locator('main').innerText();
  check(/Example business/.test(tpl) && /simulated/i.test(tpl), `${label}: template demo without a client uses the labelled example business`);
  check(await ctaCount() === 1, `${label}: template detail has one primary action`);
  const ask = async () => {
    const before = await page.locator('.demo').first().innerText();
    await page.getByLabel('Type a message').first().fill('Can I book a haircut tomorrow?');
    await page.getByLabel('Type a message').first().press('Enter');
    return page.waitForFunction(prev => document.querySelector('.demo')?.innerText.length > prev.length + 20, before, { timeout: 20_000 }).then(() => true).catch(() => false);
  };
  check(await ask(), `${label}: template demo answers without a client`);
  await noOverflow('template detail');
  await shot('template-detail');
  await page.locator('select').first().selectOption({ label: 'Test Client desktop' });
  await settle();
  check(/client=/.test(page.url()) && /Test Client desktop/.test(await page.locator('main').innerText()), `${label}: template demo switches to a real client`);
  check(await ask(), `${label}: template demo answers for a client`);
  await page.goto(BASE + '/templates/nope');
  await settle();
  check(/Template not found/.test(await page.locator('main').innerText()), `${label}: unknown template shows not found`);

  // M12 Solution: Economics → Build → Test
  await page.goto(BASE + '/home');
  await settle();
  const href = await page.locator('.next-card').getAttribute('href');
  const workId = href.split('/')[2];
  await page.goto(BASE + '/solutions/' + workId);
  await settle();
  check(new RegExp('/solutions/' + workId + '/(build|test|economics)').test(page.url()), `${label}: /solutions/:id opens the current stage`);
  await page.goto(BASE + '/solutions/' + workId + '/economics');
  await settle();
  check(/Client said yes: start building/.test(await page.locator('body').innerText()), `${label}: economics offers “Client said yes: start building”`);
  check(await ctaCount() === 1, `${label}: economics has one primary action`);
  await noOverflow('solution economics');
  await shot('sol-economics');
  await page.locator('.step-dock').getByRole('button', { name: /Client said yes/ }).click();
  await page.waitForURL(/\/build$/);
  await settle();
  await noOverflow('solution build');
  await shot('sol-build');
  if (label === 'desktop') {
    await page.getByRole('tab', { name: /Integrations/ }).click();
    for (let i = 0; i < 6 && await page.getByRole('button', { name: 'Connect sandbox' }).count(); i++) {
      const before = await page.getByText('Sandbox · simulated').count();
      await page.getByRole('button', { name: 'Connect sandbox' }).first().click();
      await page.waitForFunction(n => [...document.querySelectorAll('.status')].filter(e => /Sandbox · simulated/.test(e.textContent)).length > n, before, { timeout: 15_000 });
    }
    await page.getByRole('switch', { name: /approved this access/ }).click();
    await page.getByRole('tab', { name: /Customize/ }).click();
    await page.getByLabel(/Escalation email/).fill('ops@e2e-client.com');
    await page.waitForTimeout(1500);
    await shot('sol-build-ready');
    await page.locator('.step-dock').getByRole('button', { name: /Run tests/ }).click();
    await page.waitForURL(/\/test$/);
    await page.locator('.step-dock').getByRole('button', { name: /^Run tests$/ }).click();
    const passed = await page.waitForFunction(() => /All \d+ checks passed/.test(document.querySelector('.run-bar')?.textContent ?? ''), null, { timeout: 60_000 }).then(() => true).catch(() => false);
    check(passed, 'solution: every check passes after connecting sandboxes, approval and escalation');
    await page.waitForTimeout(1500);
    check(await page.locator('.step-dock').getByRole('button', { name: /Preview the solution/ }).count() === 1, 'solution: Deploy path unlocks (Preview the solution)');
    check(await page.locator('.lifecycle a.done', { hasText: 'Test' }).count() === 1, 'solution: Test is marked done in the stepper');
    await shot('sol-test');
    await page.reload();
    await settle();
    check(/All \d+ checks passed/.test(await page.locator('.run-bar').innerText().catch(() => '')), 'solution: passing tests persist across a hard refresh');
    // A fingerprint change (assistant name) makes the results stale.
    await page.goto(BASE + '/solutions/' + workId + '/build?focus=customize');
    await settle();
    // Wait for the debounced save to reach the server (a fixed wait raced slow Neon round-trips).
    const saved = page.waitForResponse(r => r.request().method() === 'PATCH' && /\/api\/work\//.test(r.url()) && (r.request().postData() ?? '').includes('Renamed E2E assistant'), { timeout: 20_000 });
    await page.getByLabel('Assistant name').fill('Renamed E2E assistant');
    await saved;
    await page.goto(BASE + '/solutions/' + workId + '/test');
    await settle();
    check(/configuration changed since the last run/.test(await page.locator('main').innerText()), 'solution: a configuration change marks results stale');
    await page.locator('.step-dock').getByRole('button', { name: /Run tests again/ }).click();
    await page.waitForFunction(() => /All \d+ checks passed/.test(document.querySelector('.run-bar')?.textContent ?? ''), null, { timeout: 60_000 }).catch(() => {});
    await page.waitForTimeout(1500);

    // M13 Preview → Deploy (practice failure, refresh, retry) → Verify → Maintain
    await page.locator('.step-dock').getByRole('button', { name: /Preview the solution/ }).click();
    await page.waitForURL(/\/preview$/);
    await settle();
    check(/Pre-deployment preview · draft · simulated/.test(await page.locator('main').innerText()), 'preview: labelled draft · simulated');
    await noOverflow('solution preview');
    await shot('sol-preview');
    await page.locator('.step-dock').getByRole('button', { name: /Deploy solution/ }).click();
    await page.waitForURL(/\/deploy$/);
    await settle();
    check(/Simulated deployment · nothing is published/.test(await page.locator('main').innerText()), 'deploy: labelled simulated');
    await page.getByText('Practice: what a failure looks like').click();
    await page.getByLabel('Fail at step').selectOption({ index: 3 });
    await page.locator('.step-dock').getByRole('button', { name: /Deploy to Production/ }).click();
    const retry = page.locator('.step-dock').getByRole('button', { name: /Retry from/ });
    check(await retry.waitFor({ timeout: 60_000 }).then(() => true).catch(() => false), 'deploy: the practice failure stops at the chosen step');
    await shot('sol-deploy-failed');
    await page.reload();
    await settle();
    check(/Retry from “Apply connections and secrets”/.test(await page.locator('.step-dock').innerText()), 'deploy: a failed release survives a refresh and resumes at its failed step');
    await retry.click();
    const liveOk = await page.waitForFunction(() => /Version 1 is live on Production in simulation/.test(document.body.innerText), null, { timeout: 60_000 }).then(() => true).catch(() => false);
    check(liveOk, 'deploy: retry reuses version 1 and goes live (simulated)');
    await page.getByText(/Release history/).click();
    check(!/v2 ·/.test(await page.locator('main').innerText()), 'deploy: no duplicate release after retry');
    await shot('sol-deploy-live');
    await page.locator('.step-dock').getByRole('button', { name: /Verify deployment/ }).click();
    await page.waitForURL(/\/verify/);
    await page.locator('.step-dock').getByRole('button', { name: /Run verification/ }).click();
    check(await page.waitForFunction(() => /All checks passed ·/.test(document.body.innerText), null, { timeout: 60_000 }).then(() => true).catch(() => false), 'verify: every check passes on the deployed release');
    await noOverflow('solution verify');
    await shot('sol-verify');
    await page.locator('.step-dock').getByRole('button', { name: /Start monitoring/ }).click();
    await page.waitForURL(/\/maintain$/);
    await settle();
    const m = await page.locator('main').innerText();
    check(/No usage recorded yet/.test(m) && /simulated deployment/.test(m), 'maintain: usage starts empty and the deployment is labelled simulated');
    check(!/Simulate an incident|Simulate a week of traffic/.test(m), 'maintain: no incident or traffic simulators');
    check(await page.locator('.lifecycle a.done', { hasText: 'Verify' }).count() === 1, 'maintain: Verify is marked done');
    await noOverflow('solution maintain');
    await shot('sol-maintain');
  } else {
    for (const st of ['test', 'preview', 'deploy', 'verify', 'maintain']) {
      await page.goto(BASE + '/solutions/' + workId + '/' + st);
      await settle();
      await noOverflow('solution ' + st);
      await shot('sol-' + st);
    }
  }
  await page.goto(BASE + '/solutions/00000000-0000-0000-0000-000000000000/build');
  await settle();
  check(/Solution not found/.test(await page.locator('main').innerText()), `${label}: unknown solution shows not found`);

  // M14 Billing (desktop verified a live release above; the intake solution stays in the pipeline)
  await page.goto(BASE + '/billing');
  await settle();
  const bill = await page.locator('main').innerText();
  check(/Test Client desktop/.test(await page.locator('.profit-rows').innerText().catch(() => '')), `${label}: billing counts the verified live client`);
  check(/Pipeline, not counted/.test(bill), `${label}: billing keeps the pipeline separate`);
  check(/How figures are labelled/.test(bill), `${label}: billing shows the basis legend`);
  await noOverflow('billing');
  await shot('billing');
  await page.locator('.profit-rows a').first().click();
  await page.waitForURL(/\/billing\/[0-9a-f-]{36}$/);
  await settle();
  check(/No usage recorded yet/.test(await page.locator('main').innerText()), `${label}: client billing has empty usage and no invoices`);
  if (label === 'desktop') {
    await page.getByRole('button', { name: 'Add expense' }).click();
    check(/Describe the expense/.test(await page.locator('main').innerText()), 'billing: expense validation');
    await page.getByLabel('Expense', { exact: true }).fill('E2E workshop travel');
    await page.getByLabel('Amount').fill('120');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByText('E2E workshop travel').waitFor({ timeout: 20_000 });
    check(/Recorded expenses/.test(await page.locator('.ledger').innerText()), 'billing: the expense appears in the ledger as Manual');
    await page.reload();
    await settle();
    check(await page.getByText('E2E workshop travel').count() === 1, 'billing: the expense persists across a refresh');
    await page.getByRole('button', { name: 'Remove E2E workshop travel' }).click();
    check(await page.getByText('E2E workshop travel').waitFor({ state: 'detached', timeout: 20_000 }).then(() => true).catch(() => false), 'billing: the expense can be removed');
  }
  await noOverflow('client billing');
  await shot('billing-client');
  await page.goto(BASE + '/billing/00000000-0000-0000-0000-000000000000');
  await settle();
  check(/Client not found/.test(await page.locator('main').innerText()), `${label}: unknown billing client shows not found`);

  // M15 Account
  await page.goto(BASE + '/home');
  await settle();
  await page.locator('a.ws-name').click();
  await page.waitForURL(/\/account$/);
  await settle();
  const acct = await page.locator('main').innerText();
  check(/e2e@agentkit\.test/.test(acct), `${label}: account shows the signed-in Google account`);
  check(await ctaCount() === 1, `${label}: account has one primary action`);
  await page.getByLabel('Owner’s name').fill('E2E Owner ' + label);
  await page.getByLabel(/Developers on the team/).selectOption('some');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved.').waitFor({ timeout: 20_000 }).catch(() => {});
  await page.reload();
  await settle();
  check(await page.getByLabel('Owner’s name').inputValue() === 'E2E Owner ' + label && await page.getByLabel(/Developers on the team/).inputValue() === 'some', `${label}: account edits persist across a refresh`);
  await noOverflow('account');
  await shot('account');
  if (label === 'mobile' && process.env.E2E_KEEP !== '1') {
    // Sign out from the sidebar: the workspace is no longer reachable.
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await page.waitForURL(u => !/\/account/.test(u.pathname), { timeout: 30_000 });
    await page.goto(BASE + '/home');
    await page.waitForTimeout(2500);
    check(!/\/home/.test(page.url()), 'sign-out: the workspace is no longer reachable (' + page.url() + ')');
    // Sign the new anonymous session back in (test-only helper), then delete the workspace as the last check of the run.
    signin((await page.context().cookies()).find(c => c.name === 'wk_sid').value);
    await page.goto(BASE + '/account');
    await settle();
    await page.getByRole('button', { name: 'Delete workspace' }).click();
    const del = page.getByRole('button', { name: 'Delete everything' });
    check(await del.isDisabled(), 'account: delete stays disabled until the name is typed');
    await page.getByLabel('Workspace name').fill('E2E Studio');
    await shot('account-delete');
    await del.click();
    await page.waitForURL(u => !/\/account/.test(u.pathname), { timeout: 30_000 });
    await page.goto(BASE + '/home');
    await page.waitForTimeout(2500);
    check(!/\/home/.test(page.url()), 'account: after deletion the workspace is gone (' + page.url() + ')');
  }
}

/** Answers adaptive questions until the flow leaves the questions step. Waits for each answer to register instead of a fixed pause. */
/** Answers every adaptive question with the first option, or with the option matching `pick` (e.g. '.unsure' for “Not sure”). */
export async function answerQuestions(page, pick = '') {
  const onQuestions = () => /\/questions/.test(new URL(page.url()).pathname);
  const heading = () => page.locator('main h1').first().innerText().catch(() => '');
  for (let i = 0; i < 12 && onQuestions(); i++) {
    const before = await heading();
    const moved = async () => !onQuestions() || (await heading()) !== before;
    const option = page.locator('.q-option' + pick + '[role=radio]').first();
    // Choose an answer; re-check rather than assume (the card can re-mount and clear a very early click).
    if (await option.count() && (await option.getAttribute('aria-checked')) !== 'true') await option.click().catch(() => {});
    await page.waitForTimeout(400);
    if (await moved()) continue;
    if ((await option.getAttribute('aria-checked').catch(() => null)) !== 'true') continue;
    const next = page.locator('.step-dock').getByRole('button', { name: /Continue/ });
    if (await next.isVisible().catch(() => false) && await next.isEnabled().catch(() => false)) await next.click().catch(() => {});
    await page.waitForFunction(prev => !/questions/.test(location.pathname) || document.querySelector('main h1')?.textContent !== prev, before, { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
}
