// @ts-nocheck
/**
 * Rules that lived in v34's screen files, moved into the domain in M32 (outcomeOf, artifactRan from Artifacts.tsx;
 * archetypeOf from Stationery.tsx; summaryOf from Enquiry.tsx; tracesOf, heroOf from Playground.tsx; requestOf, responseOf
 * from Inspector.tsx; nameOf from Project.tsx), and the agentkit-only client branding (clientBrand.ts).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';
import { insurerRead } from './fixtures';

const t = id => k.templateById(id);
const insurer = () => k.demoClientFor({ ...k.blankClient(), name: 'Harbourline Health', website: 'harbourline.example', site: insurerRead() });
const general = { name: 'Lakeshore', host: 'lakeshore.example', kind: 'general' };
const step = (ctx, d, s) => ({ ...d, chat: k.act(ctx, d.chat, { action: s.action, label: s.label }) });

describe('outcomeOf and artifactRan', () => {
  test('a confirmed booking is an outcome and an artifact; the enquiry alone is not an outcome', () => {
    const tpl = t('leads');
    const x = { t: tpl, client: insurer(), caps: k.defaultCapabilities(tpl), approval: true };
    const ctx = { ...x, assistantName: 'A' };
    const guide = k.guideFor(ctx);
    let d = step(ctx, k.fresh(x, 'A'), guide[0]);
    assert.equal(k.outcomeOf(tpl, x.caps, d, x.client), undefined, 'the enquiry is not a finish line');
    d = step(ctx, d, { action: 'ins:book', label: 'Talk to an advisor' });
    d = step(ctx, d, { action: 'slot:0', label: 'Pick' });
    assert.equal(k.outcomeOf(tpl, x.caps, d, x.client), undefined, 'a time waiting for confirmation is not an outcome');
    d = step(ctx, d, { action: 'confirm:booking', label: 'Confirm' });
    const o = k.outcomeOf(tpl, x.caps, d, x.client);
    assert.equal(o?.label, 'Consultation booked');
    assert.ok(o.traces.length > 0, 'the outcome carries the traces that made it');
    assert.equal(k.artifactRan(x, d), true);
  });

  test('nothing run means no outcome and an empty, unrun artifact, for every template', () => {
    for (const tpl of k.templates) {
      const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
      const d = k.fresh(x, 'A');
      assert.equal(k.outcomeOf(tpl, x.caps, d, general), undefined, tpl.id);
      assert.equal(k.outcomeOf(tpl, x.caps, undefined, general), undefined, tpl.id);
      assert.equal(k.artifactRan(x, d), false, tpl.id + ' draws the prepared preview, not a result');
    }
  });

  test('a non-chat walkthrough reaches an outcome only once its scenario completes, and the artifact follows the run', () => {
    for (const tpl of k.templates.filter(x => k.playgroundKind(x) !== 'chat')) {
      const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
      let d = k.fresh(x, 'A');
      for (const s of k.sandboxTour(x)) d = s.apply(d);
      const o = k.outcomeOf(tpl, x.caps, d, general);
      assert.equal(Boolean(o), k.scenarioOf(x, d).complete, tpl.id + ': outcome iff the scenario is complete');
      assert.equal(k.artifactRan(x, d), true, tpl.id + ' produced its artifact');
    }
  });
});

describe('tracesOf and heroOf', () => {
  test('a fresh sandbox has no runs and no hero; a failed run is never the hero', () => {
    for (const tpl of k.templates) {
      const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
      assert.deepEqual(k.tracesOf(k.fresh(x, 'A')), [], tpl.id);
      assert.equal(k.heroOf(k.fresh(x, 'A')), undefined, tpl.id);
    }
    assert.deepEqual(k.tracesOf(undefined), []);
    const x = { t: t('requests'), client: general, caps: k.defaultCapabilities(t('requests')), approval: true };
    const failed = { ...k.fresh(x, 'A'), requestRun: k.submitRequest(x, k.requestDefaults(), { fail: true }) };
    assert.equal(k.heroOf(failed), undefined);
  });

  test('approval runs are listed oldest first, and an approved request is the hero', () => {
    const x = { t: t('requests'), client: general, caps: k.defaultCapabilities(t('requests')), approval: true };
    let d = k.fresh(x, 'A');
    for (const s of k.sandboxTour(x)) d = s.apply(d);
    const ids = k.tracesOf(d).map(tr => tr.id);
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
    assert.match(k.heroOf(d).label, /^Request approved/);
  });
});

describe('archetypeOf', () => {
  test('each template maps to one business object; extensions change it only where they change the object', () => {
    assert.equal(k.archetypeOf(t('leads'), ['book']), 'consult');
    assert.equal(k.archetypeOf(t('leads'), []), 'profile');
    assert.equal(k.archetypeOf(t('requests'), ['quote']), 'quote');
    assert.equal(k.archetypeOf(t('requests'), []), 'approval');
    assert.deepEqual(['knowledge', 'shopify', 'reactivation', 'briefing', 'onboarding'].map(id => k.archetypeOf(t(id), [])), ['knowledge', 'shop', 'outreach', 'briefing', 'document']);
  });
});

describe('summaryOf', () => {
  test('a structured enquiry reads as one line of labels, leaving out hidden and empty fields', () => {
    const tpl = t('leads');
    const ctx = { t: tpl, client: insurer(), caps: k.defaultCapabilities(tpl), assistantName: 'A', approval: true };
    const fields = k.enquiryForm(ctx);
    const values = Object.fromEntries(fields.map(f => [f.id, f.value]));
    const line = k.summaryOf(fields, values);
    assert.ok(line.length > 0 && !line.includes(' ·  · '));
    const first = fields.find(f => f.type !== 'stepper' && f.options.length);
    assert.ok(line.includes(first.options.find(o => o.value === values[first.id])?.label ?? values[first.id]), 'values read as their labels');
    const hidden = fields.find(f => f.when);
    if (hidden) {
      const other = Object.fromEntries(fields.map(f => [f.id, f.value]));
      other[hidden.when.field] = '__none__';
      other[hidden.id] = hidden.options[0]?.value ?? '';
      const label = hidden.options[0]?.label;
      if (label) assert.ok(!k.summaryOf(fields, other).split(' · ').includes(label), 'a field hidden by an earlier answer is left out');
    }
  });
});

describe('requestOf and responseOf', () => {
  const base = { cap: 'c', name: 'n', tool: 'search_docs', input: [['q', 'leave']], output: 'Found 2 passages', business: 'b' };
  test('tool and resource steps are shaped like MCP JSON-RPC calls; model steps have none', () => {
    assert.deepEqual(k.requestOf({ ...base, kind: 'tool', status: 'ok' }, 0), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_docs', arguments: { q: 'leave' } } });
    assert.deepEqual(k.requestOf({ ...base, kind: 'resource', status: 'ok', uri: 'sandbox://x' }, 2), { jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: 'sandbox://x' } });
    assert.equal(k.requestOf({ ...base, kind: 'model', status: 'ok' }, 0), undefined);
  });
  test('a failed step answers with an error, a held step with nothing, and structured results are kept', () => {
    assert.equal(k.responseOf({ ...base, kind: 'tool', status: 'failed' }, 0).error.code, -32001);
    assert.equal(k.responseOf({ ...base, kind: 'tool', status: 'held' }, 0), undefined);
    const ok = k.responseOf({ ...base, kind: 'tool', status: 'ok', result: { n: 2 } }, 0);
    assert.deepEqual(ok.result, { content: [{ type: 'text', text: 'Found 2 passages' }], structuredContent: { n: 2 } });
    const res = k.responseOf({ ...base, kind: 'resource', status: 'ok', uri: 'sandbox://x' }, 0);
    assert.equal(res.result.contents[0].uri, 'sandbox://x');
  });
});

describe('nameOf', () => {
  test('a solution is named by its template, reframed by its extensions', () => {
    const s = k.emptyWorkspace();
    const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore', website: 'lakeshore.example' });
    const w = k.startWork(s, c.id, t('requests'));
    assert.equal(k.nameOf(w), 'Request & Approval Desk');
    w.config.capabilities = [...w.config.capabilities, 'quote'];
    assert.equal(k.nameOf(w), 'Quote & Proposal Desk');
  });
});

describe('clientBrand (agentkit: from the homepage’s declared colour, never hardcoded)', () => {
  test('a dark declared colour themes the simulated app; nothing declared means neutral styling', () => {
    const b = k.brandFor({ themeColor: '#273a89', url: 'https://www.harbourline.example/' });
    assert.equal(b.primary, '#273a89');
    assert.match(b.source, /harbourline\.example/);
    assert.ok(k.contrastWithWhite([0x27, 0x3a, 0x89]) >= 4.5);
    assert.equal(k.brandStyle({ themeColor: '#273a89' })['--cb-primary'], '#273a89');
    assert.equal(k.brandFor({}), undefined);
    assert.equal(k.brandFor(undefined), undefined);
    assert.deepEqual(k.brandStyle({}), {});
  });
  test('a pale colour that white text can’t sit on, or anything not a hex colour, gives no branding', () => {
    for (const themeColor of ['#ffffff', '#f5d76e', 'red', 'rgb(0,0,0)', '#12345']) assert.equal(k.brandFor({ themeColor }), undefined, themeColor);
  });
  test('no client is branded by its address alone (v34 hardcoded one real company)', () => {
    assert.equal(k.brandFor({ url: 'https://www.starhealth.in/' }), undefined);
  });
});

describe('v34 record schemas', () => {
  test('a project the domain builds through proposal, changes, revision and approval parses with ProjectSchema', async () => {
    const { awaitingProject } = await import('./fixtures');
    const { s, p } = awaitingProject();
    k.recordDecision(s, p, 'changes', { note: 'Weekend hours too' });
    const d = Object.assign(k.startRevision(p), { request: 'Lower the setup fee to $3,000.' });
    k.ProjectSchema.parse(p);
    k.RevisionDraftSchema.parse(d);
    const { next } = k.applyRevision(s, p.id);
    const np = next.projects.find(x => x.id === p.id);
    assert.equal(np.revisions.length, 1);
    k.ProjectSchema.parse(np);
    for (const r of np.revisions) k.RevisionRecordSchema.parse(r);
    k.RevisionReviewSchema.parse(np.revisionReview);
    for (const x of np.proposals) k.ProposalVersionSchema.parse(x);
    // Approve the regenerated version: the agreement parses too.
    const v2 = k.generateProposal(next, np);
    k.shareProposal(np);
    k.recordDecision(next, np, 'approved', { evidence: 'Email, 3 Dec' });
    k.ProposalVersionSchema.parse(v2);
    k.AgreementSchema.parse(np.agreement);
    k.ProjectSchema.parse(np);
  });
  test('decision requests are validated: no “awaiting”, a date-only follow-up', () => {
    assert.ok(k.RecordDecisionRequest.safeParse({ status: 'postponed', followUp: '2027-01-15' }).success);
    assert.ok(!k.RecordDecisionRequest.safeParse({ status: 'awaiting' }).success);
    assert.ok(!k.RecordDecisionRequest.safeParse({ status: 'postponed', followUp: 'next week' }).success);
  });
});

describe('v18 screens until M35', () => {
  test('insurers run the general demo scripts on the v18 chat, which has no widgets for the insurance desk', async () => {
    const { insurerRead } = await import('./fixtures');
    const c = { ...k.blankClient(), name: 'Harbourline Health', website: 'harbourline.example', site: insurerRead() };
    assert.equal(k.demoClientFor(c).kind, 'insurance');
    assert.equal(k.demoClientForV18(c).kind, 'general');
    const other = { ...k.blankClient(), name: 'Maple', website: 'mapleandmain.example' };
    assert.deepEqual(k.demoClientForV18(other), k.demoClientFor(other));
  });
});
