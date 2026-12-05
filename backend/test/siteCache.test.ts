import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SiteRead } from '@agentkit/domain';
import { setup, fakeSite } from './helpers';
import { cachedRead, SITE_CACHE_MS } from '../src/services/siteCache';
import { sweepExpired } from '../src/auth/session';
import { siteReadsCache } from '../src/db/schema';

let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

describe('homepage read cache', () => {
  it('serves a hit within 10 minutes, reads again after expiry, never caches failures', async () => {
    let calls = 0;
    const ok = async () => { calls++; return { ...fakeSite(), title: 'read ' + calls }; };
    const t0 = new Date('2026-12-05T10:00:00Z');
    expect((await cachedRead(ctx.db, 'salon.com', ok, t0)).title).toBe('read 1');
    expect((await cachedRead(ctx.db, 'salon.com', ok, new Date(t0.getTime() + SITE_CACHE_MS - 1000))).title).toBe('read 1');
    expect(calls).toBe(1);
    // Keyed by host: another host misses.
    await cachedRead(ctx.db, 'other.com', ok, t0);
    expect(calls).toBe(2);
    // Expired: read again and refresh the entry.
    expect((await cachedRead(ctx.db, 'salon.com', ok, new Date(t0.getTime() + SITE_CACHE_MS + 1000))).title).toBe('read 3');

    let failures = 0;
    const fail = async (): Promise<SiteRead> => { failures++; return { status: 'failed', error: 'timeout', at: t0.toISOString() }; };
    await cachedRead(ctx.db, 'down.com', fail, t0);
    await cachedRead(ctx.db, 'down.com', fail, t0);
    expect(failures).toBe(2);
  });

  it('the daily sweep removes entries older than a day', async () => {
    const rows = async () => (await ctx.db.select().from(siteReadsCache)).map(r => r.host).sort();
    await ctx.db.delete(siteReadsCache);
    await ctx.db.insert(siteReadsCache).values([
      { host: 'old.com', result: fakeSite(), fetchedAt: new Date(Date.now() - 25 * 3600_000) },
      { host: 'fresh.com', result: fakeSite(), fetchedAt: new Date(Date.now() - 3600_000) },
    ]);
    await sweepExpired(ctx.db);
    expect(await rows()).toEqual(['fresh.com']);
  });

  it('the onboarding site-read uses the cache', async () => {
    let calls = 0;
    const app = await setup({ readSite: async () => { calls++; return fakeSite(); } });
    const H = { 'x-requested-with': 'agentkit', 'content-type': 'application/json' };
    const first = await app.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: H, payload: { url: 'salon.com' } });
    expect(first.statusCode).toBe(200);
    const cookie = String(first.headers['set-cookie']).split(';')[0];
    const again = await app.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'https://salon.com/' } });
    expect(again.statusCode).toBe(200);
    expect(calls).toBe(1);
    await app.close();
  });
});
