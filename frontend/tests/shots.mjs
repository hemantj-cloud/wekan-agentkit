/*
 * Screenshots of signed-in routes at 1440×900 and 390×844, with an overflow check. Local helper for visual review.
 * Usage: SID=<wk_sid from `E2E_SIGNIN=1 E2E_KEEP=1 node tests/e2e.mjs`> node tests/shots.mjs /home /clients …
 *        SID=… node tests/shots.mjs --all     every route of the signed-in workspace (exits 1 on horizontal overflow)
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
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
const routes = process.argv[2] === '--all' ? await allRoutes() : process.argv.slice(2);
let overflowed = 0;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  if (process.env.SID) await context.addCookies([{ name: 'wk_sid', value: process.env.SID, url: BASE }]);
  const page = await context.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message));
  for (const route of routes) {
    await page.goto(BASE + route);
    await page.waitForTimeout(300);
    await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]'), null, { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const name = route.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'root';
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
    if (over) overflowed++;
    console.log(`${label} ${route} → ${page.url().replace(BASE, '')}${over ? ' OVERFLOW' : ''}`);
  }
  await context.close();
}
await browser.close();
console.log(routes.length * 2 + ' screenshots in ' + OUT + (overflowed ? ', ' + overflowed + ' with horizontal overflow' : ', no horizontal overflow'));
if (overflowed) process.exit(1);
