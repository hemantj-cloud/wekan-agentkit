// @ts-nocheck
/**
 * v34's domain suite (wekan-ai-studios tests/domain.test.mjs at 4a03724), ported in M32. Changes from v34:
 * - Sample data stays out of production code (migration rules §2): the prepared Harbourline Health and Lakeshore Medical Supply scenarios are
 *   replaced by the fictional, test-only `insurerRead()` and `supplierRead()` (Harbourline Health, Lakeshore Medical Supply);
 *   v34's sample prompts, discovery notes, `demoAnswers` and `applySampleSetup` are test fixtures (`./fixtures`).
 * - Not ported, because what they test isn't in agentkit: the demo workspace and its seeded sales record, the v7 migration,
 *   the prepared-scenario catalogue (Harbourline Health, Lakeshore Medical Supply, IKEA) and its labelled prepared reads. The two site-reader tests
 *   (private addresses, extraction) are covered by the backend's own reader tests (backend/test/siteReader.test.ts).
 * - Onboarding still runs the v18 stages until M35, so the v34 stage mapping is tested through `normalizeDraftV34` and
 *   `v34DraftStages`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';
import {
  awaitingProject, demoAnswers, fictionalSites, fixtureRead, insurerRead, sampleExtra, sampleMessages, sampleMessagesFor, sampleQuestionsFor,
  sampleAdvisorQuestions, sandboxSetup, supplierFacts, testWorkspace,
} from './fixtures';

const t = id => k.templateById(id);
const allCaps = tpl => tpl.capabilities.map(c => c.id);
const facts = (over = {}) => ({ name: 'Client', website: '', told: [], note: '', ...over });

/* Catalogue */

test('catalogue has exactly the seven named templates with complete definitions', () => {
  assert.deepEqual(k.templates.map(x => x.name), [
    'Knowledge & Action Assistant', 'Lead Qualification & Booking Desk', 'Follow-up & Reactivation Engine', 'Onboarding & Documentation Desk',
    'Business Briefing Assistant', 'Request & Approval Desk', 'Shopify ChatGPT Shopping App',
  ]);
  for (const tpl of k.templates) {
    assert.ok(tpl.buyer && tpl.problem && tpl.outcome && tpl.howItRuns, tpl.id);
    assert.ok(tpl.capabilities.some(c => c.core), tpl.id + ' has a core capability');
    assert.ok(tpl.prerequisites.length && tpl.limitations.length && tpl.build.length && tpl.maintenance.length, tpl.id);
    for (const c of tpl.capabilities) {
      assert.ok(c.test, `${tpl.id}.${c.id} has a test expectation`);
      if (c.needs) assert.ok(tpl.integrations.some(i => i.id === c.needs), `${tpl.id}.${c.id} needs a defined integration`);
    }
    assert.ok(tpl.value.monthly(k.defaultValue(tpl)) > 0, tpl.id + ' value model');
    assert.ok(k.hasScript(tpl.id), tpl.id + ' has a demo script');
  }
});

test('no user-facing catalogue text carries platform branding', () => {
  const text = JSON.stringify(k.templates, (key, v) => typeof v === 'function' ? undefined : v);
  assert.doesNotMatch(text, /nitro/i);
});

/* Economics */

test('suggested prices meet the target margins and margin is profit over price', () => {
  for (const tpl of k.templates) {
    const r = k.economics(tpl, k.defaultCapabilities(tpl), k.defaultEstimate(tpl));
    assert.ok(r.setupMargin >= 50 - 1e-9, tpl.id + ' setup margin');
    assert.ok(r.monthlyMargin >= 60 - 1e-9, tpl.id + ' monthly margin');
    assert.equal(Math.round(r.monthlyMargin * 1e6), Math.round((r.monthlyPrice - r.monthlyCost) / r.monthlyPrice * 100 * 1e6));
    assert.equal(r.yearOne, r.setupProfit + 12 * r.monthlyProfit);
  }
});

test('zero price has no margin and shows the full cost as a loss', () => {
  const tpl = t('leads');
  const r = k.economics(tpl, k.defaultCapabilities(tpl), { ...k.defaultEstimate(tpl), setupPrice: 0, monthlyPrice: 0 });
  assert.equal(r.setupMargin, null);
  assert.equal(r.monthlyMargin, null);
  assert.equal(r.monthlyProfit, -r.monthlyCost);
  assert.equal(r.clientPayback, null);
});

test('a price below cost produces a negative margin', () => {
  const tpl = t('briefing');
  const e = k.defaultEstimate(tpl);
  const base = k.economics(tpl, k.defaultCapabilities(tpl), e);
  const r = k.economics(tpl, k.defaultCapabilities(tpl), { ...e, monthlyPrice: Math.floor(base.monthlyCost / 2) });
  assert.ok(r.monthlyProfit < 0 && r.monthlyMargin < 0);
});

test('assistance changes one-time cost without double counting hours', () => {
  const tpl = t('knowledge');
  const caps = k.defaultCapabilities(tpl);
  const team = k.economics(tpl, caps, k.defaultEstimate(tpl, 'team'));
  const consult = k.economics(tpl, caps, k.defaultEstimate(tpl, 'consultation'));
  const impl = k.economics(tpl, caps, k.defaultEstimate(tpl, 'implementation'));
  assert.equal(team.assistanceFee, 0);
  assert.equal(consult.agencyHours, team.agencyHours, 'consultation leaves the build with your team');
  assert.equal(consult.assistanceFee, k.illustrative.consultHours * k.illustrative.consultRate);
  const delivered = impl.hours * k.illustrative.implShare / 100;
  assert.equal(impl.agencyHours + delivered, impl.hours, 'hours are split, never counted twice');
  assert.equal(impl.assistanceFee, delivered * k.illustrative.implRate);
  assert.equal(impl.monthlyCost, team.monthlyCost, 'assistance is one-time only');
});

test('capabilities change build hours, calls and price', () => {
  const tpl = t('leads');
  const fewer = k.economics(tpl, [], k.defaultEstimate(tpl));
  const more = k.economics(tpl, allCaps(tpl), k.defaultEstimate(tpl));
  assert.ok(more.hours > fewer.hours && more.calls >= fewer.calls && more.setupPrice >= fewer.setupPrice);
});

test('hosting follows the published per-app plans', () => {
  assert.deepEqual(k.hosting('free', 400_000), { base: 0, overage: 0, cost: 0, refused: 0, exceedsPublished: false });
  assert.equal(k.hosting('free', 600_000).refused, 100_000);
  assert.equal(k.hosting('pro', 5_000_000).cost, 30);
  assert.equal(k.hosting('pro', 5_100_000).cost, 30 + 10 * 0.05);
  const huge = k.hosting('pro', 16_000_000);
  assert.equal(huge.exceedsPublished, true);
  assert.equal(huge.overage, 1000 * 0.05);
});

test('usage scenarios scale cost with volume and handle very high usage', () => {
  const tpl = t('shopify');
  const rows = k.scenarioTable(tpl, k.defaultCapabilities(tpl), k.defaultEstimate(tpl));
  assert.deepEqual(rows.map(r => r.id), ['low', 'expected', 'high']);
  assert.ok(rows[0].result.monthlyCost < rows[1].result.monthlyCost && rows[1].result.monthlyCost < rows[2].result.monthlyCost);
  const extreme = k.economics(tpl, k.defaultCapabilities(tpl), { ...k.defaultEstimate(tpl), volume: 5_000_000 });
  assert.ok(Number.isFinite(extreme.monthlyCost) && extreme.hosting.exceedsPublished);
});

test('invalid inputs are clamped rather than producing NaN', () => {
  const tpl = t('requests');
  const r = k.economics(tpl, k.defaultCapabilities(tpl), { ...k.defaultEstimate(tpl), volume: -5, rate: Number.NaN, setupPrice: -100 });
  for (const v of [r.volume, r.labour, r.monthlyCost, r.setupPrice, r.yearOne]) assert.ok(Number.isFinite(v));
  assert.equal(r.volume, 0);
  assert.equal(r.setupPrice, 0);
});

/* Discovery */

test('fictional examples lead to the expected opportunity with quoted evidence', () => {
  const read = host => facts({ name: fictionalSites[host].name, website: host, site: fixtureRead(host) });
  assert.equal(k.discover(read('mapleandmain.example'))[0].template.id, 'leads');
  assert.equal(k.discover(read('fernwood.example'))[0].template.id, 'shopify');
  const harbor = k.discover(read('harbor.example'));
  assert.ok(harbor.length && ['requests', 'knowledge'].includes(harbor[0].template.id));
  for (const m of k.discover(read('mapleandmain.example'))) for (const r of m.reasons) assert.ok(r.quote.length > 0);
});

test('evidence quotes are whole sentences or marked clauses, never cut mid-word or a run of navigation labels', () => {
  const sites = Object.keys(fictionalSites).map(host => ({ host, site: fixtureRead(host), name: fictionalSites[host].name }));
  const navHeavy = { status: 'read', url: 'https://clinic.test/', title: 'Clinic · Home', headings: ['New patients', 'Book an appointment', 'Treatments'], links: ['About', 'Request a callback', 'Contact'],
    excerpt: 'We are a family practice that has looked after the town for thirty years, and every new patient starts with a long first visit, a full history and a plan; to make an enquiry about a first visit, use the form below or call the front desk during opening hours.' };
  const long = { status: 'read', url: 'https://shop.test/', title: 'Shop', excerpt: 'Our team prepares price estimates for large orders placed by schools, clinics, hotels and offices across the region within one working day of every request, including delivery and installation for each site.' };
  sites.push({ host: 'clinic.test', site: navHeavy, name: 'Clinic' }, { host: 'shop.test', site: long, name: 'Shop' });
  let checked = 0;
  for (const { host, site, name } of sites) {
    const text = k.siteText(site);
    for (const e of k.evidenceFor(facts({ name, website: host, site })).filter(e => e.source === 'site' && !site.tech?.some(t => t.evidence === e.quote))) {
      checked++;
      assert.ok(!e.quote.includes(' · '), `${host}: “${e.quote}” joins page segments`);
      const body = e.quote.replace(/^…|…$/g, '');
      const i = text.indexOf(body);
      assert.ok(i >= 0, `${host}: “${body}” is quoted from the page`);
      const next = text.charAt(i + body.length);
      assert.ok(!/[\p{L}\p{N}]/u.test(next), `${host}: “${e.quote}” ends mid-word`);
      assert.ok(e.quote.length <= 142, `${host}: “${e.quote}” is short enough to read`);
    }
  }
  assert.ok(checked >= 5, 'enough quotes were checked');
});

test('framing follows evidence strength: a passing mention is thin, a specific signal is strong, nothing is none', () => {
  const client = (website, site) => ({ ...k.blankClient(), name: 'Client', website, site });
  const thin = client('example.com', { status: 'read', url: 'https://example.com/', title: 'Example Domain', excerpt: 'This domain is for use in documentation examples without needing permission. Avoid use in operations.' });
  assert.equal(k.evidenceStrength(thin), 'thin');
  for (const host of Object.keys(fictionalSites)) assert.equal(k.evidenceStrength(client(host, fixtureRead(host))), 'strong', host);
  assert.equal(k.evidenceStrength(client('quiet.example', undefined)), 'none');
});

test('no evidence means no recommendation', () => {
  assert.deepEqual(k.discover(facts({ name: 'Quiet Co', website: 'quiet.example' })), []);
});

test('Shopify is never recommended without Shopify evidence', () => {
  const store = { status: 'read', url: 'https://shoes.com/', title: 'Shoes', headings: [], links: ['Add to cart', 'Checkout'], excerpt: 'Free shipping on all orders. Add to cart.', tech: [], at: '' };
  assert.ok(!k.discover(facts({ website: 'shoes.com', site: store, note: 'They run an online store selling shoes' })).some(m => m.template.id === 'shopify'));
  assert.ok(k.discover(facts({ website: 'shoes.com', site: store, told: ['store'] })).some(m => m.template.id === 'shopify'), 'the agency confirming Shopify counts');
});

test('negated notes do not create evidence', () => {
  const ms = k.discover(facts({ note: "They don't take bookings or appointments." }));
  assert.ok(!ms.some(m => m.template.id === 'leads'));
});

test('hostOf normalises websites', () => {
  assert.equal(k.hostOf('https://www.Example.com/path?q=1'), 'example.com');
  assert.equal(k.hostOf('example.com'), 'example.com');
  assert.equal(k.hostOf('not a site'), '');
});

/* Records, tests and deployment */

const shopifyWork = () => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Fernwood', website: 'fernwood.example' });
  return { s, c, w: k.startWork(s, c.id, t('shopify')) };
};

test('clients are deduplicated by website and name, and solutions by client and template', () => {
  const { s, c, w } = shopifyWork();
  const again = k.upsertClient(s, { ...k.blankClient(), name: 'fernwood ', website: 'https://www.fernwood.example/' });
  assert.equal(again.id, c.id);
  assert.equal(s.clients.length, 1);
  // agentkit (D15, v34 plan §3b): the same website under another name is another branch, so another client.
  const branch = k.upsertClient(s, { ...k.blankClient(), name: 'Fernwood Outdoor East', website: 'fernwood.example' });
  assert.notEqual(branch.id, c.id);
  assert.equal(s.clients.length, 2);
  s.clients = s.clients.filter(x => x.id !== branch.id);
  assert.equal(k.startWork(s, c.id, t('shopify')).id, w.id);
  assert.equal(s.work.length, 1);
});

