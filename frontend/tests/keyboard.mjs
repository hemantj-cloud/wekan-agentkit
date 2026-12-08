/*
 * Keyboard-only pass (M17 B7): onboarding → solution deploy → billing using only Tab, Shift+Tab, Enter, Space and Escape.
 * Every focus stop must show a visible focus indicator, and each step's primary action must be reachable and work.
 * Usage: SID=<wk_sid from `E2E_SIGNIN=1 E2E_KEEP=1 node tests/e2e.mjs`> node tests/keyboard.mjs   (desktop viewport)
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:5180';
const OUT = process.env.OUT ?? 'test-results/keyboard';
mkdirSync(OUT, { recursive: true });
const failures = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures.push(what); };

/** What has focus, and whether it shows an indicator (outline or box-shadow) under :focus-visible. */
const focused = page => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  const shows = st => (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0) || (st.boxShadow && st.boxShadow !== 'none');
  // A borderless field inside a styled box (e.g. “$ [   ]”) shows focus on the box via :focus-within; count that, and only that.
  const p = el.parentElement;
  const boxRing = el.matches('input, textarea, select') && p && p.matches(':focus-within') && shows(getComputedStyle(p))
    && (() => { const was = getComputedStyle(p).boxShadow + getComputedStyle(p).outlineStyle; el.blur(); const now = getComputedStyle(p).boxShadow + getComputedStyle(p).outlineStyle; el.focus(); return was !== now; })();
  const ring = shows(s) || boxRing;
  const name = (el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
  // tabindex=-1 targets (headings that route focus lands on) aren't controls; WCAG 2.4.7 covers operable components.
  return { name, tag: el.tagName.toLowerCase(), cls: el.className?.toString?.() ?? '', ring: ring || el.getAttribute('tabindex') === '-1', primary: el.classList.contains('btn-primary'), disabled: el.disabled === true };
});

const missingRing = new Set();
/** Presses Tab until the focused element matches; records stops without a focus indicator. */
async function tabTo(page, match, max = 120, where = '') {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    if (!f) continue;
    if (!f.ring) missingRing.add(where + ': ' + f.tag + '.' + f.cls.split(' ')[0] + ' “' + f.name + '”');
    if (match(f)) return f;
  }
  return null;
}
const byName = re => f => re.test(f.name);
/** Waits until the page has loaded its data (no aria-busy left in main), instead of a fixed pause: API latency varies. */
const settle = async page => {
  await page.waitForTimeout(300);
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('main[aria-busy=true], main [aria-busy=true], .page-loading'), null, { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(300);
};
const primary = f => f.primary && !f.disabled;

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const viewport = { width: 1440, height: 900 };

// 1. Onboarding, signed out.
{
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto(BASE + '/');
  await page.getByLabel('Client name').waitFor({ timeout: 30_000 });
  await settle(page);
  // On load the page moves focus to its heading (for screen readers), so the skip link sits just before it: Shift+Tab reaches it.
  let skip = null;
  for (let i = 0; i < 4 && !skip; i++) { await page.keyboard.press('Shift+Tab'); const f = await focused(page); if (f && /Skip to content/.test(f.name)) skip = f; }
  check(Boolean(skip), 'skip link comes before the page content (Shift+Tab from the focused heading)');
  await page.keyboard.press('Enter');
  check(await page.evaluate(() => document.activeElement?.id === 'main'), 'skip link moves focus to main');
  check(Boolean(await tabTo(page, f => f.tag === 'input' && /Client name/i.test(f.name), 20, 'client')), 'client name field reachable');
  await page.keyboard.type('Keyboard Clinic');
  await page.keyboard.press('Tab');
  await page.keyboard.type('keyboard-clinic-e2e.invalid');
  await page.keyboard.press('Enter');
  const answer = page.getByRole('button', { name: /Answer a few questions/ });
  await answer.waitFor({ timeout: 30_000 });
  check(Boolean(await tabTo(page, byName(/Answer a few questions/), 40, 'reading')), 'failed read: “Answer a few questions” reachable');
  await page.keyboard.press('Enter');
  await page.waitForURL(/questions/);
  // Each question: Tab to “Not sure”, Space to choose, then Tab to the step's Continue (if it doesn't advance by itself).
  for (let i = 0; i < 6 && /questions/.test(page.url()); i++) {
    await page.waitForTimeout(400);
    const before = await page.locator('main h1').first().innerText().catch(() => '');
    const pick = await tabTo(page, byName(/^Not sure/), 40, 'questions');
    if (!pick) break;
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    const moved = !/questions/.test(page.url()) || (await page.locator('main h1').first().innerText().catch(() => '')) !== before;
    if (!moved && await tabTo(page, f => /Continue/.test(f.name) && !f.disabled, 40, 'questions')) await page.keyboard.press('Enter');
    await page.waitForFunction(prev => !/questions/.test(location.pathname) || document.querySelector('main h1')?.textContent !== prev, before, { timeout: 10_000 }).catch(() => {});
  }
  check(/\/start\/extra/.test(page.url()), 'questions answered with the keyboard (' + page.url().replace(BASE, '') + ')');
  // Remaining steps: Tab to the visible primary action and press Enter, until the save step.
  for (let i = 0; i < 8 && !/\/start\/save/.test(page.url()); i++) {
    const at = page.url();
    const step = at.replace(BASE, '');
    // Steps like opportunities assemble their content first; wait for the primary action instead of tabbing past it.
    await page.locator('.btn-primary:visible:not([disabled])').first().waitFor({ timeout: 30_000 }).catch(() => {});
    const f = await tabTo(page, primary, 200, step);
    if (!f) { check(false, 'primary action reachable on ' + step); break; }
    await page.keyboard.press('Enter');
    await page.waitForFunction(u => location.href !== u, at, { timeout: 10_000 }).catch(() => {});
    await settle(page);
  }
  check(/\/start\/save/.test(page.url()), 'onboarding reaches the save step by keyboard');
  const cont = await tabTo(page, byName(/Continue building and selling/), 80, 'save');
  check(Boolean(cont), 'save: “Continue building and selling” reachable');
  if (cont) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    const inDialog = await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]')));
    check(inDialog, 'save dialog takes focus');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => !document.querySelector('dialog[open]')), 'Escape closes the dialog');
  }
  await page.screenshot({ path: `${OUT}/onboarding-save.png` });
  await context.close();
}

