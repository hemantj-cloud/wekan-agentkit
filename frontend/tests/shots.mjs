/*
 * Screenshots of signed-in routes at 1440×900 and 390×844, with an overflow check. Local helper for visual review.
 * Usage: SID=<wk_sid from `E2E_SIGNIN=1 E2E_KEEP=1 node tests/e2e.mjs`> node tests/shots.mjs /home /clients …
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:5180';
const OUT = process.env.OUT ?? 'test-results/shots';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  if (process.env.SID) await context.addCookies([{ name: 'wk_sid', value: process.env.SID, url: BASE }]);
  const page = await context.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message));
  for (const route of process.argv.slice(2)) {
    await page.goto(BASE + route);
    await page.waitForTimeout(300);
    await page.waitForFunction(() => !document.querySelector('main [aria-busy=true], main[aria-busy=true]'), null, { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const name = route.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'root';
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
    console.log(`${label} ${route} → ${page.url().replace(BASE, '')}${over ? ' OVERFLOW' : ''}`);
  }
  await context.close();
}
await browser.close();