test('tests block deployment until every critical check passes', () => {
  const { w } = shopifyWork();
  const tpl = t('shopify');
  k.recordTests(w, tpl);
  assert.equal(k.deployable(w), false);
  assert.equal(k.beginDeploy(w), undefined);
  for (const i of k.requiredIntegrations(tpl, w.config.capabilities)) w.config.connections[i.id] = 'sandbox';
  w.config.contact = 'ops@fernwood.example';
  w.config.dataAccess = true;
  assert.equal(k.currentTests(w), undefined, 'configuration change invalidates earlier results');
  k.recordTests(w, tpl);
  assert.equal(k.deployable(w), true);
  assert.ok(w.tests.results.every(r => r.passed), 'a ready configuration passes every check');
  assert.ok(k.needsAppReview(tpl, w.config.capabilities), 'ChatGPT review is noted at deployment, not reported as a test');
});

test('turning approval off fails the human approval check', () => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple', website: 'maple.example' });
  const tpl = t('leads');
  const w = k.startWork(s, c.id, tpl);
  w.config.approval = false;
  const approval = k.runTests(w, tpl).find(r => r.id === 'approval');
  assert.ok(approval && !approval.passed && approval.critical);
});

test('price edits do not invalidate tests; capability changes do', () => {
  const { w } = shopifyWork();
  k.recordTests(w, t('shopify'));
  w.estimate.monthlyPrice = 999;
  assert.ok(k.currentTests(w));
  w.config.capabilities = w.config.capabilities.slice(0, -1);
  assert.equal(k.currentTests(w), undefined);
});

const readyToDeploy = () => {
  const ctx = shopifyWork();
  const tpl = t('shopify');
  for (const i of tpl.integrations) ctx.w.config.connections[i.id] = 'sandbox';
  ctx.w.config.contact = 'ops@fernwood.example';
  ctx.w.config.dataAccess = true;
  k.recordTests(ctx.w, tpl);
  return ctx;
};

test('a failed deployment resumes the same version and never duplicates', () => {
  const { w } = readyToDeploy();
  const r = k.beginDeploy(w);
  k.advanceDeploy(w, r.version, false);
  k.advanceDeploy(w, r.version, true);
  assert.equal(w.releases[0].status, 'failed');
  assert.equal(w.releases[0].failedStep, 1);
  const again = k.beginDeploy(w);
  assert.equal(again.version, r.version);
  assert.equal(again.step, 1);
  assert.equal(w.releases.length, 1);
  while (w.releases[0].status === 'deploying') k.advanceDeploy(w, r.version, false);
  assert.equal(w.releases[0].status, 'live');
  assert.equal(w.stage, 'verify', 'a finished deployment moves on to verification');
  assert.equal(k.beginDeploy(w), undefined, 'deploying the same live configuration is a no-op');
  assert.equal(w.releases.length, 1);
});

test('an interrupted deployment resumes where it stopped', () => {
  const { w } = readyToDeploy();
  const r = k.beginDeploy(w);
  k.advanceDeploy(w, r.version, false);
  k.advanceDeploy(w, r.version, false);
  const resumed = k.beginDeploy(w);
  assert.equal(resumed.version, 1);
  assert.equal(resumed.step, 2);
});

test('a new configuration deploys as a new version and supersedes the old one', () => {
  const { w } = readyToDeploy();
  const tpl = t('shopify');
  const first = k.beginDeploy(w);
  while (w.releases[0].status === 'deploying') k.advanceDeploy(w, first.version, false);
  w.config.assistantName = 'Fernwood guide';
  assert.equal(k.deployable(w), false);
  k.recordTests(w, tpl);
  const second = k.beginDeploy(w);
  assert.equal(second.version, 2);
  assert.equal(k.liveRelease(w).version, 1, 'version 1 stays live until version 2 passes');
  while (second.status === 'deploying') k.advanceDeploy(w, second.version, false);
  assert.deepEqual(w.releases.map(x => x.status), ['superseded', 'live']);
});

test('live solutions cannot be removed', () => {
  const { s, w } = readyToDeploy();
  const r = k.beginDeploy(w);
  while (w.releases[0].status === 'deploying') k.advanceDeploy(w, r.version, false);
  assert.equal(k.removeWork(s, w.id), false);
});

/* Conversation engine */

const ctxFor = (tpl, over = {}) => ({ t: tpl, client: { name: 'Sample', host: 'sample.example', kind: 'general' }, caps: k.defaultCapabilities(tpl), assistantName: 'Assistant', approval: true, ...over });

test('every template demo runs its full guided walkthrough', () => {
  for (const tpl of k.templates) {
    const ctx = ctxFor(tpl);
    let s = k.startDemo(ctx);
    assert.ok(s.messages[0].text.length > 10, tpl.id + ' greeting');
    const tour = k.tourFor(tpl.id);
    assert.ok(tour.length >= 3, tpl.id + ' tour length');
    for (const step of tour) {
      const before = s.messages.length;
      s = k.act(ctx, s, { action: step.action, label: step.label });
      assert.ok(s.messages.length > before + 1, `${tpl.id} ${step.action} replied`);
      assert.ok(step.caption, `${tpl.id} ${step.action} caption`);
    }
    const lastUser = s.messages.map(m => m.from).lastIndexOf('user');
    assert.ok(s.messages.slice(0, lastUser).every(m => m.spent), 'earlier messages are spent');
  }
});

test('consequential actions wait for confirmation, which replays once', () => {
  const tpl = t('leads');
  const ctx = ctxFor(tpl);
  let s = k.startDemo(ctx);
  let confirm;
  for (const step of k.tourFor(tpl.id)) {
    if (step.action.startsWith('confirm:')) break;
    s = k.act(ctx, s, { action: step.action, label: step.label });
    confirm = s.messages.at(-1).widget?.type === 'confirm' ? s.messages.at(-1).widget : confirm;
  }
  assert.ok(confirm, 'a confirmation was requested');
  s = k.act(ctx, s, { action: confirm.confirm.action, label: confirm.confirm.label });
  const done = s.messages.at(-1);
  s = k.act(ctx, s, { action: confirm.confirm.action, label: confirm.confirm.label });
  assert.match(s.messages.at(-1).text, /already been handled/);
  assert.notEqual(done.text, s.messages.at(-1).text);
});

test('with approval off, the walkthrough never asks for confirmation', () => {
  for (const tpl of k.templates) {
    const ctx = ctxFor(tpl, { approval: false });
    let s = k.startDemo(ctx);
    for (const step of k.tourFor(tpl.id).filter(x => !x.action.startsWith('confirm:'))) s = k.act(ctx, s, { action: step.action, label: step.label });
    assert.ok(!s.messages.some(m => m.widget?.type === 'confirm'), tpl.id);
  }
});

test('disabled capabilities are explained rather than performed', () => {
  const tpl = t('leads');
  const ctx = ctxFor(tpl, { caps: [] });
  let s = k.startDemo(ctx);
  for (const step of k.tourFor(tpl.id)) s = k.act(ctx, s, { action: step.action, label: step.label });
  assert.ok(s.messages.some(m => m.widget?.type === 'notice'));
});

test('free text is understood or answered with what the demo can do', () => {
  for (const tpl of k.templates) {
    const ctx = ctxFor(tpl);
    const s = k.act(ctx, k.startDemo(ctx), { text: 'qwerty zxcvb' });
    assert.ok(s.messages.at(-1).text.length > 0 && s.messages.at(-1).from === 'bot', tpl.id);
  }
  assert.equal(k.intentFor('leads', 'Can I book a haircut on Saturday?') !== undefined, true);
});

test('Shopify demo uses real catalogue products when available', () => {
  const tpl = t('shopify');
  const products = [{ title: 'Trail Runner', price: 'USD 120.00', available: true }];
  const ctx = ctxFor(tpl, { client: { name: 'Store', host: 'store.com', kind: 'retail', products, productSource: 'Public catalogue, store.com' } });
  const s = k.act(ctx, k.startDemo(ctx), { action: k.tourFor('shopify')[0].action, label: 'Show me popular products' });
  const widget = s.messages.find(m => m.widget?.type === 'products')?.widget;
  assert.ok(widget && widget.products.some(p => p.title === 'Trail Runner'));
});

/* Import */

test('client import maps headers, skips blanks and falls back to first column', () => {
  const a = k.importRows(k.csvParse('Company,Website,Notes\nMaple,maple.com,Salon\n,,\nHarbor,not a site,Logistics\n'));
  assert.equal(a.clients.length, 2);
  assert.equal(a.clients[0].website, 'maple.com');
  assert.equal(a.clients[1].website, '');
  const b = k.importRows([['Maple', 'maple.com'], ['Harbor', 'harbor.com']]);
  assert.equal(b.clients.length, 2);
  assert.equal(b.clients[1].website, 'harbor.com');
  assert.ok(k.importRows([]).error);
});

/* Homepage reader */

/* Adaptive intake (v9) */

const siteFacts = (host, name) => ({ ...facts({ name, website: 'https://' + host }), site: fixtureRead(host) });
test('onboarding asks exactly one multi-select question, with a way to see every possibility and a custom answer', () => {
  for (const host of Object.keys(fictionalSites)) {
    const f = siteFacts(host, 'Client');
    const q = k.effortQuestion(f);
    assert.equal(q.id, 'effort');
    assert.ok(q.multi && q.custom, host);
    assert.ok(q.options.some(o => o.unsure && /not sure/i.test(o.label)), host + ' offers the possibilities');
    assert.ok(q.options.filter(o => !o.unsure).length >= 2 && q.options.length <= 6, host);
    assert.match(q.prompt, /Client/);
    const picks = demoAnswers(f);
    assert.ok(picks.length >= 1 && picks.length <= 2, host);
    const targets = picks.map(id => Object.keys(q.options.find(o => o.id === id).boost ?? {})[0]);
    assert.equal(new Set(targets).size, targets.length, host + ': demo answers point to different templates');
  }
});

test('“not sure” widens the opportunities instead of narrowing them', () => {
  const c = { ...k.blankClient(), name: 'Maple', website: 'mapleandmain.example', site: fixtureRead('mapleandmain.example') };
  const narrow = k.optionsFor(c);
  const wide = k.optionsFor({ ...c, answers: { effort: k.joinAnswer(['unsure']) } });
  assert.equal(wide.wide, true);
  assert.ok(wide.options.length >= Math.max(5, narrow.options.length));
  assert.deepEqual(k.splitAnswer(k.joinAnswer(['a', 'custom:x', 'a'])), ['a', 'custom:x']);
});

test('Discover asks a confirmation per template and one question per system the scope needs', () => {
  const conf = k.confirmation('leads', siteFacts('mapleandmain.example', 'Maple & Main Salon'));
  assert.ok(conf && conf.custom && conf.options.some(o => o.unsure));
  const tpl = t('requests');
  const caps = [...k.defaultCapabilities(tpl), 'quote'];
  const qs = k.systemQuestions('requests', caps, 'Lakeshore Medical Supply');
  assert.equal(qs.length, k.requiredIntegrations(tpl, caps).length);
  for (const q of qs) assert.ok(q.multi && q.custom && q.options.some(o => o.id === 'none') && q.options.some(o => o.unsure), q.id);
});

test('custom answers are read for the same signals as notes', () => {
  const ev = k.answerEvidence({ name: 'X' }, { effort: 'custom:They have missed calls every weekend and stale leads in a spreadsheet' });
  assert.ok(ev.length && ev.every(e => e.source === 'answer'));
  assert.ok(ev.some(e => e.templateId === 'leads'));
});

test('a named system is recorded; an unknown one adds a custom connector to the estimate; none makes it unavailable', () => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore Medical Supply', website: 'lakeshore.example' });
  const p = k.createProject(s, c.id, ['requests']);
  const w = s.work[0];
  const tpl = t('requests');
  const i = k.requiredIntegrations(tpl, w.config.capabilities)[0];
  const before = k.economics(tpl, w.config.capabilities, w.estimate);
  k.applySystemAnswer(w, i.id, k.knownSystems(i)[0]);
  assert.equal(w.config.systems[i.id], k.knownSystems(i)[0]);
  assert.equal(k.customConnectors(tpl, w.config).length, 0);
  k.applySystemAnswer(w, i.id, 'custom:HomeGrown ERP');
  assert.equal(k.customConnectors(tpl, w.config).length, 1);
  const after = k.economics(tpl, w.config.capabilities, w.estimate);
  assert.equal(after.customHours, k.customConnectorHours);
  assert.ok(after.setupPrice > before.setupPrice, 'a custom connector costs more to build');
  k.applySystemAnswer(w, i.id, 'none');
  assert.equal(w.config.connections[i.id], 'unavailable');
  assert.equal(k.economics(tpl, w.config.capabilities, w.estimate).customHours, 0);
  assert.ok(p.componentIds.includes(w.id));
});

