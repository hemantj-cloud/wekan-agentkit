/** Shared helpers for the project journeys: polling the stored project, in-flight API requests, primary actions. */
function helpers(page, BASE) {
  const read = async id => (await (await page.request.get(BASE + '/api/workspace')).json()).workspace.projects.find(p => p.id === id);
  const until = async (id, ok) => { let p; for (let i = 0; i < 45; i++) { p = await read(id); if (ok(p)) return true; await page.waitForTimeout(1000); } return false; };
  // In-flight API requests (waitForLoadState('networkidle') only covers the page load).
  let inflight = 0;
  const api = r => r.url().includes('/api/');
  page.on('request', r => { if (api(r)) inflight++; });
  for (const ev of ['requestfinished', 'requestfailed']) page.on(ev, r => { if (api(r)) inflight = Math.max(0, inflight - 1); });
  const idle = async () => { await page.waitForTimeout(900); for (let quiet = 0, i = 0; quiet < 3 && i < 120; i++) { quiet = inflight ? 0 : quiet + 1; await page.waitForTimeout(250); } };
  const primary = () => page.locator('.step-dock:not(.tucked) button.btn-primary:not([disabled]):not([aria-disabled=true]), main button.btn-primary:visible:not([disabled]):not([aria-disabled=true])').last();
  const toEnd = async () => { await page.mouse.wheel(0, 20000); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(1200); };
  /** Clicks the step's primary action until `done()` (Confirm scope and Confirm changes wait for read-to-end). */
  const advance = async (done, max = 10) => {
    for (let i = 0; i < max && !(await done()); i++) {
      if (await page.locator('.btn-primary[aria-disabled=true]').count()) await toEnd();
      const btn = primary();
      await btn.waitFor({ timeout: 40_000 }).catch(() => {});
      if (!(await btn.count())) break;
      await btn.click({ timeout: 5000 }).catch(() => {});
      // Server actions (build, tests, deploy steps) take seconds on a slow database: let them finish before the next click.
      await idle();
    }
  };
  const dialog = () => page.locator('dialog[open]').count().then(n => n > 0);
  return { read, until, idle, primary, toEnd, advance, dialog };
}