// 2. Signed in: a solution through Deploy and Verify, then Billing.
if (process.env.SID) {
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: 'wk_sid', value: process.env.SID, url: BASE }]);
  const page = await context.newPage();
  const res = await page.request.get(BASE + '/api/workspace');
  const { workspace } = await res.json();
  // A solution whose current configuration passed its blocking tests (the e2e leaves one), so Deploy really runs.
  const passing = w => w.tests && w.tests.results.every(r => r.passed || !r.critical);
  const work = workspace.work.find(w => passing(w) && w.releases.length) ?? workspace.work.find(passing) ?? workspace.work[0];
  console.log('solution: ' + work.templateId + ' (' + (passing(work) ? 'tests passing' : 'tests not passing') + ', ' + work.releases.length + ' release(s))');
  await page.goto(BASE + '/solutions/' + work.id + '/test');
  await settle(page);
  // Make the current configuration tested (e2e may have left it stale), then follow the primary actions.
  const run = await tabTo(page, f => /^Run tests$|^Run again$|Re-run/.test(f.name) && !f.disabled, 200, 'test');
  if (run) { await page.keyboard.press('Enter'); await page.waitForFunction(() => /checks passed|blocking/.test(document.querySelector('.run-bar')?.textContent ?? ''), null, { timeout: 60_000 }).catch(() => {}); }
  await page.goto(BASE + '/solutions/' + work.id + '/deploy');
  await settle(page);
  const deploy = await tabTo(page, f => /Deploy to|Resume deployment|Retry from|Verify deployment/.test(f.name) && !f.disabled, 200, 'deploy');
  check(Boolean(deploy), 'deploy: the deploy action is reachable (' + (deploy?.name ?? 'none') + ')');
  if (deploy && !/Verify deployment/.test(deploy.name)) {
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /Verify deployment/ }).waitFor({ timeout: 60_000 }).catch(() => {});
  }
  const verify = await tabTo(page, byName(/Verify deployment/), 200, 'deploy');
  check(Boolean(verify), 'deploy: reaches live and “Verify deployment” is reachable');
  if (verify) {
    await page.keyboard.press('Enter');
    await page.waitForURL(/verify/);
    await settle(page);
    const runV = await tabTo(page, f => /Run verification|Verify again|Start monitoring|Promote/.test(f.name) && !f.disabled, 200, 'verify');
    check(Boolean(runV), 'verify: the verification action is reachable');
    if (runV && /Run verification|Verify again/.test(runV.name)) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3000);
    }
  }
  await page.screenshot({ path: `${OUT}/verify.png` });
  // Billing from the sidebar, by keyboard.
  await page.goto(BASE + '/home');
  await settle(page);
  check(Boolean(await tabTo(page, f => f.tag === 'a' && /^Billing$/.test(f.name), 40, 'home')), 'sidebar: Billing reachable');
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/billing/);
  await settle(page);
  check(await page.evaluate(() => document.activeElement?.tagName === 'H1' || Boolean(document.activeElement?.closest('main'))), 'billing: focus moves into the page after navigation');
  // Tab through the whole page once, forwards then back: no trap, every stop has an indicator.
  let stops = 0, last = '';
  for (; stops < 150; stops++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    if (!f) break;
    if (!f.ring) missingRing.add('billing: ' + f.tag + '.' + f.cls.split(' ')[0] + ' “' + f.name + '”');
    if (f.name === last && stops > 3) break;
    last = f.name;
  }
  check(stops < 150, 'billing: Tab runs off the end of the page (no keyboard trap), ' + stops + ' stops');
  await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
  check(Boolean(await focused(page)), 'billing: Shift+Tab returns into the page');
  await page.screenshot({ path: `${OUT}/billing.png` });
  await context.close();
}

await browser.close();
check(missingRing.size === 0, 'every focus stop shows a focus indicator' + (missingRing.size ? ':\n  ' + [...missingRing].slice(0, 20).join('\n  ') : ''));
if (failures.length) { console.error('\n' + failures.length + ' check(s) failed'); process.exit(1); }
console.log('\nall keyboard checks passed');
