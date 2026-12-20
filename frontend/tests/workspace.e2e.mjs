/*
 * Signed-in workspace checks, run by e2e.mjs for each viewport after the onboarding save.
 * The workspace holds what the e2e onboarding saved: "E2E Founder" with the client read from SITE (its name inferred from the homepage) and one project.
 */
/** Unique per run, so names never collide with data a kept (E2E_KEEP=1) run left behind. */
const RUN = Date.now().toString(36).slice(-5);

export async function run({ page, label, BASE, OUT, check, overflow, SITE = 'stripe.com', signin, client = 'Stripe' }) {
  const CLIENT = new RegExp(client.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const shot = name => page.screenshot({ path: `${OUT}/${label}-ws-${name}.png`, fullPage: true });
  const settle = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]'), null, { timeout: 30_000 }); await page.waitForTimeout(400); };
  const noOverflow = async what => check(!(await overflow(page)), `${label}: ${what} has no horizontal overflow`);
  const ctaCount = () => page.locator('.btn-primary:visible:not(.side-new)').count();

  // M09 Home
  await page.goto(BASE + '/home');
  await settle();
  const home = await page.locator('main').innerText();
  check(/What’s next/.test(home) && CLIENT.test(home), `${label}: home shows What’s next for the saved solution`);
  check(/E2E Founder/.test((await page.locator('.ws-name').getAttribute('title')) ?? '') && (label === 'mobile' || /E2E Founder/.test(await page.locator('.sidebar').innerText())), `${label}: sidebar shows the agency name from the API`);
  check(await ctaCount() === 1, `${label}: home has one primary action`);
  await noOverflow('home');
  await shot('home');
  await page.reload();
  await settle();
  check(/What’s next/.test(await page.locator('main').innerText()), `${label}: /home survives a hard refresh`);

  // M10 Clients list
  await page.goto(BASE + '/clients');
  await settle();
  check(CLIENT.test(await page.locator('main').innerText()), `${label}: clients lists the saved client`);
  check(await ctaCount() === 1, `${label}: clients has one primary action`);
  await noOverflow('clients');
  await shot('clients');

  // The old add-client link now opens New project (v34); a client is added through the API here, then the duplicate guard (D15)
  const short = `Harbor E2E ${label} ${RUN}`;
  // A retired template id (Phase 2b) in an old link lands on its Agency Kit replacement.
  await page.goto(BASE + '/clients/add?template=leads');
  await page.waitForURL(/\/projects\/new\?template=operations-desk$/, { timeout: 30_000 });
  check(true, `${label}: the old add-client link with a retired template opens New project on its replacement`);
  const post = body => page.evaluate(b => fetch('/api/clients', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'agentkit' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, body: await r.json() })), body);
  const made = await post({ name: short, website: '' });
  check(made.status === 200, `${label}: a client is added (${made.status})`);
  await page.goto(BASE + '/clients/' + made.body.clientId);
  await settle();
  check((await page.locator('h1').first().innerText()) === short, `${label}: the client page opens the new client`);
  const dup = await post({ name: short, website: '' });
  check(dup.status === 409 && dup.body.error?.code === 'DUPLICATE', `${label}: a duplicate client is refused (${dup.status})`);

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
    // A different site from the onboarding client keeps this run independent.
    const { walk } = await import('./onboarding.e2e.mjs');
    await walk(page, { at: '/clients/new', check, label: 'intake', site: process.env.SITE2 ?? 'vercel.com', shot: n => shot('intake-' + n) });
    check(/\/clients\/new\/opportunities/.test(page.url()) && await page.locator('.lp-open').count() === 1, 'intake: the idea opens unlocked in the workspace');
    await page.locator('.lp-float').getByRole('button', { name: /^Keep this idea/ }).click();
    const opened = await page.waitForURL(/\/projects\/[^/]+\/idea/, { timeout: 30_000 }).then(() => true).catch(() => false);
    check(opened, 'intake: opens the new project at Idea (' + page.url() + ')');
    await page.goto(BASE + '/clients');
    await settle();
    check(/Vercel/i.test(await page.locator('main').innerText()), 'intake: saved client appears in the list');
  }

  // M11 Templates
  await page.goto(BASE + '/templates');
  await settle();
  check(await page.locator('.template-grid > li').count() === 10, `${label}: templates shows all 10`);
  const posters = await page.evaluate(async () => Promise.all([...document.querySelectorAll('video')].map(v => fetch(v.poster).then(r => r.ok && /image/.test(r.headers.get('content-type') ?? '')))));
  check(posters.length === 10 && posters.every(Boolean), `${label}: every walkthrough poster loads`);
  check(await ctaCount() <= 1, `${label}: templates has at most one primary action`);
  await noOverflow('templates');
  await shot('templates');
  if (label === 'desktop') {
    await page.locator('.template-grid > li').first().getByRole('button', { name: /Play walkthrough/ }).click();
    const played = await page.waitForFunction(() => { const v = document.querySelector('.template-grid video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 20_000 }).then(() => true).catch(() => false);
    check(played, 'templates: a walkthrough video plays');
  }

  await page.goto(BASE + '/templates/operations-desk');
  await settle();
  const tpl = await page.locator('main').innerText();
  check(/Example business/.test(tpl) && /simulated/i.test(tpl), `${label}: template demo without a client uses the labelled example business`);
  check(await ctaCount() === 1, `${label}: template detail has one primary action`);
  const ask = async () => {
    const before = await page.locator('.demo').first().innerText();
    await page.getByLabel('Type a message').first().fill('What is the status of order SAMPLE-88213?');
    await page.getByLabel('Type a message').first().press('Enter');
    return page.waitForFunction(prev => document.querySelector('.demo')?.innerText.length > prev.length + 20, before, { timeout: 20_000 }).then(() => true).catch(() => false);
  };
  check(await ask(), `${label}: template demo answers without a client`);
  await noOverflow('template detail');
  await shot('template-detail');
  await page.locator('select').first().selectOption({ label: client });
  await settle();
  check(/client=/.test(page.url()) && CLIENT.test(await page.locator('main').innerText()), `${label}: template demo switches to a real client`);
  check(await ask(), `${label}: template demo answers for a client`);
  // Phase 2b (journey 31 for the Agency Kit): every template's guided walkthrough reaches its finish line, with no page error.
  if (label === 'desktop') {
    const errors = [];
    const onError = e => errors.push(e.message);
    page.on('pageerror', onError);
    const ids = ['database-connector', 'api-connector', 'approved-actions', 'saas-app', 'saas-readonly', 'servicing-desk', 'carrier-pack', 'operations-desk', 'quote-desk', 'legal-intake'];
    for (const id of ids) {
      await page.goto(BASE + '/templates/' + id);
      await page.getByRole('button', { name: 'Play guided walkthrough' }).first().click();
      const done = await page.getByText('Walkthrough complete').first().waitFor({ timeout: 60_000 }).then(() => true).catch(() => false);
      const open = await page.locator('.app-modal').count();
      check(done && !open, `templates: ${id} walkthrough reaches its finish line`);
    }
    page.off('pageerror', onError);
    check(!errors.length, 'templates: the ten walkthroughs raise no page error' + (errors.length ? ' (' + errors[0] + ')' : ''));
  }
  await page.goto(BASE + '/templates/nope');
  await settle();
  check(/Template not found/.test(await page.locator('main').innerText()), `${label}: unknown template shows not found`);

  // M36–M38 on the onboarding client's project: Discovery → Proposal v1 → changes → v2 → approved → Implementation →
  // live and verified (desktop; replaces the per-solution pages, which now redirect into the project).
  if (label === 'desktop') await (await import('./project.e2e.mjs')).journey({ page, label, BASE, OUT, check, overflow, client: CLIENT });
  // The client's other answers: waiting, on hold, partial approval, a cancelled revision, delete after rejection (M40).
  if (label === 'desktop') await (await import('./project.e2e.mjs')).decisions({ page, label, BASE, check, run: RUN });
  const anyWork = (await (await page.request.get(BASE + '/api/workspace')).json()).workspace.work[0];
  if (anyWork) {
    await page.goto(BASE + '/solutions/' + anyWork.id + '/test');
    await page.waitForURL(/\/projects\/[^/]+\/deliver\/test/, { timeout: 15_000 }).catch(() => {});
    check(/\/deliver\/test/.test(page.url()), `${label}: an old /solutions link opens the same step in the project`);
    await settle();
    await noOverflow('deliver test');
  }
  await page.goto(BASE + '/solutions/00000000-0000-0000-0000-000000000000/build');
  await settle();
  check(/couldn’t find that solution/.test(await page.locator('main').innerText()), `${label}: unknown solution shows not found`);

  // M14 Billing (desktop verified a live release above; the intake solution stays in the pipeline)
  await page.goto(BASE + '/billing');
  await settle();
  const bill = await page.locator('main').innerText();
  check(CLIENT.test(await page.locator('.profit-rows').innerText().catch(() => '')), `${label}: billing counts the verified live client`);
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

  // M15 → M39 Settings (Profile, Agency, Branding, Commercial defaults, Security) and Help
  await page.goto(BASE + '/home');
  await settle();
  await page.locator('a.ws-name').click();
  await page.waitForURL(/\/settings\/profile$/);
  await settle();
  const acct = await page.locator('main').innerText();
  check(/e2e@agentkit\.test/.test(acct), `${label}: settings shows the signed-in Google account`);
  check(await ctaCount() === 1, `${label}: profile has one primary action`);
  await page.getByLabel('Your name').fill('E2E Owner ' + label);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved.').waitFor({ timeout: 20_000 }).catch(() => {});
  await page.getByRole('link', { name: 'Agency' }).click();
  await settle();
  await page.getByLabel(/Developers on the team/).selectOption('some');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved.').waitFor({ timeout: 20_000 }).catch(() => {});
  await page.getByRole('link', { name: 'Commercial defaults' }).click();
  await settle();
  await page.getByLabel('Proposals valid for').fill('45');
  // Wait for the save itself: the “Saved.” flash from the Agency tab can still be showing.
  const savedDefault = page.waitForResponse(r => r.url().endsWith('/api/workspace') && r.request().method() === 'PATCH', { timeout: 30_000 }).catch(() => null);
  await page.getByLabel('Proposals valid for').blur();
  await savedDefault;
  await page.reload();
  await settle();
  check(await page.getByLabel('Proposals valid for').inputValue() === '45', `${label}: a commercial default persists across a refresh`);
  await page.goto(BASE + '/account');
  await settle();
  check(/\/settings\/profile$/.test(page.url()) && await page.getByLabel('Your name').inputValue() === 'E2E Owner ' + label, `${label}: /account opens Settings → Profile and the name persisted`);
  await page.getByRole('link', { name: 'Agency' }).click();
  await settle();
  check(await page.getByLabel(/Developers on the team/).inputValue() === 'some', `${label}: agency edits persist`);
  await noOverflow('settings');
  await shot('settings');
  if (label === 'desktop') {
    // v34: the sidebar collapses to an icon rail and remembers it (outside projects; projects keep their own choice)
    await page.getByRole('button', { name: 'Collapse navigation' }).click();
    await page.reload();
    await settle();
    check(await page.locator('.shell.rail').count() === 1, `${label}: the icon rail is remembered across a refresh`);
    await page.getByRole('button', { name: 'Expand navigation' }).click();
    check(await page.locator('.shell.rail').count() === 0, `${label}: the full sidebar comes back`);
  }
  await page.getByRole('link', { name: 'Help & support' }).click();
  await settle();
  check(/four stages/.test(await page.locator('main').innerText()) && !/NitroStack|NitroCloud/.test(await page.locator('main').innerText()), `${label}: Help explains the four stages and names no supplier`);
  await noOverflow('help');
  await page.goto(BASE + '/settings/profile');
  await settle();
  if (label === 'mobile' && process.env.E2E_KEEP !== '1') {
    // Sign out from the sidebar: the workspace is no longer reachable.
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await page.waitForURL(u => !/\/settings/.test(u.pathname), { timeout: 30_000 });
    await page.goto(BASE + '/home');
    await page.waitForTimeout(2500);
    check(!/\/home/.test(page.url()), 'sign-out: the workspace is no longer reachable (' + page.url() + ')');
    // Sign the new anonymous session back in (test-only helper), then delete the workspace as the last check of the run.
    signin((await page.context().cookies()).find(c => c.name === 'wk_sid').value);
    await page.goto(BASE + '/settings/profile');
    await settle();
    await page.getByRole('button', { name: 'Delete workspace' }).click();
    const del = page.getByRole('button', { name: 'Delete everything' });
    check(await del.isDisabled(), 'account: delete stays disabled until the name is typed');
    await page.getByLabel('Workspace name').fill('E2E Founder');
    await shot('account-delete');
    await del.click();
    await page.waitForURL(u => !/\/settings/.test(u.pathname), { timeout: 30_000 });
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
