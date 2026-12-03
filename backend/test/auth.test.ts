import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { H, jar, namedDraft, setup } from './helpers';
import { onboardingDrafts, sessions, users } from '../src/db/schema';
import { safeReturnTo } from '../src/auth/google';

const idToken = (claims: object) => 'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.y';
const googleOk = (async () => new Response(JSON.stringify({ id_token: idToken({ aud: 'test-client', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600, email_verified: true, email: 'ana@test.dev', sub: 'g-123', name: 'Ana' }) }), { status: 200 })) as unknown as typeof fetch;

let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup({ googleFetch: googleOk }); });
afterAll(async () => { await ctx.close(); });

describe('google sign-in', () => {
  test('returnTo only accepts same-site relative paths', () => {
    expect(safeReturnTo('/start/save')).toBe('/start/save');
    expect(safeReturnTo('//evil.com')).toBe('/start/save');
    expect(safeReturnTo('https://evil.com')).toBe('/start/save');
    expect(safeReturnTo('/\\evil.com')).toBe('/start/save');
  });

  test('start redirects to Google with PKCE and a signed state cookie', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/start?returnTo=/start/save' });
    expect(res.statusCode).toBe(302);
    const url = new URL(res.headers.location as string);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(String(res.headers['set-cookie'])).toMatch(/wk_oauth=/);
  });

  test('a tampered or missing state is rejected', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/callback?code=abc&state=wrong' });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/start/save?error=signin_failed');
  });

  test('callback creates the user, rotates the session and keeps the draft', async () => {
    let c = jar('', await ctx.app.inject({ method: 'GET', url: '/api/onboarding' }));
    const d = namedDraft((await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft);
    await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie: c }, payload: { draft: d } });
    const oldSid = c;
    const start = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/start?returnTo=/start/save', headers: { cookie: c } });
    c = jar(c, start);
    const state = new URL(start.headers.location as string).searchParams.get('state');
    const cb = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/callback?code=abc&state=' + state, headers: { cookie: c } });
    expect(cb.statusCode).toBe(302);
    expect(cb.headers.location).toBe('/start/save');
    c = jar(c, cb);
    expect(c).not.toContain(oldSid.split('; ').find(x => x.startsWith('wk_sid'))!);
    const [u] = await ctx.db.select().from(users).where(eq(users.googleSub, 'g-123'));
    expect(u.email).toBe('ana@test.dev');
    const me = (await ctx.app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: c } })).json();
    expect(me.user.name).toBe('Ana');
    const draft = (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: c } })).json().draft;
    expect(draft.client.name).toBe('Corner Salon');
    const drafts = await ctx.db.select().from(onboardingDrafts).where(eq(onboardingDrafts.userId, u.id));
    expect(drafts).toHaveLength(1);

    const out = await ctx.app.inject({ method: 'POST', url: '/api/auth/logout', headers: { ...H, cookie: c } });
    expect(out.statusCode).toBe(204);
    expect((await ctx.db.select().from(sessions).where(eq(sessions.userId, u.id)))).toHaveLength(0);
  });

  test('an unverified email is refused', async () => {
    const bad = (async () => new Response(JSON.stringify({ id_token: idToken({ aud: 'test-client', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600, email_verified: false, email: 'x@test.dev', sub: 'g-9' }) }))) as unknown as typeof fetch;
    const local = await setup({ googleFetch: bad });
    const start = await local.app.inject({ method: 'GET', url: '/api/auth/google/start' });
    const c = jar('', start);
    const state = new URL(start.headers.location as string).searchParams.get('state');
    const cb = await local.app.inject({ method: 'GET', url: '/api/auth/google/callback?code=abc&state=' + state, headers: { cookie: c } });
    expect(cb.headers.location).toBe('/start/save?error=signin_failed');
    await local.close();
  });
});
