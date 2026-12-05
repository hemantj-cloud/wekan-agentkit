import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { setup, testEnv } from './helpers';

const SECRET = 'cron-secret-'.padEnd(40, 'z');
let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup({ mutationLimit: 3, env: { ...testEnv(), CRON_SECRET: SECRET } }); });
afterAll(async () => { await ctx.close(); });

describe('hardening', () => {
  test('API responses carry security headers', async () => {
    const r = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(r.headers['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['cache-control']).toBe('no-store');
  });

  test('mutations without the CSRF header are refused; mutations are rate limited per session', async () => {
    expect((await ctx.app.inject({ method: 'POST', url: '/api/onboarding/restart' })).statusCode).toBe(403);
    const first = await ctx.app.inject({ method: 'GET', url: '/api/onboarding' });
    const cookie = String(first.headers['set-cookie']).split(';')[0];
    const post = () => ctx.app.inject({ method: 'POST', url: '/api/onboarding/restart', headers: { cookie, 'x-requested-with': 'agentkit' } });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await post()).statusCode);
    expect(codes.slice(0, 3).every(c => c < 400)).toBe(true);
    expect(codes[3]).toBe(429);
  });

  test('cron cleanup needs the bearer secret and removes expired sessions and old rate-limit windows', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/api/cron/cleanup' })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'GET', url: '/api/cron/cleanup', headers: { authorization: 'Bearer wrong' } })).statusCode).toBe(404);
    await ctx.db.execute(sql`insert into sessions (id_hash, user_id, expires_at) values ('expired-test', null, now() - interval '1 day')`);
    await ctx.db.execute(sql`insert into rate_limits (key, window_start, count) values ('old-window', now() - interval '3 days', 1)`);
    const r = await ctx.app.inject({ method: 'GET', url: '/api/cron/cleanup', headers: { authorization: 'Bearer ' + SECRET } });
    expect(r.statusCode).toBe(200);
    expect(Number((await ctx.db.execute(sql`select count(*)::int as n from sessions where id_hash = 'expired-test'`)).rows[0].n)).toBe(0);
    expect(Number((await ctx.db.execute(sql`select count(*)::int as n from rate_limits where key = 'old-window'`)).rows[0].n)).toBe(0);
  });
});
