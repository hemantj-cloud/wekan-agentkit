import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { H, fakeSite, setup, signedInCookie, testEnv } from './helpers';
import { buildServer } from '../src/server';
import { sampleRoutes } from '../src/dev/sample';
import { clients, projects } from '../src/db/schema';

let ctx: Awaited<ReturnType<typeof setup>>;
let dev: ReturnType<typeof buildServer>;
beforeAll(async () => {
  ctx = await setup();
  dev = buildServer({ db: ctx.db, env: testEnv(), readSite: async () => fakeSite() });
  sampleRoutes(dev, ctx.db);
  await dev.ready();
});
afterAll(async () => { await dev.close(); await ctx.close(); });

describe('sample client (local development only)', () => {
  test('buildServer alone, as on Vercel, has no sample route', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/onboarding/sample', headers: H });
    expect(res.statusCode).toBe(404);
  });

  test('starts a labelled, already-read sample draft that saves no client or project', async () => {
    const { cookie } = await signedInCookie(ctx.db);
    const started = await dev.inject({ method: 'POST', url: '/api/onboarding/sample', headers: { ...H, cookie } });
    expect(started.statusCode).toBe(200);
    const draft = started.json().draft;
    expect(draft.stage).toBe('extra');
    expect(draft.client.sample).toBe(true);
    expect(draft.client.site.prepared).toMatch(/Not a real company/);

    // The site read is server-owned, so a forged one is never accepted; a sample draft keeps its prepared read and its mark.
    const kept = await dev.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...draft, stage: 'save', templateId: 'quote-desk', selected: ['quote-desk'] } } });
    expect(kept.statusCode).toBe(200);
    expect(kept.json().draft.client.sample).toBe(true);
    expect(kept.json().draft.client.site.prepared).toBeTruthy();

    const saved = await dev.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'Alder Studio' } });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().clientId).toBeNull();
    expect(saved.json().redirect).toMatch(/^\/projects\/new/);
    expect(await ctx.db.select().from(clients)).toHaveLength(0);
    expect(await ctx.db.select().from(projects)).toHaveLength(0);
  });
});
