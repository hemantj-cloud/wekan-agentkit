// @ts-nocheck
/**
 * Phase 2b (D26, M44–M47): the ten Agency Kit templates, one block per template: evidence ranking from a fictional,
 * test-only homepage; the scope fingerprint; the tests suite on the sample setup; the guided journey's finish line; and the
 * mapping of retired template ids.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';
import { sandboxSetup } from './fixtures';
import { desks } from '../src/desks';

const read = (title: string, excerpt: string) => ({ status: 'read', url: 'https://kit.example/', title, description: '', headings: [], excerpt, at: '' });
/** One fictional homepage per template that should rank it first. */
const pages: Record<string, ReturnType<typeof read>> = {
  'database-connector': read('Riverside Facilities — Maintenance for commercial buildings', 'Every visit is a work order in our job management system. Managers review weekly reports on overdue jobs.'),
  'api-connector': read('Corridor Freight — Regional freight and warehousing', 'Track your shipment in our customer portal. Our dispatch system offers a REST API for integrations with customer systems.'),
  'saas-app': read('Tasklane — Project management for agencies', 'Start your free trial. Pricing plans per seat. Read the public API reference and OAuth docs.'),
  'servicing-desk': read('Cedar Insurance Agency — Auto, home and business insurance', 'An independent agency. Our servicing team handles endorsements, certificates of insurance and renewals.'),
  'operations-desk': read('Bramble Wholesale — Catering supplies for trade accounts', 'A wholesale distributor with next-day delivery. Account managers check stock levels and order status for trade customers.'),
  'quote-desk': read('Copperline Fittings — Request a quote', 'Request a quote for bulk orders. Tiered pricing and volume pricing from our price lists. Request a quotation today.'),
  'legal-intake': read('Alder & Finch — Employment law firm', 'Our lawyers advise on employment law and contracts. Tell us about your case for a free case evaluation.'),
};

const workspaceWith = (id: string) => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Kit Client', website: 'kit.example' });
  const p = k.createProject(s, c.id, [id]);
  return { s, c, p, w: k.components(s, p)[0], t: k.templateById(id) };
};

