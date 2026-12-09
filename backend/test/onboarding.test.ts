import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { H, jar, namedDraft, setup, signedInCookie } from './helpers';
import { clients, onboardingDrafts, projects, work, workspaces } from '../src/db/schema';

let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

describe('onboarding draft', () => {
  test('first visit creates an anonymous session and a blank draft', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/onboarding' });
    expect(res.statusCode).toBe(200);
    expect(res.json().draft.stage).toBe('client');
    const set = String(res.headers['set-cookie']);
    expect(set).toMatch(/wk_sid=/);
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
  });

  test('mutations without the CSRF header are refused', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/restart' });
    expect(res.statusCode).toBe(403);
  });

  test('stage guard, measured time and server-owned site read', async () => {
    let c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    const draft = namedDraft((await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft);

    const jump = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: { ...draft, stage: 'save' } } });
    expect(jump.statusCode).toBe(409);
    expect(jump.json().error.code).toBe('STAGE_NOT_ALLOWED');

    const forged = { ...draft, stage: 'reading', activeMs: 9_999_999, client: { ...draft.client, site: { status: 'read', title: 'forged', at: new Date().toISOString() } } };
    const ok = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: forged, activeMsDelta: 4000 } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().draft.activeMs).toBe(4000);
    expect(ok.json().draft.client.site).toBeUndefined();

    const tooBig = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: forged, activeMsDelta: 600_000 } });
    expect(tooBig.statusCode).toBe(400);

    const read = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie: c }, payload: { url: 'salon.com' } });
    expect(read.json().site.status).toBe('read');
    const after = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft;
    expect(after.client.site.title).toBe('A salon');

    const q = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: { ...after, stage: 'opportunities' } } });
    expect(q.statusCode).toBe(200);
  });

  test('site reads are rate limited per session', async () => {
    const c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie: c }, payload: { url: 'salon.com' } })).statusCode);
    expect(codes.slice(0, 10).every(x => x === 200)).toBe(true);
    expect(codes[10]).toBe(429);
  });

  test('restart closes the draft and starts a blank one', async () => {
    const c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    const d = namedDraft((await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft);
    await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: d } });
    const res = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/restart', headers: { ...H, cookie: c } });
    expect(res.json().draft.client.name).toBe('');
  });
});

describe('save', () => {
  async function readyDraft(cookie: string) {
    const d = namedDraft((await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft);
    await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...d, stage: 'reading' } } });
    await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'salon.com' } });
    const withSite = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
    const res = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...withSite, templateId: 'operations-desk', stage: 'save' } } });
    expect(res.statusCode).toBe(200);
  }

  test('anonymous save is refused', async () => {
    const c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    await readyDraft(c);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie: c }, payload: { agencyName: 'Studio' } });
    expect(res.statusCode).toBe(401);
  });

  test('signed-in save creates workspace, client and solution once', async () => {
    const { cookie, user } = await signedInCookie(ctx.db);
    await readyDraft(cookie);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'North Studio', ownerName: 'Sam' } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // v34 Path A: one project per kept opportunity, opened at Discovery.
    expect(body.redirect).toBe('/projects/' + body.projectId + '/discover/client?welcome');
    const [ws] = await ctx.db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id));
    expect(ws.name).toBe('North Studio');
    const cs = await ctx.db.select().from(clients).where(eq(clients.workspaceId, ws.id));
    expect(cs).toHaveLength(1);
    expect(cs[0].host).toBe('salon.com');
    const ws2 = await ctx.db.select().from(work).where(eq(work.workspaceId, ws.id));
    expect(ws2).toHaveLength(1);
    expect(ws2[0].templateId).toBe('operations-desk');
    expect(ws2[0].stage).toBe('build');
    expect((ws2[0].data as { sampleSetup?: boolean }).sampleSetup).toBeUndefined();

    const again = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'North Studio' } });
    expect(again.json().workId).toBe(body.workId);
    expect(again.json().redirect).toBe('/projects/' + body.projectId + '?resumed');
    const ps = await ctx.db.select().from(projects).where(eq(projects.workspaceId, ws.id));
    expect(ps.map(p => [p.id, p.phase, p.step])).toEqual([[body.projectId, 'discover', 'client']]);
    expect(await ctx.db.select().from(work).where(eq(work.workspaceId, ws.id))).toHaveLength(1);

    const me = (await ctx.app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } })).json();
    expect(me.user.email).toBe('founder@test.dev');
    expect(me.workspace.name).toBe('North Studio');
    const closed = await ctx.db.select().from(onboardingDrafts).where(eq(onboardingDrafts.userId, user.id));
    expect(closed.every(d => d.closedAt)).toBe(true);
  });
});

describe('sample business (Path B)', () => {
  test('the server sets the labelled sample; it can’t be forged and is never saved', async () => {
    const { cookie, user } = await signedInCookie(ctx.db, 'sample@test.dev');
    await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } });
    // A client can't mark its own draft as the sample.
    const blank = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
    const forged = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...blank, client: { ...blank.client, website: 'acme.com', sample: true } } } });
    expect(forged.json().draft.client.sample).toBeUndefined();

    const started = (await ctx.app.inject({ method: 'POST', url: '/api/onboarding/sample', headers: { ...H, cookie } })).json().draft;
    expect(started.client).toMatchObject({ name: 'Sample business', website: 'sample-business.example', sample: true });
    expect(started.client.site.prepared).toMatch(/Illustrative sample business/);
    // A site read can't replace the prepared summary.
    await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'sample-business.example' } });
    const d = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
    expect(d.client.site.prepared).toBeTruthy();
    expect((await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...d, templateId: 'operations-desk', stage: 'save' } } })).statusCode).toBe(200);

    const saved = (await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'Sample Studio' } })).json();
    expect(saved.redirect).toBe('/projects/new?first');
    expect(saved.clientId).toBeNull();
    const [ws] = await ctx.db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id));
    expect(ws.name).toBe('Sample Studio');
    expect(await ctx.db.select().from(clients).where(eq(clients.workspaceId, ws.id))).toHaveLength(0);
    expect(await ctx.db.select().from(work).where(eq(work.workspaceId, ws.id))).toHaveLength(0);
    expect(await ctx.db.select().from(projects).where(eq(projects.workspaceId, ws.id))).toHaveLength(0);
    // Changing the website leaves the sample.
    const again = (await ctx.app.inject({ method: 'POST', url: '/api/onboarding/sample', headers: { ...H, cookie } })).json().draft;
    const real = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...again, stage: 'client', client: { ...again.client, website: 'acme.com' } } } });
    expect(real.json().draft.client.sample).toBeUndefined();
    expect(real.json().draft.client.site).toBeUndefined();
  });

  test('an old tab on a v18 stage is mapped forward', async () => {
    const c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    const d = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft;
    const r = await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: { ...d, stage: 'questions' } } });
    expect(r.statusCode).toBe(409); // mapped to opportunities, which still needs a read
  });
});
