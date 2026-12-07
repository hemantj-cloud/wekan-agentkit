/*
 * Screenshots of signed-in routes at 1440×900 and 390×844, with an overflow check. Local helper for visual review.
 * Usage: SID=<wk_sid from `E2E_SIGNIN=1 E2E_KEEP=1 node tests/e2e.mjs`> node tests/shots.mjs /home /clients …
 *        SID=… node tests/shots.mjs --all     every route of the signed-in workspace plus the signed-out onboarding steps,
 *                                             with an axe-core WCAG 2.2 A/AA scan of each (exits 1 on overflow or any axe violation)
 *        AXE=0 skips the scan; AXE=1 adds it to a run with explicit routes. The full report is written to OUT/axe.json.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const AXE_PATH = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BASE = process.env.BASE ?? 'http://localhost:5180';
const OUT = process.env.OUT ?? 'test-results/shots';
mkdirSync(OUT, { recursive: true });
/** Every screen, using the real ids of the signed-in workspace. */
async function allRoutes() {
  const res = await fetch(BASE + '/api/workspace', { headers: { cookie: 'wk_sid=' + process.env.SID } });
  if (!res.ok) throw new Error('GET /api/workspace → ' + res.status + ' (is SID signed in with a workspace?)');
  const { workspace } = await res.json();
  const client = workspace.clients[0], work = workspace.work[0];
  return [
    '/home', '/clients', '/clients/add', client && '/clients/' + client.id, '/clients/new', '/templates', '/templates/leads',
    ...(work ? ['economics', 'build', 'test', 'preview', 'deploy', 'verify', 'maintain'].map(s => '/solutions/' + work.id + '/' + s) : []),
    '/billing', client && '/billing/' + client.id, '/account', '/share/leads?n=Corner%20Bakery&h=cornerbakery.com', '/nope',
  ].filter(Boolean);
}
const all = process.argv[2] === '--all';
const routes = all ? await allRoutes() : process.argv.slice(2);
const AXE = process.env.AXE ? process.env.AXE === '1' : all;
let overflowed = 0;
const findings = [];
/** Runs axe on the page as rendered; returns violations as { id, impact, help, targets }. */
async function scan(page, label, route) {
  await page.addScriptTag({ path: AXE_PATH });
  const result = await page.evaluate(tags => window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] }), AXE_TAGS);
  for (const v of result.violations) {
    const f = { viewport: label, route, id: v.id, impact: v.impact, help: v.help, targets: v.nodes.slice(0, 5).map(n => n.target.join(' ')) };
    findings.push(f);
    console.log(`  axe ${v.impact} ${v.id}: ${v.help} → ${f.targets.join(', ')}`);
  }
}
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  if (process.env.SID) await context.addCookies([{ name: 'wk_sid', value: process.env.SID, url: BASE }]);
  const page = await context.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message));
  for (const route of routes) {
    await page.goto(BASE + route);
    await page.waitForTimeout(300);
    // Wait for loading states (aria-busy, or a plain “Loading…” line) so axe scans the rendered page, not a placeholder.
    await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]') && !/^\s*Loading[^\n]*…/m.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 60_000 }).catch(() => console.log('  still loading after 60 s: ' + page.url()));
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const name = route.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'root';
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
    if (over) overflowed++;
    console.log(`${label} ${route} → ${page.url().replace(BASE, '')}${over ? ' OVERFLOW' : ''}`);
    if (AXE) await scan(page, label, route);
  }
  await context.close();
  // The signed-out onboarding steps, walked with a fresh draft: client → reading (a failed read) → questions.
  if (all && AXE) {
    const anon = await browser.newContext({ viewport });
    const p = await anon.newPage();
    await p.goto(BASE + '/');
    await scan(p, label, '/ (signed out)');
    await p.getByLabel('Client name').fill('Axe Check');
    await p.getByLabel('Client website').fill('axe-check.invalid');
    await p.getByRole('button', { name: /Find opportunities/ }).click();
    await p.getByRole('button', { name: /Answer a few questions/ }).waitFor({ timeout: 30_000 });
    await scan(p, label, '/start/reading (failed read)');
    await p.getByRole('button', { name: /Answer a few questions/ }).click();
    await p.waitForURL(/questions/);
    await p.waitForTimeout(500);
    await scan(p, label, '/start/questions');
    await anon.close();
  }
}
await browser.close();
console.log(routes.length * 2 + ' screenshots in ' + OUT + (overflowed ? ', ' + overflowed + ' with horizontal overflow' : ', no horizontal overflow'));
if (AXE) {
  writeFileSync(OUT + '/axe.json', JSON.stringify(findings, null, 2));
  console.log(findings.length ? findings.length + ' axe violation(s), see ' + OUT + '/axe.json' : 'axe: no WCAG 2.2 A/AA violations');
}
if (overflowed || findings.length) process.exit(1);