for (const tpl of k.templates) {
  describe(tpl.name, () => {
    if (pages[tpl.id]) test('a fictional page with its signals ranks it first, with quoted evidence', () => {
      const ms = k.discover({ ...k.blankClient(), name: 'Kit Client', website: 'kit.example', site: pages[tpl.id] });
      assert.equal(ms[0]?.template.id, tpl.id);
      assert.ok(ms[0].reasons.every(r => r.quote.length > 0));
    });

    test('the scope fingerprint follows its capabilities and rules, not its prices', () => {
      const { s, p, w, t } = workspaceWith(tpl.id);
      const before = k.scopeFingerprint(s, p);
      w.estimate.monthlyPrice = 12345;
      assert.equal(k.scopeFingerprint(s, p), before, 'a price edit keeps the scope');
      const optional = t.capabilities.find(c => !c.core);
      if (optional) {
        w.config.capabilities = w.config.capabilities.includes(optional.id) ? w.config.capabilities.filter(x => x !== optional.id) : [...w.config.capabilities, optional.id];
        assert.notEqual(k.scopeFingerprint(s, p), before, 'a capability change changes the scope');
      }
    });

    test('the sample setup passes every critical test, including its rule checks and the journey', () => {
      const { c, w, t } = workspaceWith(tpl.id);
      sandboxSetup(w, t, c);
      k.recordTests(w, t);
      const failed = w.tests.results.filter(r => !r.passed);
      assert.deepEqual(failed.map(r => r.name + ': ' + r.actual), []);
      assert.ok(w.tests.results.some(r => r.id === 'scenario-journey'));
      assert.ok(w.tests.results.some(r => r.id.startsWith('sandbox-rule')), 'the rule checks are part of the suite');
      assert.ok(k.deployable(w));
      assert.equal(k.needsAppReview(t, w.config.capabilities), t.surface === 'directory', 'directory review only for directory apps');
    });

    test('the guided journey reaches the main finish line, and only once its approval is given', () => {
      const x = { t: tpl, client: { name: 'Kit Client', host: 'kit.example', kind: 'general' }, caps: k.defaultCapabilities(tpl), approval: true };
      const ctx = { ...x, assistantName: 'A' };
      let d = k.fresh(x, 'A');
      let first = true;
      for (const step of k.guideFor(ctx)) {
        if (step.action.startsWith('confirm:') && first && !(first = false)) assert.equal(k.scenarioOf(x, d).complete && k.scenarioOf(x, d).reached.id === k.scenarioOf(x, d).finish[0].id, false, tpl.id + ': not finished while the approval waits');
        d = { ...d, chat: k.act(ctx, d.chat, { action: step.action, label: step.label }) };
      }
      const sc = k.scenarioOf(x, d);
      assert.equal(sc.reached?.id, sc.finish[0].id);
      assert.ok(k.outcomeOf(tpl, x.caps, d, x.client));
    });

    test('every sample message is understood, and the demo names no real platform vendor', () => {
      for (const m of k.starterMessagesFor(tpl.id)) assert.ok(k.intentFor(tpl.id, m), m);
      const ctx = { t: tpl, client: { name: 'Kit Client', host: 'kit.example', kind: 'general' }, caps: tpl.capabilities.map(c => c.id), assistantName: 'A', approval: true };
      let s = k.startDemo(ctx);
      for (const step of k.guideFor(ctx)) s = k.act(ctx, s, { action: step.action, label: step.label });
      assert.doesNotMatch(JSON.stringify(s), /nitro/i);
      for (const m of s.messages) if (m.widget && 'source' in m.widget) assert.match(m.widget.source, /sample|Sample/, tpl.id + ': every result is labelled sample data');
    });
  });
}