test('saving gives every kept opportunity its own project: one solution per project, never merged', () => {
  const s = k.emptyWorkspace();
  const d = { ...k.blankDraft(), client: { ...k.blankClient(), name: 'Maple', website: 'mapleandmain.example' }, templateId: 'knowledge', selected: ['knowledge', 'requests', 'leads'], playground: { knowledge: { key: 'k', data: {} } } };
  const dest = k.saveDraft(s, d);
  assert.match(dest, /^projects\/.+\/discover\/client\?welcome$/, 'a saved draft opens on the client details it already knows');
  assert.equal(s.projects.length, 3, 'three solutions, three projects for one client');
  assert.ok(s.projects.every(p => p.componentIds.length === 1 && p.clientId === s.clients[0].id));
  const first = s.projects.find(p => dest.includes(p.id));
  assert.deepEqual(k.components(s, first).map(w => w.templateId), ['knowledge'], 'the opportunity on screen opens first');
  assert.ok(first.playground.knowledge, 'the playground work carries over');
  k.createProject(s, s.clients[0].id, ['leads']);
  assert.equal(s.projects.length, 3, 'a template already in a project opens that project');
  assert.equal(s.work.length, 3);
  assert.deepEqual(k.groupCompatible(['knowledge', 'leads', 'requests', 'shopify']), [['knowledge', 'requests'], ['leads', 'shopify']], 'kept for records made before the rule');
});

test('a project resumes at its next action, and a scope change after the agreement makes it stale', () => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore Medical Supply', website: 'lakeshore.example' });
  const p = k.createProject(s, c.id, ['knowledge']);
  const at = () => [k.projectNext(s, p).phase, k.projectNext(s, p).step];
  assert.deepEqual(at(), ['discover', 'client']);
  p.clientConfirmed = 'now';
  assert.equal(at()[0], 'discover');
  assert.ok(['questions', 'understanding'].includes(at()[1]), 'questions come before the understanding, and only while some are open');
  p.problemConfirmed = 'now';
  assert.deepEqual(at(), ['discover', 'solutions']);
  p.solutionsConfirmed = 'now';
  assert.deepEqual(at(), ['discover', 'scope'], 'scoping stays inside Discover');
  p.designed = { at: 'now', scope: k.scopeFingerprint(s, p) };
  assert.deepEqual(at(), ['sell', 'economics']);
  k.generateProposal(s, p);
  assert.deepEqual(at(), ['sell', 'proposal']);
  k.shareProposal(p);
  assert.deepEqual(at(), ['sell', 'approval']);
  assert.equal(k.projectNext(s, p).label, 'Waiting for Lakeshore Medical Supply’s decision');
  k.recordDecision(s, p, 'approved', { evidence: 'Email' });
  assert.deepEqual(at(), ['deliver', 'setup'], 'delivery starts with setup and access');
  assert.equal(p.agreement.proposal, 1);
  assert.equal(k.agreementStale(s, p), false);
  const w = s.work[0];
  w.config.capabilities = w.config.capabilities.filter(x => x !== 'tickets');
  assert.equal(k.agreementStale(s, p), true, 'removing a capability changes the agreed scope');
  assert.equal(k.phaseDone(s, p).discover, false, 'and the template confirmation is needed again');
  const extra = k.addComponent(s, p, 'requests');
  assert.ok(extra && p.componentIds.length === 2);
  assert.equal(k.removeWork(s, extra.id), true);
  assert.deepEqual(p.componentIds, [w.id], 'a removed component leaves the project');
  assert.equal(k.removeWork(s, w.id), true);
  assert.equal(s.projects.length, 0, 'an empty project is removed');
});

test('earlier workspaces get a project per solution, at the phase their progress implies', () => {
  const s = testWorkspace();
  for (const w of s.work) delete w.projectId;
  s.projects = [];
  const n = k.normalizeWorkspace(s);
  assert.equal(n.projects.length, n.work.length);
  for (const w of n.work) assert.ok(n.projects.some(p => p.componentIds.includes(w.id)), w.id);
  const live = n.work.find(k.runningInProduction);
  if (live) assert.ok(k.phaseDone(n, k.projectOf(n, live)).deliver);
  for (const p of n.projects) assert.ok(p.clientConfirmed && p.problemConfirmed && p.solutionsConfirmed && p.designed, p.id + ' has passed the steps that now come first');
  assert.ok(n.projects.every(p => k.phases.includes(p.phase)), 'no project is left in a retired phase');
});

test('rank is ordered and negative answers reduce a template', () => {
  const f = siteFacts('mapleandmain.example', 'Maple');
  const r = k.rank(f);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score);
  const leadsBefore = r.find(m => m.template.id === 'leads').score;
  const no = k.rank({ ...f, extra: k.answerEvidence(f, { 'confirm-leads': 'covered' }) }).find(m => m.template.id === 'leads').score;
  assert.ok(no < leadsBefore, 'a “no” lowers the score');
});

/* Drafts and estimates */

test('older drafts are brought up to date without losing the client or estimate', () => {
  const tpl = t('leads');
  const old = { stage: 'demo', client: { id: '', name: 'Old', website: 'old.example' }, templateId: 'leads', estimate: k.defaultEstimate(tpl, 'team'), startedAt: '', updatedAt: '' };
  const d = k.normalizeDraftV34(old);
  assert.equal(d.stage, 'opportunities');
  assert.equal(d.client.name, 'Old');
  assert.deepEqual(d.estimates.leads, old.estimate);
  assert.equal('estimate' in d, false);
  assert.equal(d.activeMs, 0); assert.deepEqual(d.progress, {}); assert.deepEqual(d.client.told, []);
  assert.equal(k.normalizeDraftV34({ ...old, stage: 'earnings' }).stage, 'save', 'economics left onboarding');
});

test('estimates use value assumptions implied by answers', () => {
  const tpl = t('knowledge');
  const c = { ...k.blankClient(), name: 'Big', answers: { 'confirm-knowledge': 'large' } };
  const base = k.defaultEstimate(tpl, 'team');
  const e = k.estimateFor(tpl, c, {});
  const overrides = k.valueOverrides(c.answers, 'knowledge');
  assert.equal(overrides.people, 250);
  for (const [key, v] of Object.entries(overrides)) assert.equal(e.value[key], v);
  assert.equal(e.volume, base.volume, 'answers never change usage silently');
  assert.equal(k.estimateFor(tpl, c, { developers: 'no' }).builder, 'team', 'paid assistance is never preselected, even without developers');
});

/* Demo traces */

test('every demo turn that calls tools records a simulated trace with estimated tokens', () => {
  for (const tpl of k.templates) {
    const ctx = { t: tpl, client: { name: 'Acme', host: 'acme.example', kind: 'general' }, caps: allCaps(tpl), assistantName: 'Acme assistant', approval: true };
    let s = k.startDemo(ctx);
    const chip = s.messages.at(-1).chips?.[0];
    s = chip ? k.act(ctx, s, { action: chip.action, label: chip.label }) : k.act(ctx, s, { text: sampleMessages[tpl.id][0] });
    for (const tr of s.traces) {
      assert.ok(tr.request && tr.response, tpl.id);
      assert.ok(tr.tokens.input > 0 && tr.tokens.output > 0, tpl.id + ' token estimate');
      for (const st of tr.steps) assert.ok(['ok', 'held', 'skipped', 'failed', 'not-run'].includes(st.status));
      assert.doesNotMatch(JSON.stringify(tr), /api[_-]?key|secret|password|Bearer /i, 'no credentials in traces');
    }
  }
});

test('a simulated tool failure is shown as failed and the reply says so', () => {
  let failedSomewhere = false;
  for (const tpl of k.templates) {
    const ctx = { t: tpl, client: { name: 'Acme', host: 'acme.example', kind: 'general' }, caps: allCaps(tpl), assistantName: 'A', approval: true };
    let s = k.startDemo(ctx);
    for (const text of sampleMessages[tpl.id]) {
      s = k.act(ctx, s, { text }, { fail: true });
      const tr = s.traces.at(-1);
      if (tr?.failed) {
        failedSomewhere = true;
        assert.ok(tr.steps.some(st => st.status === 'failed'), tpl.id);
        assert.ok(!tr.steps.some((st, i) => i > tr.steps.findIndex(x => x.status === 'failed') && st.status === 'ok' && st.kind === 'tool'), tpl.id + ' no tool succeeds after a failure');
        break;
      }
    }
  }
  assert.ok(failedSomewhere);
});

test('sample messages exist for every template and are understood by its demo', () => {
  for (const tpl of k.templates) {
    assert.ok(sampleMessages[tpl.id]?.length >= 2, tpl.id);
    assert.ok(sampleMessages[tpl.id].some(m => k.intentFor(tpl.id, m)), tpl.id + ' understands at least one sample');
  }
});

/* Advisor */

test('the scripted advisor answers from the specification and offers reversible changes', () => {
  const tpl = t('leads');
  const ctx = { t: tpl, caps: allCaps(tpl), clientName: 'Maple', alternatives: k.rank(facts()).slice(1, 3), value: '$960/month' };
  const cal = k.advise(ctx, 'What if they don’t use a calendar?');
  assert.ok(cal.actions?.length && cal.actions.every(a => a.on === false));
  assert.match(cal.text, /won’t work|not affected/);
  const effort = k.advise(ctx, 'How long would it take to build?');
  assert.match(effort.text, /hours/);
  assert.equal(k.advise(ctx, 'what does it cost?').link, 'economics');
  const unknown = k.advise(ctx, 'Tell me about the weather on Mars');
  assert.match(unknown.text, /specification|can’t|only/i);
  for (const q of sampleAdvisorQuestions) assert.ok(k.advise(ctx, q).text.length > 10, q);
});

/* Billing */

