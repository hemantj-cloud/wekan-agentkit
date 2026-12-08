import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { billingView, ledgerView, requiredIntegrations, templateById, type Work } from '@agentkit/domain';
import { approveCurrent, as, savedWorkspace, setup } from './helpers';
import { loadWorkspace } from '../src/services/workspace';

let ctx: Awaited<ReturnType<typeof setup>>;
let A: Awaited<ReturnType<typeof savedWorkspace>>, B: Awaited<ReturnType<typeof savedWorkspace>>;
let a: ReturnType<typeof as>, b: ReturnType<typeof as>;
let pipelineClient: string;
beforeAll(async () => {
  ctx = await setup();
  A = await savedWorkspace(ctx, 'a@test.dev');
  B = await savedWorkspace(ctx, 'b@test.dev');
  a = as(ctx, A.cookie); b = as(ctx, B.cookie);
  // Fixture: A's saved solution goes live (verified later); a second client stays in the pipeline.
  const base = '/api/work/' + A.workId;
  const w = (await a('GET', base)).body.work as Work;
  const t = templateById(w.templateId)!;
  await a('PATCH', base, { config: { ...w.config, contact: 'ops@salon.com', dataAccess: true, approval: true, connections: Object.fromEntries(requiredIntegrations(t, w.config.capabilities).map(i => [i.id, 'sandbox'])) } });
  await a('POST', base + '/tests');
  await approveCurrent(ctx, A.workspaceId, A.workId);
  const v = (await a('POST', base + '/releases', {})).body.version;
  for (let i = 0; i < 4; i++) await a('POST', base + '/releases/' + v + '/advance', {});
  pipelineClient = (await a('POST', '/api/clients', { name: 'Pipeline Co', website: 'pipelineco.com', templateId: 'leads' })).body.clientId;
});
afterAll(async () => { await ctx.close(); });

describe('billing', () => {
  test('a live but unverified release is not billed', async () => {
    const r = await a('GET', '/api/billing');
    expect(r.status).toBe(200);
    expect(r.body.totals.mrr).toBe(0);
    expect(r.body.clients).toEqual([]);
    expect(r.body.pipeline.map((p: { why: string }) => p.why).join(' | ')).toMatch(/Live v1, not verified/);
  });

  test('once verified, totals match the domain and the pipeline stays separate', async () => {
    const w = (await a('GET', '/api/work/' + A.workId)).body.work as Work;
    await a('POST', '/api/work/' + A.workId + '/releases/' + w.releases.at(-1)!.version + '/verify');
    const r = await a('GET', '/api/billing');
    const expected = billingView((await loadWorkspace(ctx.db, A.workspaceId))!);
    expect(r.body).toEqual(JSON.parse(JSON.stringify(expected)));
    expect(r.body.totals.mrr).toBeGreaterThan(0);
    expect(r.body.clients.map((c: { clientId: string }) => c.clientId)).toEqual([A.clientId]);
    expect(r.body.pipeline.map((p: { clientId: string }) => p.clientId)).toEqual([pipelineClient]);
  });

  test('client ledger, expenses add/remove with validation, workspace scoping', async () => {
    const before = (await a('GET', '/api/billing/' + A.clientId)).body.ledger;
    expect(before.solutions).toHaveLength(1);
    expect((await a('POST', '/api/expenses', { clientId: A.clientId, label: ' ', amount: 10, kind: 'one-time' })).status).toBe(400);
    expect((await a('POST', '/api/expenses', { clientId: A.clientId, label: 'Travel', amount: -5, kind: 'one-time' })).status).toBe(400);
    expect((await b('POST', '/api/expenses', { clientId: A.clientId, label: 'Travel', amount: 5, kind: 'one-time' })).status).toBe(404);
    const add = await a('POST', '/api/expenses', { clientId: A.clientId, label: 'Workshop travel', amount: 120.456, kind: 'one-time' });
    expect(add.status).toBe(200);
    expect(add.body.ledger.manualOnce).toBe(120.46);
    expect(Math.abs(before.setupProfit - add.body.ledger.setupProfit - 120.46)).toBeLessThan(0.001);
    const m = await a('POST', '/api/expenses', { clientId: A.clientId, label: 'Monitoring tool', amount: 15, kind: 'monthly' });
    expect(m.body.ledger.manualMonthly).toBe(15);
    const ledger = (await a('GET', '/api/billing/' + A.clientId)).body.ledger;
    expect(ledger).toEqual(JSON.parse(JSON.stringify(ledgerView((await loadWorkspace(ctx.db, A.workspaceId))!, A.clientId))));
    expect((await a('GET', '/api/billing')).body.totals.hasManual).toBe(true);
    const id = ledger.expenses[0].id;
    expect((await b('DELETE', '/api/expenses/' + id)).status).toBe(404);
    expect((await b('GET', '/api/billing/' + A.clientId)).status).toBe(404);
    const del = await a('DELETE', '/api/expenses/' + id);
    expect(del.status).toBe(200);
    expect(del.body.ledger.expenses).toHaveLength(1);
    expect((await a('GET', '/api/billing/nope')).status).toBe(404);
  });
});