describe('retired template ids (M47)', () => {
  test('each retired id maps to a kit template; kit ids are not remapped', () => {
    assert.deepEqual(Object.keys(k.legacyTemplateIds).sort(), ['briefing', 'knowledge', 'leads', 'onboarding', 'reactivation', 'requests', 'shopify']);
    for (const [from, to] of Object.entries(k.legacyTemplateIds)) assert.ok(k.isTemplateId(to), from + ' → ' + to);
    assert.equal(k.replacementFor('requests', ['quote']), 'quote-desk');
    assert.equal(k.replacementFor('requests', []), 'approved-actions');
    assert.equal(k.replacementFor('quote-desk'), undefined);
    assert.equal(k.templateById('shopify')?.id, 'saas-app', 'an old share link still opens the replacement');
    assert.equal(k.isTemplateId('shopify'), false);
  });

  test('a solution on a retired template moves to its replacement: new defaults, old results cleared, a log line, history kept', () => {
    const w = {
      id: 'w1', clientId: 'c1', templateId: 'leads', createdAt: '', updatedAt: '', stage: 'test',
      config: { capabilities: ['qualify', 'book', 'crm'], assistantName: 'Desk', contact: 'a@b.example', approval: true, dataAccess: true, connections: { crm: 'sandbox', calendar: 'sandbox' }, rules: { threshold: 3 }, systems: { crm: 'HubSpot', calendar: 'Calendly' } },
      estimate: { ...k.defaultEstimate(k.templateById('legal-intake')), setupPrice: 4000, monthlyPrice: 300, rate: 120 },
      tests: { fingerprint: 'x', at: '', results: [] }, build: { fingerprint: 'x', at: '', ok: true, path: 'automated', steps: [] },
      releases: [{ version: 1, fingerprint: 'x', status: 'superseded' }], log: [],
    };
    const m = k.mapLegacyWork(w, '2026-12-09T00:00:00.000Z');
    const t = k.templateById('operations-desk');
    assert.equal(m.to, 'operations-desk');
    assert.deepEqual(m.work.config.capabilities, k.defaultCapabilities(t));
    assert.deepEqual(m.work.config.connections, { crm: 'sandbox' }, 'only integrations the new template has are kept');
    assert.deepEqual(m.work.config.systems, { crm: 'HubSpot' });
    assert.equal(m.work.config.rules, undefined);
    assert.equal(m.work.tests, undefined); assert.equal(m.work.build, undefined);
    assert.deepEqual([m.work.estimate.setupPrice, m.work.estimate.monthlyPrice, m.work.estimate.rate], [4000, 300, 120], 'the agency’s prices stay');
    assert.equal(m.work.estimate.volume, t.usage.volume);
    assert.equal(m.work.releases, w.releases, 'release history is untouched');
    assert.match(m.work.log.at(-1).text, /Template replaced: leads → operations-desk/);
    assert.equal(w.templateId, 'leads', 'the input is not mutated');
    assert.equal(k.mapLegacyWork({ ...w, templateId: 'quote-desk' }, ''), undefined, 'a kit solution is left alone');
  });

  test('an onboarding draft re-keys its per-template entries and drops old playground work', () => {
    const d = { ...k.blankDraft(), templateId: 'knowledge', selected: ['knowledge', 'briefing', 'shopify'], estimates: { knowledge: k.defaultEstimate(k.templateById('database-connector')) }, caps: { knowledge: ['search'], requests: ['quote'] }, progress: { shopify: { built: 1 } }, problems: { briefing: 'Reports take a day' }, playground: { knowledge: { key: 'x', data: {} } } };
    const { draft, changed } = k.mapLegacyDraft(d);
    assert.ok(changed);
    assert.equal(draft.templateId, 'database-connector');
    assert.deepEqual(draft.selected, ['database-connector', 'saas-app'], 'two retired ids on one kit id become one');
    assert.deepEqual(Object.keys(draft.caps).sort(), ['database-connector', 'quote-desk']);
    assert.deepEqual(draft.caps['database-connector'], k.defaultCapabilities(k.templateById('database-connector')));
    assert.deepEqual(draft.problems, { 'database-connector': 'Reports take a day' });
    assert.deepEqual(draft.playground, {});
    assert.equal(k.mapLegacyDraft({ ...k.blankDraft(), templateId: '' }).changed, false, 'a blank draft is unchanged');
  });

  test('new writes accept only kit ids', () => {
    assert.ok(k.TemplateIdSchema.safeParse('legal-intake').success);
    assert.ok(!k.TemplateIdSchema.safeParse('leads').success);
    assert.ok(!k.CreateProjectRequest.safeParse({ clientId: '00000000-0000-4000-8000-000000000000', templateId: 'shopify' }).success);
  });
});

