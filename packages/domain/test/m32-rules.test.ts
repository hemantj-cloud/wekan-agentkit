// @ts-nocheck
/**
 * Rules that lived in v34's screen files, moved into the domain in M32 (outcomeOf, artifactRan from Artifacts.tsx;
 * archetypeOf from Stationery.tsx; summaryOf from Enquiry.tsx; tracesOf, heroOf from Playground.tsx; requestOf, responseOf
 * from Inspector.tsx; nameOf from Project.tsx), and the agentkit-only client branding (clientBrand.ts).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';

const t = id => k.templateById(id);
const general = { name: 'Lakeshore', host: 'lakeshore.example', kind: 'general' };
const step = (ctx, d, s) => ({ ...d, chat: k.act(ctx, d.chat, { action: s.action, label: s.label }) });

describe('outcomeOf and artifactRan', () => {
  test('an approved change is an outcome; a change waiting on its approval card is not', () => {
    const tpl = t('servicing-desk');
    const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
    const ctx = { ...x, assistantName: 'A' };
    let d = step(ctx, k.fresh(x, 'A'), { action: 'moved', label: 'Maria Lopez moved' });
    assert.equal(k.outcomeOf(tpl, x.caps, d, x.client), undefined, 'a question about which customer is not a finish line');
    d = step(ctx, d, { action: 'pick:1', label: 'Maria Lopez' });
    assert.equal(k.outcomeOf(tpl, x.caps, d, x.client), undefined, 'an endorsement waiting for the licensed agent is not an outcome');
    d = step(ctx, d, { action: 'confirm:endorse', label: 'Approve' });
    const o = k.outcomeOf(tpl, x.caps, d, x.client);
    assert.equal(o?.label, 'Endorsement submitted');
    assert.ok(o.traces.length > 0, 'the outcome carries the traces that made it');
    assert.equal(k.artifactRan(x, d), true);
  });

  test('a rejected approval and a failed approval leave no outcome', () => {
    const tpl = t('approved-actions');
    const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
    const ctx = { ...x, assistantName: 'A' };
    let d = step(ctx, k.fresh(x, 'A'), { action: 'change', label: 'Move the delivery' });
    const rejected = step(ctx, d, { action: 'cancel:change', label: 'Reject' });
    assert.equal(k.outcomeOf(tpl, x.caps, rejected, general), undefined);
    const failed = { ...d, chat: k.act(ctx, d.chat, { action: 'confirm:change', label: 'Approve' }, { fail: true }) };
    assert.equal(k.outcomeOf(tpl, x.caps, failed, general), undefined, 'a failed execution commits nothing');
    assert.ok(failed.chat.memory['pending:change'], 'the approval still stands after a failure');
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

  test('every template’s guided walkthrough reaches its main finish line', () => {
    for (const tpl of k.templates) {
      const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
      const ctx = { ...x, assistantName: 'A' };
      let d = k.fresh(x, 'A');
      for (const g of k.guideFor(ctx)) d = step(ctx, d, g);
      const sc = k.scenarioOf(x, d);
      assert.equal(sc.reached?.id, sc.finish[0].id, tpl.id + ' reaches ' + sc.finish[0].label);
      assert.ok(k.outcomeOf(tpl, x.caps, d, general), tpl.id + ' has an outcome');
      assert.equal(k.artifactRan(x, d), true, tpl.id);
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
    const tpl = t('operations-desk');
    const ctx = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true, assistantName: 'A' };
    const failed = { kind: 'chat', chat: k.act(ctx, k.startDemo(ctx), { action: 'picture', label: 'Picture' }, { fail: true }) };
    assert.equal(k.heroOf(failed), undefined);
  });

  test('runs are listed oldest first, and the last successful one is the hero', () => {
    const tpl = t('quote-desk');
    const x = { t: tpl, client: general, caps: k.defaultCapabilities(tpl), approval: true };
    const ctx = { ...x, assistantName: 'A' };
    let d = k.fresh(x, 'A');
    for (const g of k.guideFor(ctx)) d = step(ctx, d, g);
    const ids = k.tracesOf(d).map(tr => tr.id);
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
    assert.equal(k.heroOf(d).label, 'Result card');
  });
});

describe('archetypeOf', () => {
  test('each template maps to one business object', () => {
    assert.deepEqual(k.templates.map(x => k.archetypeOf(x, [])), ['briefing', 'knowledge', 'approval', 'profile', 'knowledge', 'approval', 'document', 'profile', 'quote', 'document']);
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
  test('a solution is named by its template', () => {
    const s = k.emptyWorkspace();
    const c = k.upsertClient(s, { ...k.blankClient(), name: 'Lakeshore', website: 'lakeshore.example' });
    const w = k.startWork(s, c.id, t('quote-desk'));
    assert.equal(k.nameOf(w), 'Quote and Proposal Desk');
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
