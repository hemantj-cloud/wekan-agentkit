import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { deployable, requiredIntegrations, templateById, type Work } from '@agentkit/domain';
import { as, savedWorkspace, setup } from './helpers';

let ctx: Awaited<ReturnType<typeof setup>>;
let A: Awaited<ReturnType<typeof savedWorkspace>>, B: Awaited<ReturnType<typeof savedWorkspace>>;
let a: ReturnType<typeof as>, b: ReturnType<typeof as>;
beforeAll(async () => {
  ctx = await setup();
  A = await savedWorkspace(ctx, 'a@test.dev');
  B = await savedWorkspace(ctx, 'b@test.dev');
  a = as(ctx, A.cookie); b = as(ctx, B.cookie);
});
afterAll(async () => { await ctx.close(); });

const workOf = (body: { workspace: { work: Work[] } }, id: string) => body.workspace.work.find(w => w.id === id)!;
/** A configuration that satisfies every critical check for the saved Lead Qualification solution. */
function ready(w: Work): Work['config'] {
  const t = templateById(w.templateId)!;
  return { ...w.config, contact: 'ops@salon.com', dataAccess: true, approval: true, connections: Object.fromEntries(requiredIntegrations(t, w.config.capabilities).map(i => [i.id, 'sandbox'])) };
}

describe('solutions: economics, build, test', () => {
  test('GET a solution; another workspace gets 404 on every verb', async () => {
    const r = await a('GET', '/api/work/' + A.workId);
    expect(r.status).toBe(200);
    expect(r.body.client.name).toBe('Corner Salon');
    expect((await b('GET', '/api/work/' + A.workId)).status).toBe(404);
    expect((await b('PATCH', '/api/work/' + A.workId, { stage: 'test' })).status).toBe(404);
    expect((await b('POST', '/api/work/' + A.workId + '/tests')).status).toBe(404);
    expect((await b('DELETE', '/api/work/' + A.workId)).status).toBe(404);
  });

  test('PATCH validates against the template and logs connections and approval', async () => {
    const w = (await a('GET', '/api/work/' + A.workId)).body.work as Work;
    expect((await a('PATCH', '/api/work/' + A.workId, { config: { ...w.config, capabilities: ['made-up'] } })).status).toBe(400);
    expect((await a('PATCH', '/api/work/' + A.workId, { config: { ...w.config, connections: { nope: 'sandbox' } } })).status).toBe(400);
    expect((await a('PATCH', '/api/work/' + A.workId, { stage: 'nowhere' })).status).toBe(400);
    const r = await a('PATCH', '/api/work/' + A.workId, { config: ready(w), stage: 'test' });
    expect(r.status).toBe(200);
    const after = workOf(r.body, A.workId);
    expect(after.stage).toBe('test');
    expect(after.log!.map(l => l.text).join(' | ')).toMatch(/in the sandbox \(simulated\).*Recorded client approval/);
  });

  test('tests run on the server; a price edit keeps them valid, capability/connection/model changes invalidate them', async () => {
    const run = await a('POST', '/api/work/' + A.workId + '/tests');
    expect(run.status).toBe(200);
    expect(run.body.ms).toBeGreaterThanOrEqual(0);
    let w = workOf(run.body, A.workId);
    expect(w.tests!.results.length).toBeGreaterThan(3);
    expect(deployable(w)).toBe(true);

    // Price edit: still deployable.
    w = workOf((await a('PATCH', '/api/work/' + A.workId, { estimate: { ...w.estimate, setupPrice: 9999, monthlyPrice: 777, rate: 140 } })).body, A.workId);
    expect(deployable(w)).toBe(true);

    // Model change: invalid.
    const model = workOf((await a('PATCH', '/api/work/' + A.workId, { estimate: { ...w.estimate, model: w.estimate.model === 'haiku' ? 'sonnet' : 'haiku' } })).body, A.workId);
    expect(deployable(model)).toBe(false);
    await a('PATCH', '/api/work/' + A.workId, { estimate: w.estimate });

    // Connection change: invalid.
    const id = Object.keys(w.config.connections)[0];
    const conn = workOf((await a('PATCH', '/api/work/' + A.workId, { config: { ...w.config, connections: { ...w.config.connections, [id]: 'none' } } })).body, A.workId);
    expect(deployable(conn)).toBe(false);

    // Capability change: invalid until tests run again.
    const t = templateById(w.templateId)!;
    const optional = t.capabilities.find(c => !c.core)!;
    const toggled = w.config.capabilities.includes(optional.id) ? w.config.capabilities.filter(x => x !== optional.id) : [...w.config.capabilities, optional.id];
    const caps = workOf((await a('PATCH', '/api/work/' + A.workId, { config: { ...w.config, capabilities: toggled } })).body, A.workId);
    expect(deployable(caps)).toBe(false);
    await a('PATCH', '/api/work/' + A.workId, { config: w.config });
    const again = workOf((await a('POST', '/api/work/' + A.workId + '/tests')).body, A.workId);
    expect(deployable(again)).toBe(true);
  });

  test('failing configuration: tests stored but blocking', async () => {
    const add = await a('POST', '/api/clients', { name: 'Bare Co', website: 'bareco.com', templateId: 'leads' });
    const run = await a('POST', '/api/work/' + add.body.workId + '/tests');
    const w = workOf(run.body, add.body.workId);
    expect(deployable(w)).toBe(false);
    expect(w.tests!.results.some(r => r.critical && !r.passed && r.fix === 'Add an escalation email')).toBe(true);
  });

  test('remove a solution that isn’t live', async () => {
    const add = await a('POST', '/api/clients', { name: 'Drop Co', website: 'dropco.com', templateId: 'leads' });
    const r = await a('DELETE', '/api/work/' + add.body.workId);
    expect(r.status).toBe(200);
    expect(r.body.redirect).toBe('/clients/' + add.body.clientId);
    expect(r.body.workspace.work.some((w: Work) => w.id === add.body.workId)).toBe(false);
    expect(r.body.workspace.clients.some((c: { id: string }) => c.id === add.body.clientId)).toBe(true);
  });
});
