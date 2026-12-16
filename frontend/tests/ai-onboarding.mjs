/**
 * Onboarding in AI_MODE=full (D32), against a local stack whose API runs with a model and AI_MODE=full:
 * website → AI findings → opportunities ordered by AI → suggested capabilities (added one at a time).
 * Checks at 1440×900 and 390×844: labels, no horizontal overflow, axe WCAG 2.2 AA on the opportunities step.
 *
 *   SITE=client-site.example BASE=http://localhost:5190 node tests/ai-onboarding.mjs
 *   NOTE='…' adds an agency note in the editor first (more evidence, so more than one option to order).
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
  await page.getByRole('button', { name: /Find opportunities/ }).click();
  await page.waitForURL(/\/start\/extra/, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-1-understanding.png` });
  const read = ai.find(x => x.url.includes('site-read'))?.body?.site;
  if (read?.status !== 'read') note('homepage not read: ' + (read?.error ?? 'unknown'));
  else if (read.findings?.length) check(await page.getByText(/summarised by AI/i).count() > 0, `${tag}: ${read.findings.length} AI findings, labelled`);
  else note(`${tag}: no AI findings (model fell back); rule-based findings shown`);

  if (process.env.NOTE) {
    await page.getByRole('button', { name: 'Edit or add information' }).click();
    await page.getByRole('tab', { name: 'Add information' }).click();
    await page.locator('dialog.ed2 textarea').fill(process.env.NOTE);
    await page.getByRole('button', { name: 'Save changes' }).click();
  }
  await page.locator('.st-know-foot .st-cta').click();
  await page.waitForURL(/\/start\/opportunities/);
  await page.waitForResponse(r => r.url().includes('/api/onboarding/ai/ranking'), { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(3000);
  const ranking = ai.find(x => x.url.endsWith('/ai/ranking'));
  const options = await page.getByRole('radiogroup', { name: 'Opportunities' }).getByRole('radio').allTextContents();
  if (!ranking) note(`${tag}: no ranking call (fewer than two evidence-backed options: ${options.join(', ')})`);
  else if (ranking.body?.source === 'model') check(await page.getByText('Ordered by AI from the evidence').isVisible(), `${tag}: options ordered by AI (${ranking.body.order.join(' > ')}), labelled; picker: ${options.join(' | ')}`);
  else note(`${tag}: ranking fell back (${ranking.body?.reason}); evidence order shown`);

  await page.waitForResponse(r => r.url().includes('/api/onboarding/ai/configuration'), { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  const conf = ai.find(x => x.url.endsWith('/ai/configuration'));
  check(Boolean(conf), `${tag}: capability suggestions asked for (${conf?.body?.source}${conf?.body?.reason ? ', ' + conf.body.reason : ''})`);
  const sugg = page.getByRole('region', { name: /^Worth adding for / });
  if (await sugg.count()) {
    const adds = sugg.getByRole('button', { name: /^Add: / });
    const n = await adds.count();
    const label = await adds.first().getAttribute('aria-label');
    await adds.first().click();
    check(await page.getByRole('button', { name: label }).count() === 0, `${tag}: ${n} capability suggestion(s); "${label}" added on Accept and gone from the list`);
  } else note(`${tag}: no capability to suggest (the defaults already include what the model chose)`);
  await page.screenshot({ path: `${OUT}/${tag}-2-opportunities.png`, fullPage: true });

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
