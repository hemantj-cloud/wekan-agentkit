/*
 * End-to-end onboarding run against the local stack (frontend :5180 → backend :3100 → Neon agentkit DB).
 * Usage: BASE=http://localhost:5180 SITE=stripe.com node tests/e2e.mjs
 * Optional: SESSION_COOKIE=<wk_sid value> to finish the save step as a signed-in user.
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { answerQuestions } from './workspace.e2e.mjs';
const SIGNIN = process.env.E2E_SIGNIN === '1';
let signedInSid;

const BASE = process.env.BASE ?? 'http://localhost:5180';
const SITE = process.env.SITE ?? 'stripe.com';
const OUT = process.env.OUT ?? 'test-results';
mkdirSync(OUT, { recursive: true });
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const failures = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures.push(what); };

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}

/** E2E_VIEWPORTS=mobile (or desktop) runs one viewport only. */
const VIEWPORTS = [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]].filter(([l]) => !process.env.E2E_VIEWPORTS || process.env.E2E_VIEWPORTS.split(',').includes(l));
for (const [label, viewport] of VIEWPORTS) {
  // A fresh browser per viewport: long runs against Vercel from one browser intermittently hit net::ERR_TIMED_OUT.
  const own = await chromium.launch({ executablePath: chrome, headless: true });
  const context = await own.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.goto(BASE + '/');
  await page.getByLabel('Client name').fill('Test Client ' + label);
  await page.getByLabel('Client website').fill(SITE);
  check(!(await page.content()).includes('Fill demo data'), label + ': no Fill demo data on the client step');
  await page.screenshot({ path: `${OUT}/${label}-01-client.png` });
  await page.getByRole('button', { name: /Find opportunities/ }).click();
  await page.waitForURL(/\/start\/reading/);
  await page.screenshot({ path: `${OUT}/${label}-02-reading.png` });
  await page.waitForURL(/\/start\/questions/, { timeout: 60_000 }).catch(async () => {
    // A failed read offers questions instead.
    await page.getByRole('button', { name: /Answer a few questions/ }).click();
  });
  await page.waitForURL(/\/start\/questions/);
  check(!(await overflow(page)), label + ': questions has no horizontal overflow');
  await page.screenshot({ path: `${OUT}/${label}-03-questions.png` });

  await answerQuestions(page);
  await page.waitForURL(/\/start\/extra/, { timeout: 30_000 }).catch(async e => {
    await page.screenshot({ path: `${OUT}/${label}-FAIL-questions.png`, fullPage: true });
    console.log('DEBUG questions page:', page.url(), JSON.stringify((await page.locator('body').innerText()).slice(0, 600)));
    throw e;
  });
  await page.getByRole('textbox').first().fill('They miss calls when the team is busy.');
  await page.screenshot({ path: `${OUT}/${label}-04-extra.png` });
  await page.locator('.step-dock').getByRole('button', { name: /See opportunities/ }).click();
  await page.waitForURL(/\/start\/opportunities/);
  await page.waitForTimeout(3000);
  check(!(await overflow(page)), label + ': opportunities has no horizontal overflow');
  await page.screenshot({ path: `${OUT}/${label}-05-opportunities.png`, fullPage: true });

  // Refresh keeps progress (server-side draft). One retry on a network error (seen intermittently from this machine to Vercel).
  await page.reload({ timeout: 45_000 }).catch(e => { if (!/ERR_|Timeout/.test(e.message)) throw e; console.log('note: reload retried after', e.message.split('\n')[0]); return page.reload({ timeout: 45_000 }); });
  await page.waitForURL(/\/start\/opportunities/);
  check(true, label + ': refresh stays on opportunities');

  // Pick the first solution and continue to preview → economics → save.
  // The visible primary action: the dock when it's shown, otherwise the in-page CTA (a tucked dock is inert).
  const primary = page.locator('.step-dock:not(.tucked) button.btn-primary, main button.btn-primary:visible');
  for (let i = 0; i < 8 && !/\/start\/save/.test(page.url()); i++) {
    await primary.last().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  check(/\/start\/save/.test(page.url()), label + ': reached the save step (' + page.url() + ')');
  await page.screenshot({ path: `${OUT}/${label}-06-save.png` });
  await page.getByRole('button', { name: /Continue building and selling/ }).click();
  await page.waitForTimeout(500);
  const g = page.getByRole('button', { name: /Continue with Google/ });
  check(await g.isVisible(), label + ': save asks for Google sign-in');
  await page.screenshot({ path: `${OUT}/${label}-07-signin.png` });
  if (SIGNIN && label === 'desktop') {
    const sid = (await context.cookies()).find(c => c.name === 'wk_sid')?.value;
    // Start from an empty test user: an earlier E2E_KEEP=1 run leaves its workspace behind, and reusing it breaks the solution steps.
    execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', '--cleanup'], { cwd: '../backend' });
    execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', sid], { cwd: '../backend' });
    await page.goto(BASE + '/start/save');
    // The save dialog may already be open (it resumes after sign-in); open it only if it isn't.
    const agency = page.getByLabel('Agency name');
    await agency.waitFor({ timeout: 5000 }).catch(async () => { await page.getByRole('button', { name: /Continue building and selling/ }).click(); });
    await agency.fill('E2E Studio');
    await page.getByRole('button', { name: /Create my workspace/ }).click();
    await page.waitForURL(/\/(home|solutions)/, { timeout: 30_000 }).catch(() => {});
    await page.waitForFunction(() => /Test Client desktop/.test(document.body.innerText), null, { timeout: 30_000 }).catch(() => {});
    const text = await page.locator('body').innerText();
    check(/E2E Studio/.test(text) && /Test Client desktop/.test(text), 'save: workspace, client and solution loaded from the database');
    await page.screenshot({ path: `${OUT}/${label}-08-home.png` });
    signedInSid = sid;
  }
  check(errors.length === 0, label + ': no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await context.close();
  await own.close();
}

// Honest empty state (M06): a website that can't be read plus “Not sure” answers is no evidence, so nothing is recommended.
for (const [label, viewport] of VIEWPORTS) {
  const own = await chromium.launch({ executablePath: chrome, headless: true });
  const context = await own.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/');
  await page.getByLabel('Client name').fill('Unread Clinic');
  await page.getByLabel('Client website').fill('unread-clinic-e2e.invalid');
  await page.getByRole('button', { name: /Find opportunities/ }).click();
  const failed = page.getByRole('heading', { name: /We couldn’t read unread-clinic-e2e\.invalid/ });
  check(await failed.waitFor({ timeout: 30_000 }).then(() => true).catch(() => false), label + ': unreadable site says so (no guess)');
  await page.screenshot({ path: `${OUT}/${label}-empty-01-unread.png` });
  // The failed-read card can re-render just after it appears (a slow CI runner saw the first click lost): retry.
  for (let i = 0; i < 3 && !/\/start\/questions/.test(page.url()); i++) {
    await page.getByRole('button', { name: /Answer a few questions/ }).click({ timeout: 10_000 }).catch(() => {});
    await page.waitForURL(/\/start\/questions/, { timeout: 10_000 }).catch(() => {});
  }
  await page.waitForURL(/\/start\/questions/, { timeout: 5_000 });
  await answerQuestions(page, '.unsure');
  await page.waitForURL(/\/start\/extra/, { timeout: 30_000 });
  await page.locator('.step-dock').getByRole('button', { name: /See opportunities/ }).click();
  await page.waitForURL(/\/start\/opportunities/);
  const title = page.locator('h1.opp-title');
  await title.waitFor({ timeout: 15_000 });
  const heading = await title.innerText();
  const text = await page.locator('main').innerText();
  check(/The closest fits for Unread Clinic/.test(heading) && !/We found/.test(heading), label + ': no recommendation, only “closest fits” (' + heading.replace(/\s+/g, ' ') + ')');
  check(/Nothing points clearly to one solution yet/.test(text), label + ': empty state asks to confirm the need');
  check(/We couldn’t read the website, so nothing here is observed/.test(text), label + ': no observed evidence is claimed');
  check(/haven’t found strong evidence/.test(text), label + ': the selected option carries the no-evidence caution');
  check(!(await overflow(page)), label + ': empty state has no horizontal overflow');
  await page.screenshot({ path: `${OUT}/${label}-empty-02-opportunities.png`, fullPage: true });
  check(errors.length === 0, label + ': empty state has no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await context.close();
  await own.close();
}

// Signed out, the workspace is not reachable.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/home');
  await page.waitForTimeout(1500);
  check(!/\/home/.test(page.url()), 'guard: signed-out /home redirects away (' + page.url() + ')');
  await page.close();
}

// Workspace screens, signed in as the founder who just saved (local only: production sign-in needs real Google).
if (signedInSid) {
  try {
    for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
      const context = await browser.newContext({ viewport });
      await context.addCookies([{ name: 'wk_sid', value: signedInSid, url: BASE }]);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
      const ws = await import('./workspace.e2e.mjs');
      await ws.run({ page, label, BASE, OUT, check, overflow, SITE, signin: sid => execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', sid], { cwd: '../backend' }) });
      check(errors.length === 0, label + ': workspace has no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
      await context.close();
    }
  } finally {
    if (process.env.E2E_KEEP === '1') console.log('kept signed-in session for tests/shots.mjs: SID=' + signedInSid);
    else execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', '--cleanup'], { cwd: '../backend' });
  }
}

// Share page: public, no economics.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/share/leads?n=Corner%20Bakery&h=cornerbakery.com&k=general');
  await page.waitForTimeout(1500);
  const text = await page.locator('body').innerText();
  check(/Interactive demo for Corner Bakery/.test(text), 'share: shows the client name');
  check(!/margin|profit|hourly rate|per hour|setup price/i.test(text), 'share: no economics on the client-facing page');
  await page.screenshot({ path: `${OUT}/share.png` });
  await page.goto(BASE + '/share/nope');
  check(await page.getByText(/isn’t valid/).waitFor({ timeout: 15_000 }).then(() => true).catch(() => false), 'share: invalid template message');
}

await browser.close();
if (failures.length) { console.error('\n' + failures.length + ' check(s) failed'); process.exit(1); }
console.log('\nall checks passed');
