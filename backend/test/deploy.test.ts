import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { liveRelease, requiredIntegrations, templateById, verified, type Work } from '@agentkit/domain';
import { approveCurrent, as, savedWorkspace, setup } from './helpers';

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
    await approveCurrent(ctx, A.workspaceId, A.workId);
    const start = await a('POST', base() + '/releases', { env: 'production' });
    expect(start.status).toBe(200);
    const v = start.body.version;
    const failed = await deployAll(v, 2);
    const fw = workOf(failed.body);
    expect(fw.releases.find(r => r.version === v)).toMatchObject({ status: 'failed', failedStep: 2 });
    await approveCurrent(ctx, A.workspaceId, A.workId);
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
    await approveCurrent(ctx, A.workspaceId, A.workId);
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
    await approveCurrent(ctx, A.workspaceId, A.workId);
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
    await approveCurrent(ctx, A.workspaceId, A.workId);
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
  test('Production needs the current approval and a reviewed build (M38); Development and Staging are open', async () => {
    // Its own workspace, so the Staging release doesn't change the version numbers the other tests expect.
    const C = await savedWorkspace(ctx, 'gate@test.dev');
    const c = as(ctx, C.cookie);
    const cbase = '/api/work/' + C.workId;
    const w0 = (await c('GET', cbase)).body.work as Work;
    const t = templateById(w0.templateId)!;
    await c('PATCH', cbase, { config: { ...w0.config, contact: 'ops@salon.com', dataAccess: true, approval: true, connections: Object.fromEntries(requiredIntegrations(t, w0.config.capabilities).map(i => [i.id, 'sandbox'])) } });
    await c('POST', cbase + '/tests');
    const before = await c('POST', cbase + '/releases', { env: 'production' });
    expect(before.status).toBe(409);
    expect(before.body.error.code).toBe('NOT_APPROVED');
    const staging = await c('POST', cbase + '/releases', { env: 'staging' });
    expect(staging.status).toBe(200);
    await approveCurrent(ctx, C.workspaceId, C.workId);
    // A review stated for the build as it is now; the page can't carry it over by sending an old mark.
    const { mutate } = await import('../src/services/workspace');
    await mutate(ctx.db, C.workspaceId, s => { delete s.work.find(w => w.id === C.workId)!.previewed; });
    const unreviewed = await c('POST', cbase + '/releases', { env: 'production' });
    expect(unreviewed.body.error.code).toBe('NOT_REVIEWED');
    await approveCurrent(ctx, C.workspaceId, C.workId);
    // A price change after approval makes the agreement stale: Production refuses again.
    const w = (await c('GET', cbase)).body.work as Work;
    await c('PATCH', cbase, { estimate: { ...w.estimate, monthlyPrice: 12_345 } });
    expect((await c('POST', cbase + '/releases', { env: 'production' })).body.error.code).toBe('NOT_APPROVED');
    // The build endpoint stores a deterministic build for the current configuration.
    const built = await c('POST', cbase + '/build');
    expect(built.status).toBe(200);
    expect(workOf(built.body, C.workId).build).toBeTruthy();
  });

});
