// @ts-nocheck
import { describe, expect, test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';
import { demoAnswer, fictionalSites, fixtureRead, testWorkspace } from './fixtures';

const t = id => k.templateById(id);
const allCaps = tpl => tpl.capabilities.map(c => c.id);
const facts = (over = {}) => ({ name: 'Client', website: '', told: [], note: '', ...over });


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

test('the same client is the same website and name; solutions are deduplicated by client and template', () => {
  const { s, c, w } = shopifyWork();
  const again = k.upsertClient(s, { ...k.blankClient(), name: '  fernwood ', website: 'https://www.fernwood.example/' });
  assert.equal(again.id, c.id);
  assert.equal(s.clients.length, 1);
  assert.equal(k.startWork(s, c.id, t('shopify')).id, w.id);
  assert.equal(s.work.length, 1);
});

test('a branch on the same website is a separate client and never renames the existing one (D15)', () => {
  const s = k.emptyWorkspace();
  const us = k.upsertClient(s, { ...k.blankClient(), name: '7-Eleven US', website: '7eleven.com' });
  const jp = k.upsertClient(s, { ...k.blankClient(), name: '7-Eleven Japan', website: 'https://www.7eleven.com/' });
  assert.notEqual(jp.id, us.id);
  assert.deepEqual(s.clients.map(c => c.name), ['7-Eleven US', '7-Eleven Japan']);
  assert.equal(k.findClient(s, { name: '7-ELEVEN us', website: '7eleven.com' })?.id, us.id);
  assert.equal(k.findClient(s, { name: '7-Eleven Canada', website: '7eleven.com' }), undefined);
  assert.deepEqual(k.sameSiteClients(s, { name: '7-Eleven Canada', website: '7eleven.com' }).map(c => c.name), ['7-Eleven US', '7-Eleven Japan']);
  assert.deepEqual(k.sameSiteClients(s, { name: '7-eleven japan', website: '7eleven.com' }).map(c => c.name), ['7-Eleven US']);
  assert.deepEqual(k.sameSiteClients(s, { name: 'Anyone', website: '' }), []);
  // A saved onboarding draft for the Japan branch keeps the US client intact.
  k.saveDraft(s, { ...k.blankDraft(), client: { ...k.blankClient(), name: '7-Eleven Japan', website: '7eleven.com' } });
  assert.equal(s.clients.length, 2);
  assert.equal(s.clients.find(c => c.id === us.id)?.name, '7-Eleven US');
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
const walk = (f, pick = (q, a) => demoAnswer(f, a, q)) => {
  let a = {}; const asked = [];
  for (let q = k.nextQuestion(f, a); q; q = k.nextQuestion(f, a)) { asked.push(q.id); a = { ...a, [q.id]: pick(q, a) }; }
  return { a, asked };
};

test('intake always asks at least one and never more than three questions', () => {
  for (const [host] of Object.entries(fictionalSites)) {
    const f = siteFacts(host, 'Client');
    assert.ok(k.nextQuestion(f, {}), host + ' asks a first question');
    for (const pick of [undefined, q => q.options.find(o => o.unsure)?.id ?? q.options[0].id, q => q.options.at(-1).id]) {
      const { asked } = walk(f, pick);
      assert.ok(asked.length >= 1 && asked.length <= 3, `${host}: ${asked}`);
      assert.equal(new Set(asked).size, asked.length, 'no question repeats');
    }
  }
  const none = facts({ name: 'Unknown' });
  assert.ok(walk(none).asked.length <= 3);
});

test('every question offers an unsure option and accepts custom answers', () => {
  const f = siteFacts('mapleandmain.example', 'Maple & Main Salon');
  let a = {};
  for (let q = k.nextQuestion(f, a); q; q = k.nextQuestion(f, a)) {
    assert.ok(q.options.some(o => o.unsure), q.id + ' has unsure');
    assert.ok(q.options.length >= 2 && q.custom, q.id);
    a = { ...a, [q.id]: demoAnswer(f, a, q) };
  }
});

test('custom answers are read for the same signals as notes', () => {
  const ev = k.answerEvidence({ name: 'X' }, { effort: 'custom:They have missed calls every weekend and stale leads in a spreadsheet' });
  assert.ok(ev.length && ev.every(e => e.source === 'answer'));
  assert.ok(ev.some(e => e.templateId === 'leads'));
});

test('changing an earlier answer drops the answers that depended on it', () => {
  const a = { effort: 'enquiries', 'confirm-leads': 'yes', audience: 'customers' };
  assert.deepEqual(k.answerAt(a, 0, 'effort', 'reports'), { effort: 'reports' });
  assert.equal(k.answerAt(a, 1, 'confirm-leads', 'yes'), a, 'same answer keeps everything');
  assert.deepEqual(Object.keys(k.answerAt(a, 2, 'audience', 'staff')), ['effort', 'confirm-leads', 'audience']);
  const f = siteFacts('mapleandmain.example', 'Maple');
  const first = k.questionAt(f, a, 0);
  assert.equal(first.id, Object.keys(a)[0], 'question at a past step is rebuilt from earlier answers');
});

test('feedback describes only what the answer changed', () => {
  const f = facts({ name: 'Blank' });
  const q = k.nextQuestion(f, {});
  const positive = q.options.find(o => o.boost && Object.values(o.boost).some(w => w > 0));
  const msg = k.feedback(f, {}, { [q.id]: positive.id });
  assert.match(msg, /points to|strengthens|Noted/);
  assert.equal(k.feedback(f, {}, { [q.id]: 'unsure' }), 'Noted. We’ll keep looking.');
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

test('estimates use value assumptions implied by answers', () => {
  const tpl = t('knowledge');
  const c = { ...k.blankClient(), name: 'Big', answers: { 'confirm-knowledge': 'large' } };
  const base = k.defaultEstimate(tpl, 'team');
  const e = k.estimateFor(tpl, c, {});
  const overrides = k.valueOverrides(c.answers, 'knowledge');
  assert.equal(overrides.people, 250);
  for (const [key, v] of Object.entries(overrides)) assert.equal(e.value[key], v);
  assert.equal(e.volume, base.volume, 'answers never change usage silently');
  // v34: paid assistance is never preselected, even without developers (was 'implementation' in v18).
  assert.equal(k.estimateFor(tpl, c, { developers: 'no' }).builder, 'team');
});

/* Demo traces */

test('every demo turn that calls tools records a simulated trace with estimated tokens', () => {
  for (const tpl of k.templates) {
    const ctx = { t: tpl, client: { name: 'Acme', host: 'acme.example', kind: 'general' }, caps: allCaps(tpl), assistantName: 'Acme assistant', approval: true };
    let s = k.startDemo(ctx);
    const chip = s.messages.at(-1).chips?.[0];
    s = chip ? k.act(ctx, s, { action: chip.action, label: chip.label }) : k.act(ctx, s, { text: k.starterMessagesFor(tpl.id, [])[0] });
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
    for (const text of k.starterMessagesFor(tpl.id, [])) {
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
  for (const q of k.suggestedQuestionsFor([])) assert.ok(k.advise(ctx, q).text.length > 10, q);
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

/* Medline scenario: illustrative sample data, hypothetical opportunities */


test('the quote flow prices from the price book, routes a large discount and only drafts after confirmation', () => {
  const tpl = t('requests');
  const ctx = ctxFor(tpl, { caps: [...k.defaultCapabilities(tpl), 'quote'], client: { name: 'Medline', host: 'medline.com', kind: 'supplier' } });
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
  const ctx = ctxFor(tpl, { caps: [...k.defaultCapabilities(tpl), 'data'], client: { name: 'Medline', host: 'medline.com', kind: 'supplier' } });
  let s = k.startDemo(ctx);
  for (const step of k.tourFor('knowledge', ctx)) s = k.act(ctx, s, { action: step.action, label: step.label });
  const data = s.messages.find(m => m.widget?.type === 'data').widget;
  assert.match(data.source, /sample data/);
  assert.ok(s.messages.some(m => m.widget?.type === 'table' && m.widget.rows.some(r => r.tone === 'flag' && /Contract pricing/.test(r.cells[0]))));
  assert.ok(s.messages.some(m => m.widget?.type === 'done' && /CS-2281/.test(m.widget.title)));
  for (const r of k.runScenarios(k.suiteContext(tpl, ctx.caps, 'A', true))) assert.ok(r.passed, r.name + ' — ' + r.actual);
  for (const text of k.starterMessagesFor('knowledge', ctx.caps)) assert.ok(k.intentFor('knowledge', text), text);
  for (const text of k.starterMessagesFor('requests', ['quote'])) assert.ok(k.intentFor('requests', text), text);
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

describe('priority (Home ordering)', () => {
  test('work that is not deployed is always an action (< 9), closer to live first', async () => {
    const { priority, defaultConfig, defaultEstimate, templateById, stages } = await import('../src');
    const t = templateById('leads')!;
    const ps = stages.map(stage => priority({ id: stage, clientId: 'c', templateId: 'leads', stage, createdAt: '', updatedAt: '', config: defaultConfig(t), estimate: defaultEstimate(t), releases: [] }));
    expect(ps.every(p => p >= 4 && p < 9)).toBe(true);
    expect([...ps].sort((a, b) => b - a)).toEqual(ps);
  });
});

test('billing: an unverified live release is pipeline, not revenue; verifying it makes it count', () => {
  const { w, s } = readyToDeploy();
  const tpl = t('shopify');
  const r = k.beginDeploy(w)!;
  for (let i = 0; i < k.deploySteps.length; i++) k.advanceDeploy(w, r.version, false);
  assert.ok(k.liveRelease(w));
  let p = k.portfolio(s);
  assert.equal(p.live.length, 0);
  assert.equal(p.mrr, 0);
  const view = k.billingView(s);
  assert.equal(view.totals.mrr, 0);
  assert.match(view.pipeline[0].why, /Live v1, not verified/);
  k.verifyRelease(w, tpl, k.liveRelease(w)!);
  assert.ok(k.verified(k.liveRelease(w)));
  p = k.portfolio(s);
  assert.equal(p.live.length, 1);
  const after = k.billingView(s);
  assert.equal(after.totals.mrr, k.economics(tpl, w.config.capabilities, w.estimate).monthlyPrice);
  assert.equal(after.pipeline.length, 0);
  const ledger = k.ledgerView(s, w.clientId);
  assert.equal(ledger.solutions[0].version, 1);
  assert.equal(ledger.monthlyRevenue, after.totals.mrr);
});
