import { createRequire } from 'node:module';
/*
 * End-to-end onboarding run against the local stack (frontend :5180 → backend :3100 → Neon agentkit DB).
 * Usage: BASE=http://localhost:5180 SITE=stripe.com node tests/e2e.mjs
 * Optional: SESSION_COOKIE=<wk_sid value> to finish the save step as a signed-in user.
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { walk, signUpGate } from './onboarding.e2e.mjs';
const SIGNIN = process.env.E2E_SIGNIN === '1';
let signedInSid;
let savedClient = 'Stripe';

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
const VIEWPORTS = [['desktop', { width: 1440, height: 900 }], ['compact', { width: 1280, height: 720 }], ['mobile', { width: 390, height: 844 }]].filter(([l]) => !process.env.E2E_VIEWPORTS || process.env.E2E_VIEWPORTS.split(',').includes(l));
for (const [label, viewport] of VIEWPORTS) {
  // A fresh browser per viewport: long runs against Vercel from one browser intermittently hit net::ERR_TIMED_OUT.
  const own = await chromium.launch({ executablePath: chrome, headless: true });
  const context = await own.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.goto(BASE + '/');
  check(/Sell AI solutions to your clients/.test(await page.locator('h1').innerText()), label + ': v34 start screen');
  const shot = async name => {
    await page.screenshot({ path: `${OUT}/${label}-${name}.png` });
    if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
    const issues = await page.evaluate(async () => (await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => [v.id, v.nodes.map(n => n.target)]));
    check(!issues.length && !(await overflow(page)), label + ' ' + name + ' axe and overflow ' + JSON.stringify(issues));
  };
  await shot('01-client');
  await walk(page, { at: '/start', check, label, site: SITE, shot: n => shot('0' + n) });
  check(!(await overflow(page)), label + ': the idea page has no horizontal overflow');
  await signUpGate(page, { check, label, shot: n => shot('07-' + n) });
  check(!/\b(sign[ -]?(in|up)|register)\b/i.test(await page.locator('main').innerText()), label + ': the idea page never says sign in, sign up or register');
  // Refresh keeps progress (server-side draft). One retry on a network error (seen intermittently from this machine to Vercel).
  await page.reload({ timeout: 45_000 }).catch(e => { if (!/ERR_|Timeout/.test(e.message)) throw e; return page.reload({ timeout: 45_000 }); });
  await page.waitForURL(/\/start\/opportunities/);
  check(await page.locator('.lp-hero h1').waitFor({ timeout: 15_000 }).then(() => true, () => false), label + ': refresh stays on the idea');
  check(await page.locator('.lp-locked').count() === 1, label + ': signed out, More on this idea is locked');
  if (SIGNIN && label === 'desktop') {
    const sid = (await context.cookies()).find(c => c.name === 'wk_sid')?.value;
    // Start from an empty test user: an earlier E2E_KEEP=1 run leaves its workspace behind, and reusing it breaks the solution steps.
    execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', '--cleanup'], { cwd: '../backend' });
    execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', sid], { cwd: '../backend' });
    // Back from Google: the same idea, unlocked; Continue keeps it and opens the project, with nothing asked.
    await page.goto(BASE + '/start/opportunities');
    check(await page.locator('.lp-open').waitFor({ timeout: 15_000 }).then(() => true, () => false) && await page.locator('.lp-locked').count() === 0, 'save: signed in, the same idea opens unlocked');
    await page.locator('.lp-float').getByRole('button', { name: /^Continue with this idea/ }).click();
    const opened = await page.waitForURL(/\/projects\/[^/]+\/idea/, { timeout: 30_000 }).then(() => true).catch(() => false);
    check(opened, 'save: Path A opens the project at Idea (' + page.url() + ')');
    await page.waitForTimeout(1500);
    // A project has no sidebar (its bar replaces it), so the agency name is read on Home.
    const saved = await page.request.get(BASE + '/api/workspace').then(r => r.json()).catch(() => ({}));
    await page.goto(BASE + '/home');
    const label = await page.locator('a.ws-name').getAttribute('title', { timeout: 15_000 }).catch(() => '') || await page.locator('a.ws-name').innerText().catch(() => '');
    check(saved.workspace?.name === 'E2E Founder' && /E2E Founder/.test(label ?? ''), 'save: the workspace is named from the Google account');
    savedClient = await page.evaluate(() => fetch('/api/workspace').then(r => r.json()).then(b => b.workspace.clients[0]?.name)) ?? savedClient;
    console.log('note: saved client is ' + savedClient);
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
  await page.getByLabel(/Enter your client’s website/).fill('unread-clinic-e2e.invalid');
  await page.getByRole('button', { name: /See what we find/ }).click();
  const failed = page.getByRole('heading', { name: /We couldn’t read unread-clinic-e2e\.invalid/ });
  check(await failed.waitFor({ timeout: 30_000 }).then(() => true).catch(() => false), label + ': unreadable site says so (no guess)');
  await page.screenshot({ path: `${OUT}/${label}-empty-01-unread.png` });
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForURL(/\/start\/extra/, { timeout: 30_000 });
  check(/We couldn’t read unread-clinic-e2e\.invalid/.test(await page.locator('main h1').innerText()), label + ': understanding asks what to know instead of inventing findings');
  check(await page.getByRole('button', { name: 'Retry website read' }).isVisible() && await page.locator('.lp-point').count() === 0, label + ': missing evidence prompts a retry');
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

// v34 journey 12: going offline is announced, and coming back online clears it.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE + '/');
  await page.getByLabel(/Enter your client’s website/).waitFor({ timeout: 30_000 });
  await context.setOffline(true);
  const banner = page.getByRole('status').filter({ hasText: /You’re offline/ });
  check(await banner.waitFor({ timeout: 5000 }).then(() => true, () => false), 'offline: the offline state is announced');
  await context.setOffline(false);
  check(await banner.waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false), 'offline: the notice goes when the connection is back');
  await context.close();
}

// Workspace screens, signed in as the founder who just saved (local only: production sign-in needs real Google).
if (signedInSid) {
  try {
    for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['compact', { width: 1280, height: 720 }], ['mobile', { width: 390, height: 844 }]]) {
      const context = await browser.newContext({ viewport });
      await context.addCookies([{ name: 'wk_sid', value: signedInSid, url: BASE }]);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
      const ws = await import('./workspace.e2e.mjs');
      await ws.run({ page, label, BASE, OUT, check, overflow, SITE, client: savedClient, signin: sid => execFileSync('npx', ['tsx', '--env-file=.env', 'scripts/e2e-signin.ts', sid], { cwd: '../backend' }) });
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
  await page.goto(BASE + '/share/operations-desk?n=Corner%20Bakery&h=cornerbakery.com&k=general');
  await page.waitForTimeout(1500);
  const text = await page.locator('body').innerText();
  check(/Interactive demo for Corner Bakery/.test(text), 'share: shows the client name');
  check(!/margin|profit|hourly rate|per hour|setup price/i.test(text), 'share: no economics on the client-facing page');
  await page.screenshot({ path: `${OUT}/share.png` });
  // A link shared before Phase 2b names a retired template; it opens that template's replacement.
  await page.goto(BASE + '/share/leads?n=Corner%20Bakery&h=cornerbakery.com&k=general');
  check(await page.getByText(/Interactive demo for Corner Bakery/).waitFor({ timeout: 15_000 }).then(() => true).catch(() => false), 'share: a pre-Phase 2b link still opens');
  await page.goto(BASE + '/share/nope');
  check(await page.getByText(/isn’t valid/).waitFor({ timeout: 15_000 }).then(() => true).catch(() => false), 'share: invalid template message');
}

await browser.close();
if (failures.length) { console.error('\n' + failures.length + ' check(s) failed'); process.exit(1); }
console.log('\nall checks passed');
