/**
 * Onboarding in AI_MODE=full (D32), against a local stack whose API runs with a model and AI_MODE=full:
 * website → AI findings → What we understand in the model's words → ideas ordered by AI → the idea page in the model's words.
 * Checks at 1440×900 and 390×844: labels, no horizontal overflow, axe WCAG 2.2 AA on the idea page.
 *
 *   SITE=client-site.example BASE=http://localhost:5190 node tests/ai-onboarding.mjs
 *   NOTE='…' adds an agency note with the composer first (more evidence, so more than one idea to order).
 *
 * SITE is required (no real company is named in the repo). Screenshots go to OUT (default /tmp/ai-onboarding).
 * Exits 1 when a check fails. AI parts the model declined (fallback) are reported, not failed: the rule-based screen is correct then.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BASE = process.env.BASE ?? 'http://localhost:5180';
const SITE = process.env.SITE;
const OUT = process.env.OUT ?? '/tmp/ai-onboarding';
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!SITE) { console.error('Set SITE=<client website>'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

let failed = 0;
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) failed++; };
const note = what => console.log('· ' + what);

const mode = await (await fetch(BASE + '/api/ai/mode')).json();
check(mode.mode === 'full' && mode.model, `API in full mode with a model (${JSON.stringify(mode)})`);

const browser = await chromium.launch({ executablePath: chrome, headless: true });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const tag = w + 'x' + h;
  const page = await browser.newPage({ viewport: { width: w, height: h }, bypassCSP: true });
  const ai = [];
  page.on('response', async r => { if (/\/api\/onboarding\/(ai\/|site-read)/.test(r.url()) && r.request().method() === 'POST') ai.push({ url: r.url().replace(/.*\/api/, ''), status: r.status(), body: await r.json().catch(() => null) }); });
  await page.goto(BASE + '/?new');
  await page.getByPlaceholder('Enter your client’s website').fill(SITE);
  await page.getByRole('button', { name: /See what we find/ }).click();
  await page.waitForURL(/\/start\/extra/, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-1-understanding.png` });
  const read = ai.find(x => x.url.includes('site-read'))?.body?.site;
  if (read?.status !== 'read') note('homepage not read: ' + (read?.error ?? 'unknown'));
  else if (read.findings?.length) check(await page.getByText(/summarised by AI/i).count() > 0, `${tag}: ${read.findings.length} AI findings, labelled`);
  else note(`${tag}: no AI findings (model fell back); rule-based findings shown`);
  const understanding = ai.find(x => x.url.endsWith('/ai/understanding'));
  if (understanding?.body?.source === 'model') check(await page.locator('.lp-point').count() === understanding.body.points.length && await page.getByText(/Summarised by AI/).count() > 0,
    `${tag}: ${understanding.body.points.length} point(s) written by AI before the page opened, labelled`);
  else note(`${tag}: points not written by AI (${understanding ? understanding.body?.reason : 'not asked'}); the findings shown as points`);

  if (process.env.NOTE) {
    await page.getByRole('button', { name: /^Something’s off\?/ }).click();
    await page.getByRole('textbox', { name: 'Know something the website doesn’t say?' }).fill(process.env.NOTE);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.lp-know-foot .btn-primary')?.disabled, null, { timeout: 30_000 }).catch(() => {});
  }
  await page.locator('.lp-know-foot .btn-primary').click();
  await page.waitForURL(/\/start\/opportunities/);
  await page.waitForResponse(r => r.url().includes('/api/onboarding/ai/idea'), { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  const ranking = ai.find(x => x.url.endsWith('/ai/ranking'));
  const headline = await page.locator('.lp-hero h1').innerText();
  if (!ranking) note(`${tag}: no ranking call (fewer than two evidence-backed options)`);
  else if (ranking.body?.source === 'model') check(await page.getByText('Ordered by AI from the evidence').isVisible(), `${tag}: ideas ordered by AI (${ranking.body.order.join(' > ')}), labelled`);
  else note(`${tag}: ranking fell back (${ranking.body?.reason}); evidence order shown`);
  const idea = ai.filter(x => x.url.endsWith('/ai/idea')).at(-1);
  if (idea?.body?.source === 'model') check(headline === idea.body.copy.headline && await page.getByText(/^Written by AI from /).isVisible(), `${tag}: the idea in the model’s words, labelled: “${headline}”`);
  else note(`${tag}: idea copy not written by AI (${idea ? idea.body?.reason : 'not asked'}); the template’s copy shown: “${headline}”`);
  await page.screenshot({ path: `${OUT}/${tag}-2-idea.png`, fullPage: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `${tag}: no horizontal overflow (${overflow}px)`);
  await page.addScriptTag({ content: axe });
  const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ' (' + v.nodes.length + ')'));
  check(violations.length === 0, `${tag}: axe clean${violations.length ? ': ' + violations.join(', ') : ''}`);
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} check(s) failed` : 'All checks passed', '· screenshots in', OUT);
process.exit(failed ? 1 : 0);