test('billing counts only verified live releases and separates manual expenses', () => {
  const w = testWorkspace();
  const p = k.portfolio(w);
  assert.ok(p.live.length > 0 && p.pipeline.length > 0);
  for (const x of p.live) assert.ok(k.liveRelease(x.w));
  for (const c of w.clients) {
    const l = k.clientLedger(w, c.id);
    assert.ok(l.rows.every(x => x.live));
    const close = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≈ ${b}`);
    close(l.monthlyProfit, l.monthlyRevenue - l.monthlyCost);
  }
  const live = p.live[0];
  const before = k.clientLedger(w, live.w.clientId);
  w.expenses = [{ id: 'e1', clientId: live.w.clientId, label: 'Travel', amount: 120, kind: 'one-time', at: '' }, { id: 'e2', clientId: live.w.clientId, label: 'Tool', amount: 15, kind: 'monthly', at: '' }];
  const after = k.clientLedger(w, live.w.clientId);
  assert.ok(Math.abs(before.setupProfit - after.setupProfit - 120) < 0.01);
  assert.ok(Math.abs(before.monthlyProfit - after.monthlyProfit - 15) < 0.01);
  const other = w.clients.find(c => c.id !== live.w.clientId);
  if (other) assert.deepEqual(k.clientLedger(w, other.id).expenses ?? [], []);
});

/* Lakeshore Medical Supply scenario: illustrative sample data, hypothetical opportunities */

const medline = async () => supplierFacts();

test('the Lakeshore Medical Supply scenario: one question, then exactly the knowledge assistant and the quote desk, in one project', async () => {
  let c = await medline();
  const extra = sampleExtra('supplier', 'Lakeshore Medical Supply');
  c = { ...c, note: extra.note, files: [extra.file], links: [extra.link] };
  c = { ...c, answers: { effort: k.joinAnswer(demoAnswers(k.baseFacts(c))) } };
  const ids = k.optionsFor(c).options.map(m => m.template.id);
  assert.deepEqual([...ids].sort(), ['knowledge', 'requests']);
  assert.ok(k.capabilitiesFor(t('knowledge'), c).includes('data'), 'database queries are suggested for a supplier');
  assert.ok(k.capabilitiesFor(t('requests'), c).includes('quote'), 'quoting is suggested for a supplier');
  assert.equal(k.framingFor(t('requests'), k.capabilitiesFor(t('requests'), c)).name, 'Quote & Proposal Desk');
  assert.equal(k.framingFor(t('requests'), k.defaultCapabilities(t('requests'))).name, 'Request & Approval Desk', 'quoting is an extension, not a new template');
  assert.deepEqual(k.groupCompatible(ids), [ids], 'both face the team, so they share a project');
  assert.equal(k.templates.length, 7);
});

test('every sandbox passes its business-rule checks, and an injected failure stops at the first external call', () => {
  const client = { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'supplier' };
  for (const tpl of k.templates) for (const caps of [k.defaultCapabilities(tpl), k.suggestedCapabilities(tpl, 'supplier')]) {
    for (const check of k.sandboxChecks({ t: tpl, client, caps, approval: true })) assert.ok(check.passed, `${tpl.id} ${check.name}: ${check.actual}`);
  }
  const x = { t: t('requests'), client, caps: k.defaultCapabilities(t('requests')), approval: true };
  const ok = k.submitRequest(x, k.requestDefaults());
  assert.equal(ok.status, 'pending');
  assert.ok(ok.trace.steps.every(st => st.status !== 'failed'));
  const bad = k.submitRequest(x, k.requestDefaults(), { fail: true });
  const failed = k.failedStep(bad.trace);
  assert.ok(failed && failed.kind !== 'model' && failed.system, 'the failure is on a named system');
  assert.match(failed.output, /simulated/, 'the failure says it is simulated');
  const approved = k.reviewRequest(x, ok, 'approve');
  assert.notEqual(approved.status, 'pending');
});

test('site findings lead with the description, then the strongest signals, and need a read', async () => {
  const c = await medline();
  const f = k.siteFindings(k.baseFacts(c));
  assert.match(f[0], /^Medical supplies/);
  assert.ok(f.includes('Prices through quotes, contracts or price lists'));
  assert.equal(new Set(f).size, f.length, 'no repeats');
  assert.deepEqual(k.siteFindings(k.baseFacts({ ...c, site: { status: 'failed', error: 'x' } })), []);
});

test('a client with no evidence has no clear opportunity, only closest fits', () => {
  const c = { ...k.blankClient(), name: 'Quiet Co', website: 'quiet.example', site: { status: 'failed', error: 'x' } };
  const { options, strong } = k.optionsFor(c);
  assert.equal(strong, false);
  assert.ok(options.length > 0 && options.length <= 3);
  assert.equal(k.optionsFor({ ...c, answers: { effort: 'unsure' } }).strong, false, 'asking for every possibility never manufactures a strong match');
});

test('explore further applies a named change, and explains why a core part stays', () => {
  const tpl = t('requests');
  const caps = [...k.defaultCapabilities(tpl), 'quote'];
  const ctx = { t: tpl, caps, clientName: 'Lakeshore Medical Supply', alternatives: [], value: '' };
  assert.deepEqual(k.advise(ctx, 'Remove status tracking').apply, { capability: 'status', on: false });
  assert.deepEqual(k.advise({ ...ctx, caps: caps.filter(c => c !== 'status') }, 'add status tracking back').apply, { capability: 'status', on: true });
  const core = k.advise(ctx, 'Remove the request form');
  assert.equal(core.apply, undefined);
  assert.match(core.text, /Structured requests is the core/);
  const off = ctxFor(tpl, { caps: caps.filter(c => c !== 'status'), client: { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'supplier' } });
  assert.ok(!k.startersFor(off).some(s => s.action === 'status'), 'the preview stops offering a removed part');
  for (const q of sampleQuestionsFor(['data'])) assert.ok(k.advise({ ...ctx, t: t('knowledge'), caps: [...k.defaultCapabilities(t('knowledge')), 'data'] }, q).text.length > 10, q);
});

test('the quote flow prices from the price book, routes a large discount and only drafts after confirmation', () => {
  const tpl = t('requests');
  const ctx = ctxFor(tpl, { caps: [...k.defaultCapabilities(tpl), 'quote'], client: { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'supplier' } });
  const tour = k.tourFor('requests', ctx);
  assert.equal(tour[0].action, 'quote');
  let s = k.startDemo(ctx);
  for (const step of tour) s = k.act(ctx, s, { action: step.action, label: step.label });
  const quotes = s.messages.filter(m => m.widget?.type === 'quote').map(m => m.widget);
  assert.ok(quotes[0].lines.every(l => l.price > 0) && !quotes[0].discount);
  assert.equal(quotes.at(-1).discount, 15);
  assert.ok(s.messages.some(m => m.widget?.type === 'route' && /Sales manager/.test(JSON.stringify(m.widget))));
  assert.match(quotes.at(-1).note, /Nothing was sent to the customer/);
  const results = k.runScenarios(k.suiteContext(tpl, ctx.caps, 'A', true));
  for (const r of results) assert.ok(r.passed, r.name + ' — ' + r.actual);
});

test('the data flow answers stock with a source, keeps contract pricing restricted and gates the follow-up', () => {
  const tpl = t('knowledge');
  const ctx = ctxFor(tpl, { caps: [...k.defaultCapabilities(tpl), 'data'], client: { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'supplier' } });
  let s = k.startDemo(ctx);
  for (const step of k.tourFor('knowledge', ctx)) s = k.act(ctx, s, { action: step.action, label: step.label });
  const data = s.messages.find(m => m.widget?.type === 'data').widget;
  assert.match(data.source, /sample data/);
  assert.ok(s.messages.some(m => m.widget?.type === 'table' && m.widget.rows.some(r => r.tone === 'flag' && /Contract pricing/.test(r.cells[0]))));
  assert.ok(s.messages.some(m => m.widget?.type === 'done' && /CS-2281/.test(m.widget.title)));
  for (const r of k.runScenarios(k.suiteContext(tpl, ctx.caps, 'A', true))) assert.ok(r.passed, r.name + ' — ' + r.actual);
  for (const text of sampleMessagesFor('knowledge', ctx.caps)) assert.ok(k.intentFor('knowledge', text), text);
  for (const text of sampleMessagesFor('requests', ['quote'])) assert.ok(k.intentFor('requests', text), text);
});

test('a saved draft carries its configuration and refined problem into the workspace', async () => {
  const s = k.emptyWorkspace();
  const c = await medline();
  const d = { ...k.blankDraft(), client: c, templateId: 'requests', caps: { requests: [...k.defaultCapabilities(t('requests')), 'quote'] }, problems: { requests: 'Quotes take days.' } };
  const dest = k.saveDraft(s, d);
  const w = s.work[0];
  assert.match(dest, /^projects\/.+\/discover/);
  assert.ok(w.config.capabilities.includes('quote'));
  assert.equal(w.problem, 'Quotes take days.');
  assert.equal(s.projects[0].problem, 'Quotes take days.');
  k.recordTests(w, t('requests'));
  assert.equal(k.deployable(w), false, 'saving connects nothing: setup and access happen in Deliver');
  sandboxSetup(w, t('requests'), s.clients[0]);
  k.recordTests(w, t('requests'));
  assert.ok(k.deployable(w), 'the sample setup passes every critical test, including the quote extension');
  const projects = s.projects.length;
  const again = k.saveDraft(s, d);
  assert.match(again, /\?resumed$/, 'the same client and solution reopen the existing project instead of a new-project welcome');
  assert.equal(s.projects.length, projects, 'nothing is duplicated');
});

test('developer consultation and implementation assistance can be combined, and each fee counts once', () => {
  const tpl = t('requests');
  const caps = k.defaultCapabilities(tpl);
  const base = k.defaultEstimate(tpl);
  const consult = k.economics(tpl, caps, k.withHelp(base, 'consultation', true));
  const impl = k.economics(tpl, caps, k.withHelp(base, 'implementation', true));
  const both = k.economics(tpl, caps, k.withHelp(k.withHelp(base, 'consultation', true), 'implementation', true));
  assert.equal(both.assistanceFee, consult.consultFee + impl.implFee);
  assert.equal(both.agencyHours, impl.agencyHours, 'implementation still replaces the delivered share of your hours');
  assert.equal(both.oneTimeCost, impl.oneTimeCost + consult.consultFee);
  const off = k.withHelp(k.withHelp(base, 'consultation', true), 'consultation', false);
  assert.equal(k.economics(tpl, caps, off).assistanceFee, 0);
  assert.equal(off.builder, 'team');
  assert.deepEqual(k.helpOf({ builder: 'consultation' }), { consultation: true, implementation: false }, 'older records keep their single choice');
});

test('elapsed time is formatted from the measured value', () => {
  assert.equal(k.formatDuration(14_000), '14 seconds');
  assert.equal(k.formatDuration(61_000), '1 minute 1 second');
  assert.equal(k.formatDuration(3_720_000), '1 hour 2 minutes');
});

test('scenario tests run the scripted conversation for every template and pass by default', () => {
  for (const tpl of k.templates) {
    const s = k.emptyWorkspace();
    const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple', website: 'maple.example' });
    const w = k.startWork(s, c.id, tpl);
    const results = k.runTests(w, tpl);
    for (const r of results.filter(x => x.group === 'Edge cases' || x.id === 'scenario-journey')) assert.ok(r.passed, tpl.id + ': ' + r.name + ' — ' + r.actual);
    assert.ok(results.find(x => x.id === 'scenario-journey').trace, 'execution details are recorded');
  }
});

test('an injected tool failure is caught by the failure scenario, not hidden', () => {
  const tpl = t('leads');
  const c = k.suiteContext(tpl, k.defaultCapabilities(tpl), 'A', true);
  const failure = k.runScenarios(c).find(x => x.id === 'scenario-failure');
  assert.ok(failure.trace.failed, 'the scenario really injected a failure');
  assert.ok(failure.passed, 'and the assistant handled it');
});

test('deployments are per environment; only Production counts as live for billing', () => {
  const { w } = readyToDeploy();
  const tpl = t('shopify');
  const staging = k.beginDeploy(w, 'staging');
  while (staging.status === 'deploying') k.advanceDeploy(w, staging.version, false);
  assert.equal(k.liveRelease(w), undefined, 'staging is not production');
  assert.ok(k.liveRelease(w, 'staging'));
  const prod = k.beginDeploy(w, 'production');
  assert.ok(prod, 'the same configuration can still go to production');
  while (prod.status === 'deploying') k.advanceDeploy(w, prod.version, false);
  assert.equal(k.liveRelease(w).version, prod.version);
  assert.equal(k.liveRelease(w, 'staging').status, 'live', 'production does not supersede staging');
  assert.equal(k.verified(prod), false, 'not verified until checked');
  k.verifyRelease(w, tpl, prod);
  assert.ok(k.verified(prod));
});

test('verification reports a mismatch when the deployed configuration was not the tested one', () => {
  const { w } = readyToDeploy();
  const tpl = t('shopify');
  const r = k.beginDeploy(w);
  while (r.status === 'deploying') k.advanceDeploy(w, r.version, false);
  w.config.assistantName = 'Changed';
  k.recordTests(w, tpl);
  k.verifyRelease(w, tpl, r);
  assert.equal(k.verified(r), false);
});

test('the sample setup for a new solution genuinely passes every test, for every template', () => {
  for (const tpl of k.templates) {
    const s = k.emptyWorkspace();
    const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple', website: 'maple.example' });
    const w = k.startWork(s, c.id, tpl);
    assert.equal(k.deployable((k.recordTests(w, tpl), w)), false, tpl.id + ': an unconfigured solution is blocked');
    sandboxSetup(w, tpl, c);
    k.recordTests(w, tpl);
    const failed = w.tests.results.filter(r => !r.passed);
    assert.deepEqual(failed.map(r => r.name), [], tpl.id);
  }
});

test('project billing counts only verified production; everything else is projected', () => {
  const { s, w } = readyToDeploy();
  const tpl = t('shopify');
  k.normalizeWorkspace(s);
  const p = k.projectOf(s, w);
  assert.equal(k.projectLedger(s, p.id).actual.monthlyRevenue, 0);
  assert.ok(k.projectLedger(s, p.id).projected.monthly > 0);
  const r = k.beginDeploy(w);
  while (r.status === 'deploying') k.advanceDeploy(w, r.version, false);
  assert.equal(k.projectLedger(s, p.id).actual.monthlyRevenue, 0, 'a live but unverified release earns nothing yet');
  k.verifyRelease(w, tpl, r);
  const after = k.projectLedger(s, p.id);
  assert.equal(after.actual.monthlyRevenue, after.projected.monthly, 'a verified release counts');
});

test('rule values read naturally, and the brief and estimate are built from the project', () => {
  const rules = t('requests').rules ?? [];
  const money = rules.find(r => r.unit === '$');
  if (money) assert.match(k.ruleText(money, 1500), /^\$1,500$/);
  const pct = rules.find(r => r.unit === '%');
  if (pct) assert.equal(k.ruleText(pct, 10), '10%');
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore Medical Supply', website: 'lakeshore.example' });
  const p = k.createProject(s, c.id, ['knowledge', 'requests']);
  const md = k.briefMarkdown(s, p);
  assert.match(md, /^# /);
  for (const w of k.components(s, p)) assert.ok(md.includes(t(w.templateId).name) || md.includes(p.name), w.templateId);
  assert.match(md, /illustrative|published/i);
  assert.doesNotMatch(md, /contract|negotiat/i);
  const est = k.estimateRows(s, p);
  assert.equal(est.rows.length, 2);
  assert.equal(est.setup, est.rows.reduce((n, r) => n + r.setup, 0));
  const pdf = k.pdfFromMarkdown(md);
  assert.equal(pdf.type, 'application/pdf');
  assert.ok(pdf.size > 500);
});

test('a project runs through four stages, Discover → Sell → Deliver → Live, and old links map forward', () => {
  assert.deepEqual(k.phases, ['discover', 'sell', 'deliver', 'live']);
  for (const ph of k.phases) assert.ok(k.phaseOutcome[ph] && k.phaseSteps[ph].length, ph + ' has an outcome and steps');
  assert.deepEqual(k.phaseSteps.discover.map(x => x.id), ['client', 'questions', 'understanding', 'solutions', 'scope']);
  assert.deepEqual(k.phaseSteps.sell.map(x => x.id), ['economics', 'proposal', 'approval']);
  assert.deepEqual(k.phaseSteps.deliver.map(x => x.id), ['setup', 'build', 'test', 'review', 'deploy', 'verify']);
  assert.deepEqual(k.phaseSteps.live.map(x => x.id), ['overview', 'analytics', 'versions', 'monitoring', 'configuration', 'access', 'usage', 'history']);
  assert.deepEqual(k.legacyPhase('design', 'preview'), { phase: 'discover', step: 'solutions' });
  assert.deepEqual(k.legacyPhase('design', 'integrations'), { phase: 'discover', step: 'scope' });
  assert.deepEqual(k.legacyPhase('discover', 'context'), { phase: 'discover', step: 'client' });
  assert.deepEqual(k.legacyPhase('discover', 'problem'), { phase: 'discover', step: 'understanding' });
  for (const old of ['build', 'test', 'review', 'deploy', 'verify']) assert.deepEqual(k.legacyPhase(old, ''), { phase: 'deliver', step: old }, 'the eight-phase ' + old);
  assert.deepEqual(k.legacyPhase('deliver', 'preview'), { phase: 'deliver', step: 'review' });
  assert.deepEqual(k.legacyPhase('deliver', 'earnings'), { phase: 'sell', step: 'economics' });
  assert.deepEqual(k.legacyPhase('deliver', 'maintain'), { phase: 'live', step: 'overview' });
  assert.deepEqual(k.legacyPhase('manage', 'logs'), { phase: 'live', step: 'monitoring' });
  assert.deepEqual(k.legacyPhase('manage', 'billing'), { phase: 'live', step: 'usage' });
  assert.deepEqual(k.legacyPhase('manage'), { phase: 'live', step: 'overview' });
  assert.deepEqual(k.legacyPhase('sell', 'agree'), { phase: 'sell', step: 'proposal' });
  assert.deepEqual(k.legacyPhase('sell', 'kit'), { phase: 'sell', step: 'proposal' });
  assert.equal(k.legacyPhase('sell', 'economics'), undefined, 'current locations are left alone');
  assert.deepEqual(k.stageAt('preview'), { phase: 'deliver', step: 'review' });
  assert.equal(k.stepStage('review'), 'preview');
  assert.ok(k.perComponent.includes('setup') && !k.perComponent.includes('economics'), 'pricing is per project, setup per solution');
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore Medical Supply', website: 'lakeshore.example' });
  const p = k.createProject(s, c.id, ['knowledge']);
  const q = k.createProject(s, c.id, ['leads']);
  const r = k.createProject(s, c.id, ['requests']);
  p.phase = 'design'; p.step = 'scope';
  q.phase = 'manage'; q.step = 'releases';
  r.phase = 'retired'; r.step = 'x';
  k.normalizeWorkspace(s);
  assert.deepEqual([p.phase, p.step], ['discover', 'scope'], 'a stored Design phase opens in Discover');
  assert.deepEqual([q.phase, q.step], ['live', 'versions']);
  assert.deepEqual([r.phase, r.step], ['discover', 'client'], 'an unknown phase starts at the beginning');
});

test('discovery questions are generated from what is unknown and stop when no answer would change anything', () => {
  const vague = facts({ name: 'Maple' });
  const first = k.discoveryQuestions(vague, {}, []);
  assert.equal(first[0]?.q.id, 'effort', 'with no strong match, it asks which work matters most');
  assert.ok(first.every(x => x.why), 'every question says why it matters');
  const tpl = t('requests');
  const comps = [{ templateId: 'requests', caps: k.defaultCapabilities(tpl), systems: {} }];
  const scoped = k.discoveryQuestions(vague, {}, comps);
  assert.ok(!scoped.some(x => x.q.id === 'effort'), 'once a solution is chosen, it doesn’t ask what to build');
  const systems = scoped.filter(x => x.integration);
  assert.equal(systems.length, k.requiredIntegrations(tpl, comps[0].caps).length, 'one question per system the scope needs');
  const answers = { [systems[0].q.id]: 'custom:HomeGrown ERP' };
  const open = k.openQuestions(vague, answers, comps);
  assert.ok(!open.some(x => x.q.id === systems[0].q.id), 'an answered question is no longer open');
  assert.ok(k.discoveryQuestions(vague, answers, comps).some(x => x.q.id === systems[0].q.id), 'but stays in the list so going back shows it');
  assert.ok(!k.openQuestions(vague, {}, comps, [systems[1].q.id]).some(x => x.q.id === systems[1].q.id), 'a skipped question is not asked again');
  const known = [{ ...comps[0], systems: Object.fromEntries(systems.map(x => [x.integration, 'Known'])) }];
  assert.ok(!k.openQuestions(vague, {}, known).some(x => x.integration), 'systems already in the scope are not asked about');
  const all = Object.fromEntries(k.discoveryQuestions(vague, {}, comps).map(x => [x.q.id, 'unsure']));
  assert.deepEqual(k.openQuestions(vague, all, comps), [], 'it stops when everything has been answered');
});

/* Proposals and approval */

const scoped = (ids = ['knowledge']) => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore Medical Supply', website: 'lakeshore.example' });
  const p = k.createProject(s, c.id, ids);
  p.clientConfirmed = p.problemConfirmed = p.solutionsConfirmed = 'now';
  p.designed = { at: 'now', scope: k.scopeFingerprint(s, p) };
  return { s, p, works: k.components(s, p) };
};

test('proposals are versioned: drafts update in place, shared versions are kept, and only changed assets regenerate', () => {
  const { s, p, works } = scoped();
  const v1 = k.generateProposal(s, p);
  assert.equal(v1.version, 1);
  assert.equal(k.generateProposal(s, p), v1, 'generating again with nothing changed does nothing');
  works[0].estimate = { ...works[0].estimate, setupPrice: 5000 };
  const draft = k.generateProposal(s, p);
  assert.equal(draft.version, 1, 'an unshared draft is updated, not versioned');
  assert.equal(draft.setup, 5000);
  assert.equal(p.proposals.length, 1);
  k.shareProposal(p);
  assert.ok(v1.sharedAt && k.decisionOf(v1) === 'awaiting');
  assert.equal(k.generateProposal(s, p).version, 1, 'sharing alone doesn’t create a version');
  const before = v1.keys;
  works[0].estimate = { ...works[0].estimate, setupPrice: 5500 };
  const v2 = k.generateProposal(s, p);
  assert.equal(v2.version, 2);
  assert.equal(p.proposals.length, 2);
  assert.equal(p.proposals[0].setup, 5000, 'the shared version keeps what the client saw');
  const changed = k.changedAssets(before, v2.keys);
  assert.ok(changed.includes('estimate') && changed.includes('brief'));
  assert.ok(!changed.includes('video') && !changed.includes('demo'), 'a price change leaves the video and the experience alone');
  assert.match(v2.brief, /v2|version 2/i);
  assert.doesNotMatch(v2.brief, /contract|signature|negotiat/i);
});

test('only an approval of the latest shared version records the agreement; a later price change makes it stale', () => {
  const { s, p, works } = scoped();
  k.generateProposal(s, p);
  k.recordDecision(s, p, 'approved');
  assert.equal(p.agreement, undefined, 'nothing is approved before it is shared');
  k.shareProposal(p);
  k.recordDecision(s, p, 'changes', { note: 'Lower setup' });
  assert.equal(p.agreement, undefined);
  assert.equal(k.projectNext(s, p).label, 'Revise the proposal');
  k.recordDecision(s, p, 'approved', { evidence: 'Email, 3 Dec' });
  assert.ok(k.approved(s, p));
  assert.equal(k.latestProposal(p).decision.evidence, 'Email, 3 Dec');
  works[0].estimate = { ...works[0].estimate, setupPrice: k.projectTotals(s, p).setup + 500 };
  assert.equal(k.agreementStale(s, p), true, 'changing the price after approval needs approval again');
  assert.equal(k.approved(s, p), false);
  assert.equal(k.phaseDone(s, p).sell, false);
  assert.equal(k.projectNext(s, p).phase, 'sell');
});

test('a partial approval keeps the approved part and moves the rest to its own project', () => {
  const { s, p, works } = scoped(['knowledge', 'requests']);
  const [kw, rw] = works;
  const kt = t(kw.templateId);
  const optional = kt.capabilities.find(c => !c.core && !kw.config.capabilities.includes(c.id));
  kw.config.capabilities = [...kw.config.capabilities, optional.id];
  p.designed = { at: 'now', scope: k.scopeFingerprint(s, p) };
  k.generateProposal(s, p);
  k.shareProposal(p);
  const v = k.applyPartialApproval(s, p, { workIds: [kw.id], capabilities: { [kw.id]: kw.config.capabilities.filter(id => id !== optional.id) } }, { evidence: 'Call notes' });
  assert.equal(v.version, 2);
  assert.equal(p.proposals[0].decision.status, 'partial');
  assert.deepEqual(p.proposals[0].decision.approvedItems, [kw.id]);
  assert.equal(v.decision.status, 'approved');
  assert.equal(p.agreement.proposal, 2);
  assert.ok(k.approved(s, p));
  assert.deepEqual(p.componentIds, [kw.id]);
  assert.ok(!kw.config.capabilities.includes(optional.id), 'the capability they didn’t approve is switched off');
  assert.ok(p.changes.some(x => x.text.includes(optional.name)), 'and the change is recorded so it can be undone');
  const moved = k.projectOf(s, rw);
  assert.ok(moved && moved.id !== p.id, 'nothing is lost');
  assert.deepEqual([moved.phase, moved.step], ['sell', 'economics']);
  assert.equal(moved.agreement, undefined);
});

/* Deliver */

test('a build reports exactly what stops it, with the fix for each', () => {
  const tpl = t('requests');
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple', website: 'maple.example' });
  const w = k.startWork(s, c.id, tpl);
  w.config.capabilities = [...k.defaultCapabilities(tpl), 'quote'];
  const [a, b, cc] = k.requiredIntegrations(tpl, w.config.capabilities);
  assert.ok(a && b && cc, 'the requests desk with quotes needs three systems');
  w.config.assistantName = '  ';
  w.config.connections = { [a.id]: 'unavailable', [cc.id]: 'requested' };
  w.config.systems = { [b.id]: 'HomeGrown ERP' };
  const run = k.runBuild(w, tpl, c);
  const step = id => run.steps.find(x => x.id === id);
  assert.equal(run.ok, false);
  assert.deepEqual([step('config').status, step('config').fix], ['failed', 'setup'], 'an empty name is a setup fix');
  assert.deepEqual([step('conn-' + a.id).status, step('conn-' + a.id).fix], ['failed', 'scope'], 'an unavailable system changes the scope');
  assert.deepEqual([step('conn-' + b.id).status, step('conn-' + b.id).fix], ['failed', 'custom'], 'an unknown system needs a custom connector');
  assert.deepEqual([step('conn-' + cc.id).status, step('conn-' + cc.id).fix], ['blocked', 'setup'], 'a pending access request waits');
  assert.match(step('conn-' + cc.id).detail, /grant access/);
  assert.equal(step('assemble').status, 'blocked', 'nothing is assembled while a step fails');
  assert.equal(k.deliveryPath(tpl, w), 'custom');
  w.config.connections = {};
  w.config.systems = {};
  w.config.assistantName = 'Maple assistant';
  assert.equal(k.runBuild(w, tpl, c).steps.find(x => x.id === 'conn-' + a.id).status, 'blocked', 'not connected yet');
  sandboxSetup(w, tpl, c);
  const good = k.recordBuild(w, tpl, c);
  assert.ok(good.ok && good.steps.every(x => x.status === 'done'));
  assert.ok(k.built(w));
  w.config.assistantName = 'Renamed';
  assert.equal(k.built(w), false, 'a configuration change needs a new build');
});

test('the sample client is recognised as a demonstration, and paid extras are never on by default', () => {
  // agentkit: the server marks the one sample business (Q-V4); the flag alone decides, there is no prepared host to match.
  assert.equal(k.isSampleDraft({ ...k.blankDraft(), client: { ...supplierFacts(), sample: true } }), true);
  assert.equal(k.isSampleDraft({ ...k.blankDraft(), client: { ...supplierFacts(), sample: false } }), false, 'typing the same site is a real read');
  for (const developers of ['no', 'some', 'yes']) {
    for (const tpl of k.templates) {
      const s = k.emptyWorkspace();
      s.agency = { ...s.agency, developers };
      const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple', website: 'maple.example' });
      const p = k.createProject(s, c.id, [tpl.id]);
      const extras = k.extrasFor(s, p);
      assert.ok(extras.length, tpl.id + ' offers optional extras');
      for (const x of extras) assert.equal(x.on, false, `${tpl.id} · ${x.label} is not preselected (developers: ${developers})`);
      const e = k.components(s, p)[0].estimate;
      assert.equal(k.economics(tpl, k.components(s, p)[0].config.capabilities, e).assistanceFee, 0, tpl.id + ' starts without assistance fees');
    }
  }
});

test('a rejected proposal put on hold or closed keeps the project, its solutions and its history, and can be reversed', () => {
  const { s, p: j } = awaitingProject();
  const count = s.projects.length, works = k.components(s, j).map(w => w.id), versions = j.proposals.length;
  // On hold: declined, still active
  k.recordDecision(s, j, 'declined', { note: 'No budget until April' });
  assert.equal(k.decisionOf(k.latestProposal(j)), 'declined');
  assert.equal(k.latestProposal(j).decision.note, 'No budget until April');
  assert.ok(!j.archived, 'on hold stays among active projects');
  assert.equal(j.agreement, undefined);
  assert.equal(k.approved(s, j), false, 'a rejected proposal never opens delivery');
  assert.deepEqual([k.projectNext(s, j).phase, k.projectNext(s, j).step], ['sell', 'approval']);
  // Closed: declined and archived; nothing is deleted
  j.archived = new Date().toISOString();
  assert.equal(s.projects.length, count);
  assert.deepEqual(k.components(s, j).map(w => w.id), works, 'the solutions stay with the project');
  assert.equal(j.proposals.length, versions, 'every version is kept');
  // Reversed: restored, and the client approves after all
  delete j.archived;
  k.recordDecision(s, j, 'approved', { evidence: 'Call, 9 Jan' });
  assert.ok(k.approved(s, j));
  assert.equal(j.agreement.proposal, k.latestProposal(j).version);
  assert.equal(k.projectNext(s, j).phase, 'deliver');
});

test('requested changes record the note and never progress to delivery; the revision is a new version', () => {
  const { s, p, works } = scoped();
  k.generateProposal(s, p);
  k.shareProposal(p);
  k.recordDecision(s, p, 'changes', { note: 'Spanish replies before go-live' });
  assert.equal(p.agreement, undefined);
  assert.equal(k.approved(s, p), false);
  assert.deepEqual([k.projectNext(s, p).phase, k.projectNext(s, p).step], ['sell', 'approval']);
  assert.equal(k.phaseDone(s, p).sell, false);
  works[0].estimate = { ...works[0].estimate, setupPrice: k.projectTotals(s, p).setup - 250 };
  const v2 = k.generateProposal(s, p);
  assert.equal(v2.version, 2, 'the revision is the next version');
  assert.equal(k.decisionOf(p.proposals[0]), 'changes', 'v1 keeps the request for changes');
  assert.equal(p.proposals[0].decision.note, 'Spanish replies before go-live');
  assert.equal(k.approved(s, p), false, 'still nothing to deliver until v2 is approved');
  k.shareProposal(p);
  k.recordDecision(s, p, 'approved');
  assert.equal(p.agreement.proposal, 2);
});

/* Weekend AI Studios onboarding */

test('the client name is inferred from the read and falls back to the domain', () => {
  assert.equal(k.inferName({ status: 'read', title: 'Harbourline Health Insurance - Buy Medical, Accident and Travel Insurance Policies', siteName: 'Harbourline Health', at: '' }, 'harbourline.example'), 'Harbourline Health');
  assert.equal(k.inferName({ status: 'read', siteName: 'Lakeshore Medical Supply', at: '' }, 'lakeshore.example'), 'Lakeshore Medical Supply');
  assert.equal(k.inferName(undefined, 'https://www.fernwood-outdoor.com/shop'), 'Fernwood Outdoor');
  assert.equal(k.inferName({ status: 'read', title: 'Welcome', at: '' }, 'acme.io'), 'Acme');
  assert.equal(k.inferName(undefined, 'brightsmiles.co.uk'), 'Brightsmiles', 'second-level country suffixes are not the name');
  assert.equal(k.inferName(undefined, 'https://shop.harbor-dental.com.au'), 'Harbor Dental');
  assert.equal(k.inferName(undefined, 'example.co'), 'Example');
});

test('the consultation desk qualifies a structured enquiry, routes it to the right advisor and books only after confirmation', () => {
  const t = k.templateById('leads');
  const client = { name: 'Harbourline Health', host: 'harbourline.example', kind: 'insurance' };
  const ctx = { t, client, caps: k.capabilitiesFor(t, { ...k.blankClient(), name: 'Harbourline Health', website: 'harbourline.example', site: insurerRead() }), assistantName: 'Harbourline Health assistant', approval: true };
  const fields = k.enquiryForm(ctx);
  assert.deepEqual(fields.map(f => f.id), ['cover', 'members', 'parents', 'sum', 'needs', 'city', 'when']);
  const values = Object.fromEntries(fields.map(f => [f.id, f.value]));
  let chat = k.startDemo(ctx);
  chat = k.act(ctx, chat, { action: k.enquiryAction({ ...values, cover: 'parents' }), label: 'My parents' });
  const slots = chat.messages.at(-1).widget;
  assert.equal(slots.type, 'slots');
  assert.match(slots.title, /Arjun Mehta/, 'parents are routed to the senior plans advisor');
  const trace = chat.messages.at(-1).trace;
  assert.ok(trace.steps.some(s => s.tool === 'score_lead') && typeof trace.ms === 'number', 'the run is traced and measured');
  chat = k.act(ctx, chat, { action: slots.slots[0].action, label: slots.slots[0].label });
  assert.equal(chat.messages.at(-1).widget.type, 'confirm', 'nothing is booked before a person confirms');
  chat = k.act(ctx, chat, { action: chat.messages.at(-1).widget.confirm.action, label: 'Confirm' });
  const done = chat.messages.at(-1).widget;
  assert.equal(done.type, 'done');
  assert.equal(done.title, 'Consultation booked');
  assert.ok(done.lines.some(([key, value]) => key === 'Advisor' && value.startsWith('Arjun Mehta')));
  const family = k.act(ctx, k.startDemo(ctx), { action: k.enquiryAction(values), label: 'Family' }).messages.at(-1).widget;
  assert.match(family.title, /Priya Raman/, 'a family enquiry goes to the family health advisor');
});

test('the policy assistant cites checked public guidance and does not invent policy coverage', () => {
  const t = k.templateById('knowledge');
  const site = insurerRead();
  const caps = k.capabilitiesFor(t, { ...k.blankClient(), name: 'Harbourline Health', website: 'harbourline.example', site });
  assert.ok(caps.includes('policy'));
  const ctx = { t, client: { name: 'Harbourline Health', host: 'harbourline.example', kind: 'insurance' }, caps, assistantName: 'Harbourline Health assistant', approval: true };
  const chat = k.act(ctx, k.startDemo(ctx), { action: k.startDemo(ctx).messages[0].chips[0].action, label: 'Is maternity covered?' });
  const w = chat.messages.at(-1).widget;
  assert.equal(w.type, 'policy');
  assert.ok(w.sources.every(s => s.url.startsWith('sandbox://sample-insurer/') && s.checked), 'citations link to the labelled sample insurer’s passages');
  assert.ok(w.caveat && w.points.every(p => !/\d+\s*(months|years)\b.*\bcovered\b/i.test(p.detail)), 'general guidance with a caveat, no personal terms');
  assert.match(chat.messages.at(-1).text, /can’t confirm/i);
  assert.doesNotMatch(chat.messages.at(-1).text, /covered after \d+ months/i);
});

test('every template has a five-act scene and a guided walkthrough', () => {
  for (const tpl of k.templates) for (const caps of [k.defaultCapabilities(tpl), allCaps(tpl)]) {
    const s = k.sceneFor(tpl, caps, 'Harbourline Health');
    for (const key of ['title', 'detail', 'experience', 'guidance', 'execution', 'outcome']) assert.ok(s[key], `${tpl.id}.${key}`);
    assert.ok(s.item.title && s.item.label, tpl.id + ' scene item');
  }
  const t = k.templateById('leads');
  const ctx = { t, client: { name: 'Harbourline Health', host: 'harbourline.example', kind: 'insurance' }, caps: k.defaultCapabilities(t), assistantName: 'a', approval: true };
  assert.deepEqual(k.guideFor(ctx).map(s => s.action.split(':')[0]), ['enquiry', 'ins', 'ins', 'ins', 'slot', 'confirm'], 'enquiry, options, a policy question, then the booking');
});

test('the office quote recalculates when the workstations or quantities change', () => {
  const tpl = k.templateById('requests');
  const x = { t: tpl, client: { name: 'Fernwood Office', host: 'fernwood.example', kind: 'furnishing' }, caps: ['quote'], approval: true };
  const base = k.quoteDefaults(x);
  assert.equal(base.seats, 24);
  const a = k.priceQuote(x, base);
  const more = k.withSeats(base, 30);
  assert.equal(more.lines.find(l => l.sku === 'DSK-1680').qty, 30);
  assert.equal(more.lines.find(l => l.sku === 'SRV-DLV').qty, 1, 'delivery does not scale');
  const b = k.priceQuote(x, more);
  assert.ok(b.subtotal > a.subtotal);
  assert.equal(b.subtotal, more.lines.reduce((s, l) => s + l.qty * l.price, 0));
  assert.equal(a.status, 'review', '15% is above the rep limit, so a manager approves');
  const drafted = k.draftQuote(x, k.reviewQuote(x, a, 'approve'));
  assert.equal(drafted.status, 'drafted');
  assert.ok(drafted.traces.every(tr => typeof tr.ms === 'number'), 'durations are measured');
  assert.equal(k.priceQuote(x, { ...base, lines: base.lines.map(l => ({ ...l, qty: 0 })) }).status, 'invalid', 'an empty quote is not priced');
});

test('every template has the standard demo fields, with no estimates', () => {
  for (const tpl of k.templates) for (const caps of [k.defaultCapabilities(tpl), allCaps(tpl)]) {
    const s = k.storyFor(tpl, caps);
    for (const key of ['actor', 'trigger', 'action', 'logic', 'artifact', 'human']) assert.ok(s[key], `${tpl.id}.${key}`);
    assert.ok(s.before.length >= 3 && s.after.length >= 2 && s.prerequisites.length, tpl.id);
    assert.doesNotMatch(JSON.stringify(s), /\d+\s?%|\$\d|hours? saved|save[sd]? \d/i, tpl.id + ' states no savings');
    assert.match(k.signalFor(tpl, caps, 'Harbourline Health'), /^AI could help /, tpl.id + ' signal is a possibility');
  }
  assert.deepEqual(k.storyFor(k.templateById('requests'), ['quote']).before, ['Customer requirements', 'Find products', 'Check pricing', 'Prepare quotation']);
});

test('the questionnaire is gone from onboarding and old links move forward', () => {
  assert.ok(!k.v34DraftStages.includes('questions'));
  assert.equal(k.legacyStages.questions, 'opportunities');
  assert.equal(k.normalizeDraftV34({ ...k.blankDraft(), stage: 'questions' }).stage, 'opportunities');
});

const insuranceContext = (id = 'leads') => {
  const t = k.templateById(id);
  const client = {...k.blankClient(), name:'Harbourline Health', website:'harbourline.example', site:insurerRead()};
  return { t, client:k.demoClientFor(client), caps:k.capabilitiesFor(t,client), assistantName:'Harbourline Health assistant', approval:true };
};
const sendInsurance = (c, state, input, options) => k.act(c,state,typeof input === 'string' ? {text:input} : input,options);
const enquiryValues = c => Object.fromEntries(k.enquiryForm(c).map(f=>[f.id,f.value]));

test('insurance exploration retains corrections, cited comparisons and explicit uncertainty across turns', () => {
  const c=insuranceContext();
  let s=k.startDemo(c);
  s=sendInsurance(c,s,'I need cover for my family of four in Chennai');
  assert.match(s.memory.enquiry,/cover=family/);
  s=sendInsurance(c,s,'Actually, change to my parents in Mumbai, 25 lakh');
  assert.match(s.memory.enquiry,/cover=parents/); assert.match(s.memory.enquiry,/city=Mumbai/); assert.match(s.memory.enquiry,/members=2/);
  s=sendInsurance(c,s,'Compare the categories');
  assert.ok(s.messages.some(m=>m.widget?.type==='options'));
  assert.equal(s.messages.at(-1).widget.options[0].id,'senior','the category for parents comes first because the customer asked about parents');
  assert.ok(s.messages.at(-1).widget.sources.every(v=>v.url.startsWith('sandbox://sample-insurer/')));
  s=sendInsurance(c,s,'What about waiting periods?');
  assert.match(s.messages.at(-1).text,/exact plan/);
  s=sendInsurance(c,s,'Are you sure my claim will be paid?');
  assert.match(s.messages.at(-1).text,/can’t guarantee/);
  s=sendInsurance(c,s,'Does an experimental gene therapy qualify under my contract?');
  assert.match(s.messages.at(-1).text,/don’t have enough verified information/);
  assert.match(s.memory.enquiry,/city=Mumbai/);
});

test('insurance booking, rescheduling and cancellation commit once, retain state and survive confirmation failures', () => {
  const c=insuranceContext(); let s=k.startDemo(c);
  s=sendInsurance(c,s,{action:k.enquiryAction(enquiryValues(c)),label:'Send enquiry'});
  s=sendInsurance(c,s,{action:'slot:0'});
  const confirm=s.messages.at(-1).widget.confirm.action;
  assert.equal(s.memory.bookingStatus,undefined);
  s=sendInsurance(c,s,{action:confirm},{fail:true});
  assert.equal(s.traces.at(-1).failed,true); assert.equal(s.memory.bookingStatus,undefined); assert.ok(s.memory['pending:booking']);
  s=sendInsurance(c,s,{action:confirm});
  assert.equal(s.memory.bookingStatus,'booked'); assert.match(s.memory.booking,/Tue 11:00/);
  const version=s.memory.bookingVersion;
  s=sendInsurance(c,s,{action:confirm}); assert.equal(s.memory.bookingVersion,version,'duplicate confirmations do not create appointments');
  s=sendInsurance(c,s,'Change my appointment time');
  assert.equal(s.messages.at(-1).widget.type,'slots');
  s=sendInsurance(c,s,{action:'slot:1'}); assert.match(s.memory.booking,/Tue 11:00/,'old booking persists before confirmation');
  s=sendInsurance(c,s,{action:'confirm:booking'}); assert.match(s.memory.booking,/Thu 15:00/);
  s=sendInsurance(c,s,'Cancel my appointment');
  assert.equal(s.memory.bookingStatus,'booked');
  s=sendInsurance(c,s,{action:'confirm:cancel-booking'}); assert.equal(s.memory.bookingStatus,'cancelled'); assert.ok(s.memory.enquiry);
  s=sendInsurance(c,s,'Cancel my appointment'); assert.match(s.messages.at(-1).text,/no confirmed appointment/);
});

test('insurance guards invalid enquiries, stale slots and stops pending actions when requirements change', () => {
  const c=insuranceContext(); let s=k.startDemo(c);
  s=sendInsurance(c,s,{action:'slot:1'}); assert.equal(s.memory.bookingStatus,undefined); assert.match(s.messages.at(-1).text,/no longer available/);
  s=sendInsurance(c,s,{action:k.enquiryAction({...enquiryValues(c),members:'200'})});
  assert.equal(s.memory.enquiry,undefined); assert.equal(s.messages.at(-1).widget.type,'enquiry');
  s=sendInsurance(c,s,{action:k.enquiryAction({...enquiryValues(c),when:'exploring'})});
  assert.equal(s.messages.at(-1).widget.type,'table','no appointment implied while just exploring');
  s=sendInsurance(c,s,'Book an advisor consultation'); s=sendInsurance(c,s,{action:'slot:0'});
  s=sendInsurance(c,s,'Actually only me in Delhi');
  assert.equal(s.memory['pending:booking'],undefined); assert.equal(s.memory.offeredSlots,undefined);
  s=sendInsurance(c,s,{action:'confirm:booking'}); assert.equal(s.memory.bookingStatus,undefined);
});

test('insurance changes are applied without restarting, and suggestions follow the state without repeating', () => {
  const c=insuranceContext(); let s=k.startDemo(c);
  const chips=()=>s.messages.at(-1).chips.map(ch=>ch.label);
  s=sendInsurance(c,s,{action:'ins:compare',label:'Compare cover types'});
  assert.equal(s.messages.at(-1).widget.type,'options');
  assert.ok(!chips().includes('Compare cover types'),'a completed action is not suggested again');
  s=sendInsurance(c,s,{action:k.enquiryAction(enquiryValues(c)),label:'Send enquiry'});
  s=sendInsurance(c,s,{action:'cancel:booking'});
  s=sendInsurance(c,s,'Please add my parents too');
  assert.match(s.memory.enquiry,/parents=yes/); assert.match(s.memory.enquiry,/members=6/); assert.match(s.memory.enquiry,/city=Chennai/,'the rest of the enquiry is kept');
  assert.equal(s.messages.at(-1).widget.type,'options','the categories are recalculated for the new household');
  assert.ok(s.messages.at(-1).widget.options.some(o=>o.id==='senior'&&o.fit));
  assert.ok(!chips().includes('Include my parents'));
  s=sendInsurance(c,s,'What is the weather in Mumbai?');
  assert.match(s.memory.enquiry,/city=Chennai/,'an unrelated question does not change requirements');
  s=sendInsurance(c,s,{action:'ins:prefer:floater',label:'I’m interested in family floater'});
  assert.match(s.memory.enquiry,/interest=floater/);
  s=sendInsurance(c,s,'Book a consultation'); assert.match(s.messages.at(-1).widget.title,/Arjun Mehta/,'parents included routes to the senior plans advisor');
  assert.deepEqual(s.messages.at(-1).chips,[],'no suggestions compete with an open calendar');
  s=sendInsurance(c,s,{action:'slot:0'}); s=sendInsurance(c,s,{action:'confirm:booking',label:'Confirm'});
  assert.deepEqual(chips(),['Change my appointment','Cancel my appointment'],'after the outcome only the appointment can be managed; no new tasks are invented');
  s=sendInsurance(c,s,'I want to buy the policy and pay now');
  assert.match(s.messages.at(-1).text,/isn’t part of this sandbox/); assert.equal(s.memory.bookingStatus,'booked');
});

test('insurance questions about a family member never rewrite who needs cover, and explicit comparisons get a side-by-side table', () => {
  const c=insuranceContext(); let s=k.startDemo(c);
  s=sendInsurance(c,s,"We're a family of 4 in Mumbai and want 25 lakh cover");
  assert.match(s.memory.enquiry,/cover=family/); assert.match(s.memory.enquiry,/members=4/);
  s=sendInsurance(c,s,'Actually add my parents too');
  assert.match(s.memory.enquiry,/parents=yes/); assert.match(s.memory.enquiry,/members=6/);
  s=sendInsurance(c,s,'Is diabetes covered for my dad?');
  assert.match(s.memory.enquiry,/cover=family/,'a question about dad is not a change of cover'); assert.match(s.memory.enquiry,/members=6/);
  s=sendInsurance(c,s,'compare floater vs individual for us');
  const table=s.messages.find(m=>m.widget?.type==='compare');
  assert.ok(table,'an explicit comparison is a table'); assert.deepEqual(table.widget.columns,['','Family floater','Individual cover','Cover for parents']);
  assert.equal(s.messages.at(-1).widget.type,'options','the categories follow, so a preference can be recorded');
  assert.doesNotMatch(s.messages.map(m=>m.text).join(' '),/For (my|me and my)/,'the assistant speaks to the customer, not as them');
  s=sendInsurance(c,s,'Just my parents now');
  assert.match(s.memory.enquiry,/cover=parents/,'an explicit statement still changes who needs cover');
});

test('the insurance knowledge tour uses the same sourced answers and confirmed follow-up action', () => {
  const c=insuranceContext('knowledge'); let s=k.startDemo(c);
  for(const step of k.guideFor(c)) s=sendInsurance(c,s,{action:step.action,label:step.label});
  assert.equal(s.messages.at(-1).widget.type,'done');
  assert.equal(s.messages.at(-1).widget.title,'Policy follow-up prepared');
  assert.ok(s.memory.followupTopic);
  assert.ok(s.traces.flatMap(t=>t.steps).some(step=>step.kind==='resource' && step.uri.startsWith('sandbox://sample-insurer/')));
});

test('v30 insurance: a clean start, a blank enquiry on request, and one follow-up question at a time until the enquiry is complete', () => {
  const c=insuranceContext(); let s=k.startDemo(c);
  assert.equal(s.messages.length,1,'only the greeting: no prefilled conversation');
  assert.ok(!s.messages[0].widget,'no widget before it is needed');
  s=sendInsurance(c,s,{action:'ins:start',label:'Find cover for my family'});
  assert.equal(s.messages.at(-1).widget.type,'enquiry','the enquiry appears only when asked for');
  s=k.startDemo(c);
  s=sendInsurance(c,s,'We’re a family of four');
  assert.match(s.memory.enquiry,/cover=family/); assert.match(s.memory.enquiry,/members=4/);
  assert.match(s.messages.at(-1).text,/How much cover/,'the next missing detail is asked');
  assert.deepEqual(s.messages.at(-1).chips.map(ch=>ch.action),['ins:set:sum=5 lakh','ins:set:sum=10 lakh','ins:set:sum=25 lakh']);
  s=sendInsurance(c,s,{action:'ins:set:sum=10 lakh',label:'₹10 lakh'});
  assert.match(s.memory.enquiry,/sum=10 lakh/);
  assert.match(s.messages.at(-1).text,/^Noted\..*Which city/,'a short acknowledgement and the next question, not a table');
  assert.ok(!s.messages.at(-1).widget);
  s=sendInsurance(c,s,{action:'ins:set:city=Mumbai',label:'Mumbai'});
  assert.match(s.memory.enquiry,/city=Mumbai/);
  s=sendInsurance(c,s,{action:'ins:set:city=Atlantis',label:'Atlantis'});
  assert.match(s.memory.enquiry,/city=Mumbai/,'a value outside the supported options is never stored');
});

/* Conversation depth: follow-ups, changes, cancellations and honest limits (generic client, default capabilities) */

const deepCtx = (id, over = {}) => ({ t: t(id), client: { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'general' }, caps: k.defaultCapabilities(t(id)), assistantName: 'Assistant', approval: true, ...over });
/** Sends free text and returns the new state plus the bot replies for that turn. */
const say = (ctx, s, text) => { const n = s.messages.length; const next = k.act(ctx, s, { text }); return [next, next.messages.slice(n + 1)]; };
const generic = /In this demo I can help with things like/;
const ranOk = (s, cap) => s.traces.at(-1).steps.some(st => st.cap === cap && st.status === 'ok');

test('knowledge: a seven-turn session answers follow-ups from the sample passages, admits gaps and cancels its own ticket', () => {
  const ctx = deepCtx('knowledge');
  let s = k.startDemo(ctx), r;
  [s, r] = say(ctx, s, 'What can I expense on a work trip?');
  const first = r.at(-1).text;
  [s, r] = say(ctx, s, 'What about meals?');
  assert.notEqual(r.at(-1).text, first, 'a follow-up is not a repeat of the first answer');
  assert.match(r.at(-1).text, /\$45 a day/);
  assert.deepEqual(r.at(-1).widget.sources.map(x => x.title), ['Lakeshore Medical Supply Travel & Expenses Policy · §2.1']);
  [s, r] = say(ctx, s, 'Is there a limit for hotels?');
  assert.match(r.at(-1).text, /doesn’t cover hotels, so I won’t guess/);
  assert.equal(r.at(-1).widget, undefined, 'no invented source for a gap');
  assert.doesNotMatch(r.at(-1).text, /\$\d/, 'no invented figure');
  assert.ok(r.at(-1).chips.some(ch => ch.action.startsWith('ask:')), 'offers a person');
  [s, r] = say(ctx, s, 'I’ve lost VPN access');
  assert.equal(r.at(-1).widget.type, 'confirm');
  [s, r] = say(ctx, s, 'yes');
  assert.equal(r.at(-1).widget.title, 'Ticket IT-1042 created');
  assert.equal(JSON.parse(s.memory.tickets)[0].status, 'open');
  assert.ok(r.at(-1).chips.some(ch => ch.action === 'cancel-ticket') && !r.at(-1).chips.some(ch => ch.action === 'access'), 'suggestions follow the open ticket');
  [s, r] = say(ctx, s, 'Actually cancel that ticket');
  assert.equal(r.at(-1).widget.type, 'confirm', 'cancelling waits for confirmation like creating');
  assert.equal(JSON.parse(s.memory.tickets)[0].status, 'open', 'nothing changes before confirmation');
  [s, r] = say(ctx, s, 'yes');
  assert.match(r.at(-1).widget.title, /IT-1042 cancelled/);
  assert.equal(JSON.parse(s.memory.tickets)[0].status, 'cancelled');
  [s, r] = say(ctx, s, 'Can you approve my expense?');
  assert.match(r.at(-1).text, /Approvals aren’t something this assistant does/);
  assert.equal(r.at(-1).widget, undefined);
  [s, r] = say(ctx, s, 'Move it to Friday');
  assert.match(r.at(-1).text, /no meeting to move/);
  for (const m of s.messages.filter(m => m.from === 'bot').slice(1)) assert.doesNotMatch(m.text, generic, m.text);
  const figures = s.messages.filter(m => m.from === 'bot').flatMap(m => m.text.match(/\$\d+/g) ?? []);
  assert.ok(figures.every(f => f === '$45'), 'every figure comes from the sample passages');
});

test('knowledge: a ticket not yet confirmed is dropped, and the meeting desk moves and cancels its own meeting', () => {
  const ctx = deepCtx('knowledge');
  let s = k.startDemo(ctx), r;
  [s, r] = say(ctx, s, 'I’ve lost VPN access');
  [s, r] = say(ctx, s, 'cancel that ticket');
  assert.match(r.at(-1).text, /haven’t raised it/);
  assert.ok(!Object.keys(s.memory).some(key => key.startsWith('pending:')) && !s.memory.tickets);
  [s, r] = say(ctx, s, 'Book a meeting with IT');
  assert.equal(r.at(-1).widget.type, 'notice', 'meetings stay off with default capabilities');
  assert.ok(r.at(-1).chips.some(ch => ch.action === 'ticket'), 'says what it can do instead');

  const on = deepCtx('knowledge', { caps: [...k.defaultCapabilities(t('knowledge')), 'meetings'] });
  s = k.startDemo(on);
  [s, r] = say(on, s, 'Book a meeting with IT');
  [s, r] = say(on, s, 'Thursday');
  [s, r] = say(on, s, 'yes');
  assert.equal(s.memory.meeting, 'Thu 10:00');
  [s, r] = say(on, s, 'Can we move it to Friday?');
  assert.match(r.at(-1).text, /no free time for Friday/);
  assert.equal(s.memory.meeting, 'Thu 10:00', 'an unavailable day changes nothing');
  [s, r] = say(on, s, 'yes');
  [s, r] = say(on, s, 'yes');
  assert.equal(s.memory.meeting, 'Wed 14:00');
  [s, r] = say(on, s, 'Cancel the meeting');
  [s, r] = say(on, s, 'yes');
  assert.equal(s.memory.meetingStatus, 'cancelled');
  assert.match(r.at(-1).widget.title, /cancelled/i);
});

test('leads: a seven-turn session books, moves and cancels a booking, with state the outcome reads', () => {
  const ctx = deepCtx('leads');
  let s = k.startDemo(ctx), r;
  [s, r] = say(ctx, s, 'I want to book a consultation');
  [s, r] = say(ctx, s, 'Can I come on Saturday?');
  assert.match(r.at(-1).text, /2 free times for Saturday/);
  [s, r] = say(ctx, s, 'First time');
  assert.deepEqual(r.at(-1).widget.slots.map(x => x.label), ['Sat 10:30', 'Sat 13:00']);
  [s, r] = say(ctx, s, 'The 1pm one');
  assert.equal(r.at(-1).widget.type, 'confirm');
  [s, r] = say(ctx, s, 'yes');
  assert.equal(r.at(-1).widget.title, 'Booking confirmed');
  assert.equal(s.memory.booked, 1);
  assert.ok(r.at(-1).chips.some(ch => ch.action === 'cancel-booking') && !r.at(-1).chips.some(ch => ch.action === 'book'), 'suggestions follow the booking');
  [s, r] = say(ctx, s, 'When is my booking?');
  assert.match(r.at(-1).text, /Sat 13:00 with Sam/);
  [s, r] = say(ctx, s, 'Change it to next week');
  assert.deepEqual(r.at(-1).widget.slots.map(x => x.label), ['Mon 09:00']);
  [s, r] = say(ctx, s, '9am');
  assert.equal(r.at(-1).widget.title, 'Move booking?');
  [s, r] = say(ctx, s, 'yes');
  assert.equal(s.memory.booked, 2);
  assert.ok(r.at(-1).widget.lines.some(([key, v]) => key === 'Changed from' && /Sat 13:00/.test(v)));
  [s, r] = say(ctx, s, 'Cancel my booking');
  [s, r] = say(ctx, s, 'no');
  assert.equal(s.memory.booked, 2, 'declining the cancellation keeps the booking');
  [s, r] = say(ctx, s, 'Cancel my booking');
  [s, r] = say(ctx, s, 'yes');
  assert.equal(s.memory.bookingStatus, 'cancelled', 'outcomeOf drops a cancelled booking');
  assert.match(r.at(-1).widget.title, /cancel/i, 'and never counts a cancellation as a booking');
  [s, r] = say(ctx, s, 'Do you do house calls?');
  assert.match(r.at(-1).text, /don’t see “house calls”/);
  [s, r] = say(ctx, s, 'Can I pay a deposit now?');
  assert.match(r.at(-1).text, /can’t take payments/);
  for (const m of s.messages.filter(m => m.from === 'bot').slice(1)) assert.doesNotMatch(m.text, generic, m.text);
});

test('leads: changing or cancelling with nothing booked says so instead of restarting or handing off', () => {
  const ctx = deepCtx('leads');
  let s = k.startDemo(ctx), r;
  [s, r] = say(ctx, s, 'Change it to next week');
  assert.match(r.at(-1).text, /don’t have a booking/);
  [s, r] = say(ctx, s, 'Cancel my booking');
  assert.match(r.at(-1).text, /don’t have a booking/);
  assert.ok(!s.traces.some(tr => tr.steps.some(st => st.status === 'ok' && ['book', 'crm'].includes(st.cap))));
});

test('shopify: a seven-turn session compares, adds, removes and answers out-of-catalogue questions honestly', () => {
  const ctx = deepCtx('shopify');
  let s = k.startDemo(ctx), r;
  [s, r] = say(ctx, s, 'Show me popular products');
  [s, r] = say(ctx, s, 'Compare the first two');
  assert.equal(r.at(-1).widget.type, 'compare');
  [s, r] = say(ctx, s, 'Which one is lighter?');
  assert.match(r.at(-1).text, /Trail 16 Daypack is the lighter of the two, at 540 g/);
  [s, r] = say(ctx, s, 'Add the cheaper one to my cart');
  assert.deepEqual(r.at(-1).widget.items.map(i => i.title), ['Trail 16 Daypack']);
  assert.ok(!r.at(-1).chips.some(ch => ch.action === 'cart'), 'the add-to-cart starter is not repeated');
  [s, r] = say(ctx, s, 'What is your returns policy?');
  assert.match(r.at(-1).text, /Returns and refunds aren’t something I can answer/);
  assert.equal(r.at(-1).widget, undefined, 'no unrelated product list');
  [s, r] = say(ctx, s, 'Add the Ridge too');
  assert.deepEqual(r.at(-1).widget.items.map(i => i.title), ['Trail 16 Daypack', 'Ridge 22 Daypack']);
  [s, r] = say(ctx, s, 'Remove it from the cart');
  assert.deepEqual(r.at(-1).widget.items.map(i => i.title), ['Trail 16 Daypack'], 'removes, never adds again');
  [s, r] = say(ctx, s, 'Swap the Trail for the bottle');
  assert.deepEqual(r.at(-1).widget.items.map(i => i.title), ['Insulated Bottle 750 ml']);
  [s, r] = say(ctx, s, 'Remove it');
  assert.equal(r.at(-1).widget.items.length, 0);
  assert.equal(s.memory.cartItems, '');
  for (const text of ['Do you ship to Mars?', 'Talk to a person', 'Can I get a discount?']) {
    [s, r] = say(ctx, s, text);
    assert.ok(!r.at(-1).widget, text + ' gets a plain answer');
    assert.doesNotMatch(r.at(-1).text, generic);
  }
});

test('unsupported requests get an honest reply and run nothing consequential', () => {
  const cases = { knowledge: ['Can you approve my expense?', 'Can you pay me back for the trip?'], leads: ['Can you give me a discount?', 'What should I do about my back pain?'], shopify: ['Where is my order?', 'Can I pay with PayPal?'] };
  for (const [id, texts] of Object.entries(cases)) for (const text of texts) {
    const ctx = deepCtx(id);
    const [s, r] = say(ctx, k.startDemo(ctx), text);
    assert.match(r.at(-1).text, /can’t|isn’t something|aren’t something/, id + ': ' + text);
    assert.doesNotMatch(r.at(-1).text, generic);
    assert.ok(!['book', 'crm', 'tickets', 'cart'].some(cap => ranOk(s, cap)), id + ' runs nothing');
  }
});

test('the guided walkthroughs cover the whole scenario, and the follow-ups leave them intact', () => {
  assert.deepEqual(k.tourFor('leads').map(x => x.action), ['book', 'visited:new', 'slot:0', 'confirm:booking']);
  assert.deepEqual(k.tourFor('shopify').map(x => x.action), ['browse', 'compare', 'detail:0', 'add:0']);
  assert.deepEqual(k.tourFor('knowledge', deepCtx('knowledge')).map(x => x.action), ['expense', 'expense-deadline', 'restricted', 'access', 'confirm:ticket']);
  for (const id of ['leads', 'shopify', 'knowledge']) {
    const ctx = deepCtx(id);
    let s = k.startDemo(ctx);
    for (const step of k.guideFor(ctx)) s = k.act(ctx, s, { action: step.action, label: step.label });
    assert.ok(!s.traces.some(tr => tr.failed), id);
    assert.ok(s.messages.at(-1).widget, id + ' ends on a result');
  }
});

/* v31 — success scenarios: the impact CTA follows a journey's finish line (created, completed or closed), never a message count or a keyword. */
const starClient = () => k.demoClientFor({ ...k.blankClient(), name: 'Harbourline Health', website: 'harbourline.example', site: insurerRead() });
const genericClient = { name: 'Lakeshore Medical Supply', host: 'lakeshore.example', kind: 'general' };
const capVariants = t => { const core = t.capabilities.filter(c => c.core).map(c => c.id); const all = t.capabilities.map(c => c.id); return [core, all, k.defaultCapabilities(t), ...t.capabilities.filter(c => !c.core).map(c => all.filter(x => x !== c.id))]; };
const contexts = function* () {
  for (const t of k.templates) for (const caps of capVariants(t)) for (const client of ['leads', 'knowledge'].includes(t.id) ? [genericClient, starClient()] : [genericClient]) for (const approval of [true, false]) yield { t, client, caps, approval };
};
const step31 = (ctx, d, step) => ({ ...d, chat: k.act(ctx, d.chat, { action: step.action, label: step.label }) });

test('every template defines its scenario: context, required information, alternatives, finish lines and the artifact', () => {
  for (const x of contexts()) {
    const d = k.fresh(x, 'A');
    const sc = k.scenarioOf(x, d);
    assert.ok(sc.context && sc.requires.length && sc.alternatives.length && sc.artifact, x.t.id + ' scenario is described');
    assert.ok(sc.finish.length >= 1, x.t.id + ' has a finish line');
    assert.equal(sc.complete, false, x.t.id + ' starts incomplete');
  }
});

test('the guided walkthrough reaches a finish line for every template, client and capability variant, and completion is that finish line', () => {
  for (const x of contexts()) {
    const ctx = { ...x, assistantName: 'A' };
    let d = k.fresh(x, 'A');
    const steps = d.kind === 'chat' ? k.guideFor(ctx) : k.sandboxTour(x);
    const run = (dd, s) => dd.kind === 'chat' ? step31(ctx, dd, s) : k.track(dd, s.apply(dd));
    const id = `${x.t.id}/${x.client.name}/${x.caps.join(',')}/approval=${x.approval}`;
    for (const s of steps) {
      d = run(d, s);
      const sc = k.scenarioOf(x, d);
      assert.equal(sc.complete, sc.finish.some(f => f.reached), id + ': complete exactly when a finish line is reached');
    }
    const sc = k.scenarioOf(x, d);
    assert.ok(sc.complete, `${id}: the walkthrough reaches a finish line (${sc.finish.map(f => f.label).join(' / ')})`);
  }
});

test('a booking straight after the enquiry is a finish line; questions on their own are not', () => {
  const t = k.templateById('leads');
  const x = { t, client: starClient(), caps: k.defaultCapabilities(t), approval: true };
  const ctx = { ...x, assistantName: 'A' };
  let d = k.fresh(x, 'A');
  const guide = k.guideFor(ctx);
  d = step31(ctx, d, guide[0]);
  assert.equal(k.scenarioOf(x, d).complete, false, 'the enquiry alone is not a finish line');
  for (const s of guide.filter(y => y.action.startsWith('ins:') && y.action !== 'ins:book')) d = step31(ctx, d, s);
  assert.equal(k.scenarioOf(x, d).complete, false, 'answers alone are not a finish line');
  let b = step31(ctx, k.fresh(x, 'A'), guide[0]);
  b = step31(ctx, b, { action: 'ins:book', label: 'Talk to an advisor' });
  b = step31(ctx, b, { action: 'slot:0', label: 'Pick' });
  assert.equal(k.scenarioOf(x, b).complete, false, 'a chosen time waiting for confirmation is not a finish line');
  b = step31(ctx, b, { action: 'confirm:booking', label: 'Confirm' });
  const sc = k.scenarioOf(x, b);
  assert.ok(sc.complete, 'enquiry → time → confirm reaches the finish line: ' + sc.finish.map(f => f.label + '=' + f.reached).join(', '));
  assert.equal(sc.reached.id, 'booked');
});

test('repeating one prompt or typing outcome keywords does not reach a finish line', () => {
  const t = k.templateById('knowledge');
  const x = { t, client: genericClient, caps: t.capabilities.map(c => c.id), approval: true };
  const ctx = { ...x, assistantName: 'A' };
  let d = k.fresh(x, 'A');
  const first = k.guideFor(ctx)[0];
  for (let i = 0; i < 8; i++) d = step31(ctx, d, first);
  assert.equal(k.scenarioOf(x, d).complete, false, 'eight identical prompts');
  let e = k.fresh(x, 'A');
  e = { ...e, chat: k.act(ctx, e.chat, { text: 'booked confirmed approved done ticket raised thank you' }) };
  assert.equal(k.scenarioOf(x, e).complete, false, 'keywords alone');
});

test('cancelling a confirmed booking is a journey of its own with its own finish line; withdrawing an unconfirmed time is not', () => {
  const t = k.templateById('leads');
  const g = { t, client: genericClient, caps: k.defaultCapabilities(t), approval: true };
  const gctx = { ...g, assistantName: 'A' };
  let e = k.fresh(g, 'A');
  for (const s of k.guideFor(gctx)) e = step31(gctx, e, s);
  assert.equal(k.scenarioOf(g, e).reached.id, 'booked');
  e = step31(gctx, e, { action: 'cancel-booking', label: 'Cancel my booking' });
  const w = e.chat.messages.at(-1).widget;
  assert.equal(w?.type, 'confirm', 'cancelling asks first');
  assert.equal(k.scenarioOf(g, e).reached.id, 'booked', 'still booked until the cancellation is confirmed');
  e = step31(gctx, e, w.confirm);
  assert.equal(k.scenarioOf(g, e).reached.id, 'cancelled', 'the confirmed cancellation is the finish line');
  let h = k.fresh(g, 'A');
  for (const s of k.guideFor(gctx).filter(y => !y.action.startsWith('confirm:'))) h = step31(gctx, h, s);
  h = step31(gctx, h, { action: 'cancel-booking', label: 'Cancel' });
  assert.equal(k.scenarioOf(g, h).complete, false, 'dropping a time that was never confirmed finishes nothing');
});