/** M50: nothing a demo shows may read as a real company, person, address or record. */
describe('sample data is plainly sample data', () => {
  const retired = /Delta|Harbor Builders|Lakeview|Orchard|Northgate|Summit|Bayside|Keystone|Grupo|Levante|Maria|Lopez|Priya|Dana Wells|Ortiz|Elena Ruiz|Okafor|Whitaker|Nguyen|Alder Street|Birch Road|Springfield|Valencia|Lyon|Leeds/;
  const bareId = /(?<![\w-])(?:(?:J|INV|WO|AP|T|SV|C|DS|EN|MS|Q|M|OP|LP)-\d{3}|88207|88213|88219|88240|77120|88341|90215|4471)(?!\d)/;

  for (const tpl of k.templates) test(tpl.name, () => {
    const desk = desks[tpl.id];
    const ctx = { t: tpl, client: k.exampleDemoClient(tpl.id), caps: tpl.capabilities.map(c => c.id), assistantName: 'Assistant', approval: true };
    const seen: unknown[] = [desk.labels, desk.samples, desk.tour, desk.context(ctx.client.name), k.sceneFor(tpl, ctx.caps, ctx.client.name)];
    const play = (actions: string[]) => {
      let state = k.startDemo(ctx);
      for (const a of actions) state = k.act(ctx, state, { action: a, label: a });
      seen.push(state.messages, state.traces);
    };
    play(k.guideFor(ctx).map(s => s.action));
    for (const action of Object.keys(desk.turns)) {
      const first = k.act(ctx, k.startDemo(ctx), { action });
      seen.push(first.messages, first.traces);
      const card = first.messages.at(-1)?.widget;
      if (card?.type === 'confirm') play([action, card.confirm.action]);
    }
    const text = JSON.stringify(seen);
    assert.equal(text.match(retired)?.[0], undefined);
    assert.equal(text.match(bareId)?.[0], undefined);
    for (const email of text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) assert.ok(email.endsWith('@example.com'), email);
    assert.match(k.startDemo(ctx).messages[0].text, /sandbox|made-up sample data/i);
  });

  test('every starter and suggested message still reaches a turn', () => {
    for (const tpl of k.templates) {
      const desk = desks[tpl.id];
      for (const said of [...desk.starters.map(a => desk.labels[a]), ...desk.samples]) assert.ok(k.intentFor(tpl.id, said), tpl.id + ': ' + said);
      for (const [key, label] of Object.entries(desk.labels)) if (desk.turns[key]) assert.equal(k.intentFor(tpl.id, label)?.split(':')[0], key.split(':')[0], tpl.id + ': ' + label);
    }
  });
});

/** M51: a sentence the model wrote says so in the brief, and survives the save schema. */
describe('AI origin is kept on accepted choices', () => {
  test('projects, drafts and revisions accept the AI marks', () => {
    assert.ok(k.ProjectSchema.shape.aiCaps.safeParse(['quote-doc']).success);
    assert.ok(k.DraftSchema.shape.aiCaps.safeParse({ 'quote-desk': ['quote-doc'] }).success);
    assert.ok(k.RevisionDraftSchema.shape.aiAreas.safeParse(['pricing']).success);
  });
  test('an AI-suggested capability stays marked when the draft becomes a project, only while it is on', () => {
    const t = k.templateById('quote-desk')!;
    const opt = t.capabilities.filter(c => !c.core).map(c => c.id);
    const s = k.emptyWorkspace();
    const d = { ...k.blankDraft(), templateId: t.id, selected: [t.id], client: { ...k.blankClient(), name: 'Acme', website: 'acme.example' },
      caps: { [t.id]: [...t.capabilities.filter(c => c.core).map(c => c.id), opt[0]] }, aiCaps: { [t.id]: [opt[0], opt[1]] } };
    k.saveDraft(s, d as never);
    assert.deepEqual(s.projects!.at(-1)!.aiCaps, [opt[0]]);
  });
});

describe('AI-written text is labelled', () => {
  test('requirements and the opening paragraph carry the label; typed ones don’t', () => {
    const { s, p } = workspaceWith('quote-desk');
    const ai = { id: 'a', text: 'Quotes go out the same day.', kind: 'requirement' as const, source: 'note' as const, confirmed: false, by: 'ai' as const };
    p.requirements = [ai, { id: 'b', text: 'Typed by hand.', kind: 'constraint', source: 'agency', confirmed: false }];
    assert.equal(k.RequirementSchema.parse(ai).by, 'ai');
    p.aiIntro = 'A short opening the model wrote for this client.';
    const labelled = k.briefMarkdown(s, p, { intro: p.aiIntro });
    assert.match(labelled, /Quotes go out the same day\. \(Written by AI\)/);
    assert.match(labelled, /\(Written by AI: the paragraph above\.\)/);
    assert.doesNotMatch(labelled, /Typed by hand\. \(Written by AI\)/);
    assert.doesNotMatch(k.briefMarkdown(s, p, { intro: 'The agency rewrote this opening itself.' }), /paragraph above/);
  });
});