// M36–M37 journey on a saved project: Discovery → Confirm scope → Economics → Proposal v1 shared → the client requests
// changes → revision (request, clarify, review, confirm) → guided review → Proposal v2 shared. Checks what the server stored.
export async function journey({ page, label, BASE, OUT, check, overflow, client }) {
  const shot = n => page.screenshot({ path: `${OUT}/${label}-pj-${n}.png`, fullPage: true });
  // Edits reach the server debounced (and Neon can be slow): poll what's stored until it matches, up to 45 s.
  const { until, idle, primary, toEnd, advance, dialog } = helpers(page, BASE);
  const ws = (await (await page.request.get(BASE + '/api/workspace')).json()).workspace;
  const fresh = p => p.componentIds.length && !(p.proposals ?? []).some(v => v.sharedAt);
  const named = p => !client || client.test(ws.clients.find(c => c.id === p.clientId)?.name ?? '');
  const project = ws.projects.find(p => fresh(p) && named(p)) ?? ws.projects.find(fresh);
  check(Boolean(project), `${label}: a saved project to take through Discovery and Proposal`);
  if (!project) return;

  await page.goto(BASE + '/projects/' + project.id + '/discover/client');
  await advance(async () => /\/sell\/economics/.test(page.url()));
  check(/\/sell\/economics/.test(page.url()), `${label}: Discovery ends at Economics`);
  check(await until(project.id, p => Boolean(p.designed?.scope && p.clientConfirmed && p.solutionsConfirmed)), `${label}: client, solution and scope confirmations are stored`);
  check(!(await overflow(page)), `${label}: Economics has no horizontal overflow`);
  await shot('economics');

  await advance(dialog);
  check(await dialog(), `${label}: Continue on the proposal asks for the client's decision`);
  check(await until(project.id, p => Boolean(p.proposals?.[0]?.sharedAt) && p.proposals[0].decision?.status === 'awaiting'), `${label}: proposal v1 is shared and awaiting a decision`);
  await shot('decision');

  await page.getByRole('button', { name: /Requested changes/ }).click();
  await page.waitForURL(/sell\/revision/, { timeout: 15_000 });
  await page.locator('textarea').first().fill('Send the answers into their Salesforce CRM, and a weekly report.');
  await page.getByRole('button', { name: /^Continue/ }).last().click();
  await page.getByRole('button', { name: /Review changes/ }).click();
  await page.waitForTimeout(800);
  check(/Nothing is applied until you confirm/.test(await page.locator('main').innerText()), `${label}: the revision review lists every change before anything is applied`);
  await toEnd();
  await page.getByRole('button', { name: /Confirm changes/ }).click();
  await page.waitForURL(/\/discover\/|\/sell\/economics/, { timeout: 15_000 });
  await page.waitForTimeout(1500);
  check(await until(project.id, p => p.revisions?.length === 1 && !p.revision && !p.agreement), `${label}: the revision is recorded once, its draft is gone and nothing is approved`);

  await advance(dialog);
  check(await until(project.id, p => Boolean(p.proposals?.find(v => v.version === 2)?.sharedAt) && p.proposals[0].decision?.status === 'changes'), `${label}: v2 is generated from the review and shared; v1 keeps "changes requested"`);
  await shot('v2');

  // M38: approved → Implementation on the server's release engine → live and verified.
  await page.locator('dialog[open]').getByRole('button', { name: /Approved/ }).click();
  await page.waitForURL(/\/deliver\//, { timeout: 20_000 });
  check(await until(project.id, p => p.agreement?.proposal === 2), `${label}: approving v2 records the server's agreement for v2`);
  for (let k = 0; k < 8 && await page.getByRole('button', { name: /Authorize \(simulated\)/ }).count(); k++) { await page.getByRole('button', { name: /Authorize \(simulated\)/ }).first().click().catch(() => {}); await page.waitForTimeout(900); }
  const consent = page.getByRole('switch').first();
  if (await consent.count() && (await consent.getAttribute('aria-checked')) !== 'true') await consent.click();
  await page.getByLabel(/Escalation email/).fill('ops@example.com');
  await advance(async () => /\/live\//.test(page.url()), 20);
  check(/\/live\//.test(page.url()), `${label}: Implementation ends in Operations`);
  const w = (await (await page.request.get(BASE + '/api/workspace')).json()).workspace.work.find(x => x.id === project.componentIds[0]);
  const live = w?.releases?.find(r => r.status === 'live' && (r.env ?? 'production') === 'production');
  check(Boolean(w?.build && w?.tests && live?.verification), `${label}: built, tested, deployed to Production and verified on the server`);
  check(!(await overflow(page)), `${label}: Operations has no horizontal overflow`);
  await shot('live');

  // M39: Update solution. Live keeps serving during an update and after an abandoned one; the new version replaces it
  // only once deployed and verified.
  const work = async () => (await (await page.request.get(BASE + '/api/workspace')).json()).workspace.work.find(x => x.id === project.componentIds[0]);
  const liveV = x => x?.releases?.find(r => r.status === 'live' && (r.env ?? 'production') === 'production')?.version;
  const v1 = liveV(await work());
  await page.getByRole('button', { name: /Update solution/ }).first().click();
  await page.waitForURL(/\/discover\/scope/, { timeout: 15_000 });
  let started;
  for (let i = 0; i < 45; i++) { started = await work(); if (started?.updating) break; await page.waitForTimeout(1000); }
  check(Boolean(started?.updating) && liveV(started) === v1, `${label}: Update solution starts a draft beside live v${v1}`);
  await page.getByRole('button', { name: /Discard the update/ }).click();
  await page.waitForURL(/\/live\/overview/, { timeout: 15_000 });
  await idle();
  let after;
  for (let i = 0; i < 45; i++) { after = await work(); if (!after?.updating) break; await page.waitForTimeout(1000); }
  check(!after?.updating && liveV(after) === v1, `${label}: discarding the update leaves live v${v1} serving and untouched`);

  await page.getByRole('button', { name: /Update solution/ }).first().click();
  await page.waitForURL(/\/discover\/scope/, { timeout: 15_000 });
  await idle();
  // The stage list expands only the current stage: open Implementation, then its first step.
  await page.locator('#project-stages').getByRole('link', { name: 'Implementation' }).click();
  await page.waitForURL(/\/deliver\//, { timeout: 15_000 });
  await page.getByRole('link', { name: 'Setup & access' }).first().click();
  await page.waitForURL(/\/deliver\/setup/, { timeout: 15_000 });
  await page.getByLabel(/Assistant name/).fill('Front desk assistant');
  await idle();
  await advance(async () => /\/deliver\/deploy/.test(page.url()), 10);
  check(liveV(await work()) === v1, `${label}: while the update is prepared, v${v1} is still the live version`);
  await advance(async () => /\/live\//.test(page.url()), 10);
  let done;
  for (let i = 0; i < 45; i++) { done = await work(); if (liveV(done) > v1 && !done.updating) break; await page.waitForTimeout(1000); }
  const v2 = done?.releases?.find(r => r.version === liveV(done));
  check(liveV(done) > v1 && Boolean(v2?.verification) && !done.updating && done.releases.find(r => r.version === v1)?.status === 'superseded',
    `${label}: the update goes live as a new version only after deploy and verify; v${v1} is replaced`);
  await shot('updated');
}

/**
 * M40 (v34 journeys 14, 15, 16, 35): the client's other answers, recorded by the agency on three fresh projects.
 * Waiting (closing the question records nothing) → on hold (Home) → partial approval (a new approved version);
 * requested changes → cancelling the revision changes nothing; rejected → delete with confirmation, the client stays.
 */
export async function decisions({ page, label, BASE, check, run }) {
  const { read, until, primary, advance, dialog } = helpers(page, BASE);
  const make = async name => {
    const r = await page.request.post(BASE + '/api/projects', { headers: { 'x-requested-with': 'agentkit' }, data: { client: { name, website: '' }, templateId: 'operations-desk' } });
    return (await r.json()).projectId;
  };
  /** Discovery → Economics → proposal v1 shared, with the decision question open. */
  const share = async id => {
    await page.goto(BASE + '/projects/' + id + '/discover/client');
    await advance(async () => /\/sell\/economics/.test(page.url()));
    await advance(dialog);
    return until(id, p => Boolean(p.proposals?.[0]?.sharedAt));
  };
  const reopen = async () => { await primary().click(); await page.locator('dialog[open]').first().waitFor({ timeout: 10_000 }); };
  const home = async () => { await page.goto(BASE + '/home'); await page.locator('main h1').first().waitFor(); return page.locator('main').innerText(); };

  // 14 + 16: waiting, on hold, then a partial approval.
  const holdName = `Hold E2E ${label} ${run}`;
  const a = await make(holdName);
  check(await share(a), `${label}: decisions: proposal v1 shared`);
  await page.keyboard.press('Escape');
  check(!(await dialog()) && await until(a, p => p.proposals[0].decision?.status === 'awaiting'), `${label}: closing the question records nothing (still awaiting)`);
  const waiting = await home();
  check(/Waiting on clients/.test(waiting) && waiting.includes(holdName), `${label}: Home lists the project under Waiting on clients`);
  await page.goto(BASE + '/projects/' + a + '/sell/approval');
  await reopen();
  await page.getByRole('button', { name: /Rejected/ }).click();
  await page.getByLabel(/Why\?/).fill('No budget until the new financial year');
  await page.getByRole('button', { name: /Put on hold/ }).click();
  check(await until(a, p => p.proposals[0].decision?.status === 'declined' && !p.archived), `${label}: on hold is stored as declined, not archived`);
  const held = await home();
  check(/On hold/.test(held) && held.includes(holdName), `${label}: Home lists the project under On hold`);
  await page.goto(BASE + '/projects/' + a + '/sell/approval');
  await reopen();
  await page.getByRole('button', { name: /Only part of it\?/ }).click();
  const optional = page.locator('dialog[open] .partial-item ul input[type=checkbox]:not([disabled]):checked').first();
  const dropped = await optional.count() ? await optional.evaluate(el => el.closest('label').textContent.trim()) : '';
  if (dropped) await optional.uncheck();
  await page.getByRole('button', { name: /Confirm what was approved/ }).click();
  await page.waitForURL(/\/deliver\/setup/, { timeout: 20_000 });
  check(await until(a, p => p.proposals?.length === 2 && p.proposals[0].decision?.status === 'partial' && p.proposals[1].decision?.status === 'approved' && p.agreement?.proposal === 2),
    `${label}: partial approval keeps v1 as “approved in part” and makes v2 the approved version${dropped ? ' (without ' + dropped + ')' : ''}`);

  // 35: requested changes, then cancelling the revision changes nothing.
  const b = await make(`Revise E2E ${label} ${run}`);
  check(await share(b), `${label}: decisions: a second proposal shared`);
  await page.getByRole('button', { name: /Requested changes/ }).click();
  await page.waitForURL(/sell\/revision/, { timeout: 15_000 });
  await page.locator('textarea').first().fill('Add a weekly report.');
  await page.getByRole('button', { name: /^Cancel$/ }).click();
  await page.waitForURL(/sell\/approval/, { timeout: 15_000 });
  check(await until(b, p => !p.revision && !(p.revisions?.length) && p.proposals.length === 1), `${label}: cancelling the revision discards the draft and changes nothing`);

  // 15: rejected → delete with confirmation; only that project goes.
  const c = await make(`Delete E2E ${label} ${run}`);
  check(await share(c), `${label}: decisions: a third proposal shared`);
  const clientId = (await read(c)).clientId;
  await page.getByRole('button', { name: /Rejected/ }).click();
  await page.locator('dialog[open]').getByRole('button', { name: /Delete project/ }).first().click();
  await page.locator('dialog.dc30-delete').getByRole('button', { name: /Delete project/ }).click();
  await page.waitForURL(new RegExp('/clients/' + clientId), { timeout: 20_000 });
  const after = (await (await page.request.get(BASE + '/api/workspace')).json()).workspace;
  check(!after.projects.some(p => p.id === c) && after.clients.some(x => x.id === clientId) && after.projects.some(p => p.id === a), `${label}: deleting removes only that project; the client and other projects stay`);
}
