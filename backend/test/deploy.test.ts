import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { liveRelease, requiredIntegrations, templateById, verified, type Work } from '@agentkit/domain';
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

const workOf = (body: { workspace: { work: Work[] } }, id = A.workId) => body.workspace.work.find(w => w.id === id)!;
const base = () => '/api/work/' + A.workId;

async function makeReady() {
  const w = (await a('GET', base())).body.work as Work;
  const t = templateById(w.templateId)!;
  await a('PATCH', base(), { config: { ...w.config, contact: 'ops@salon.com', dataAccess: true, approval: true, connections: Object.fromEntries(requiredIntegrations(t, w.config.capabilities).map(i => [i.id, 'sandbox'])) } });
  return workOf((await a('POST', base() + '/tests')).body);
}
async function deployAll(version: number, failAt = -1) {
  let r;
  for (let i = 0; i < 4; i++) {
    r = await a('POST', base() + '/releases/' + version + '/advance', { fail: i === failAt });
    if (i === failAt) return r;
  }
  return r!;
}

describe('deploy, verify, maintain', () => {
  test('deploy refuses with 409 until the configuration is deployable; other workspaces get 404', async () => {
    const r = await a('POST', base() + '/releases', { env: 'production' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('NOT_DEPLOYABLE');
    expect((await b('POST', base() + '/releases', {})).status).toBe(404);
  });

  test('a failed release resumes at its failed step with the same version, then goes live', async () => {
    await makeReady();
    const start = await a('POST', base() + '/releases', { env: 'production' });
    expect(start.status).toBe(200);
    const v = start.body.version;
    const failed = await deployAll(v, 2);
    const fw = workOf(failed.body);
    expect(fw.releases.find(r => r.version === v)).toMatchObject({ status: 'failed', failedStep: 2 });
    const resume = await a('POST', base() + '/releases', { env: 'production' });
    expect(resume.body.version).toBe(v);
    expect(workOf(resume.body).releases.find(r => r.version === v)).toMatchObject({ status: 'deploying', step: 2 });
    await a('POST', base() + '/releases/' + v + '/advance', {});
    const live = await a('POST', base() + '/releases/' + v + '/advance', {});
    const lw = workOf(live.body);
    expect(liveRelease(lw)?.version).toBe(v);
    expect(lw.releases.length).toBe(1);
    expect(lw.stage).toBe('verify');
    // A step past live is refused.
    expect((await a('POST', base() + '/releases/' + v + '/advance', {})).status).toBe(409);
  });

  test('an unchanged live configuration is a no-op', async () => {
    const r = await a('POST', base() + '/releases', { env: 'production' });
    expect(r.status).toBe(200);
    expect(r.body.noop).toBe(true);
    expect(workOf(r.body).releases.length).toBe(1);
  });

  test('verify checks the deployed release; only live releases can be verified', async () => {
    const w = (await a('GET', base())).body.work as Work;
    const v = liveRelease(w)!.version;
    const r = await a('POST', base() + '/releases/' + v + '/verify');
    expect(r.status).toBe(200);
    expect(verified(liveRelease(workOf(r.body)))).toBe(true);
    expect((await a('POST', base() + '/releases/99/verify')).status).toBe(404);
  });

  test('a new version supersedes the old one only when it goes live; a config change mid-deploy stops it', async () => {
    let w = (await a('GET', base())).body.work as Work;
    await a('PATCH', base(), { config: { ...w.config, assistantName: 'Salon helper v2' } });
    await a('POST', base() + '/tests');
    const v2 = (await a('POST', base() + '/releases', { env: 'production' })).body.version;
    expect(v2).toBe(2);
    expect(liveRelease(workOf((await a('POST', base() + '/releases/' + v2 + '/advance', {})).body))?.version).toBe(1);

    // Editing the draft while v2 deploys stops v2; v1 keeps running.
    w = (await a('GET', base())).body.work as Work;
    await a('PATCH', base(), { config: { ...w.config, assistantName: 'Salon helper v3' } });
    const stopped = await a('POST', base() + '/releases/' + v2 + '/advance', {});
    expect(stopped.status).toBe(409);
    expect(stopped.body.error.code).toBe('CONFIG_CHANGED');
    w = (await a('GET', base())).body.work as Work;
    expect(w.releases.find(x => x.version === v2)!.status).toBe('failed');
    expect(liveRelease(w)?.version).toBe(1);

    // Tested again, the new configuration deploys as v3 and only then replaces v1.
    await a('POST', base() + '/tests');
    const v3 = (await a('POST', base() + '/releases', { env: 'production' })).body.version;
    expect(v3).toBe(3);
    w = workOf((await deployAll(v3)).body);
    expect(liveRelease(w)?.version).toBe(3);
    expect(w.releases.map(r => r.status)).toEqual(['superseded', 'superseded', 'live']);
    expect(verified(liveRelease(w))).toBe(false);
  });

  test('incidents: reconnect then resolve; resolving first is refused', async () => {
    const w = (await a('GET', base())).body.work as Work;
    const t = templateById(w.templateId)!;
    const integration = requiredIntegrations(t, w.config.capabilities)[0].id;
    const incidents = [{ id: 'inc-1', title: 'Calendar stopped responding', detail: 'Test incident', integration, opened: new Date().toISOString() }];
    await ctx.db.execute(sql`update work set data = jsonb_set(data, '{incidents}', ${JSON.stringify(incidents)}::jsonb) where id = ${A.workId}`);
    expect((await a('PATCH', base() + '/incidents/inc-1', { resolved: true })).status).toBe(409);
    expect((await b('PATCH', base() + '/incidents/inc-1', { reconnected: true })).status).toBe(404);
    expect((await a('PATCH', base() + '/incidents/inc-1', { reconnected: true })).status).toBe(200);
    const r = await a('PATCH', base() + '/incidents/inc-1', { resolved: true });
    expect(workOf(r.body).incidents![0].resolved).toBeTruthy();
  });
});
