import { expect, test } from 'vitest';
import { emailCodes } from '../src/db/schema';
import { setup, H, jar, signedInCookie } from './helpers';

test('session-bound email codes expire, throttle, rotate and reuse a Google account', async () => {
  let code = '';
  const { app, db, close } = await setup({ sendCode: async (_, value) => { code = value; } });
  try {
    const { user } = await signedInCookie(db);
    const first = await app.inject({ url: '/api/onboarding' });
    const cookie = jar('', first);
    const start = (email: string) => app.inject({ method: 'POST', url: '/api/auth/email/start', headers: { ...H, cookie }, payload: { email } });
    const verify = (email: string, value = code) => app.inject({ method: 'POST', url: '/api/auth/email/verify', headers: { ...H, cookie }, payload: { email, code: value } });
    await start('expired@test.dev');
    await db.update(emailCodes).set({ expiresAt: new Date(0) });
    expect((await verify('expired@test.dev')).statusCode).toBe(400);
    await start('wrong@test.dev');
    for (let i = 0; i < 5; i++) expect((await verify('wrong@test.dev', '000000')).statusCode).toBe(400);
    expect((await verify('wrong@test.dev')).statusCode).toBe(400);
    expect((await start(user.email.toUpperCase())).statusCode).toBe(200);
    expect((await start(user.email)).statusCode).toBe(429);
    const ok = await verify(user.email);
    expect(ok.statusCode).toBe(200);
    expect((await verify(user.email)).statusCode).toBe(400);
    const headers = { cookie: jar(cookie, ok) };
    expect(headers.cookie).not.toBe(cookie);
    expect((await app.inject({ url: '/api/auth/me', headers })).json().user.id).toBe(user.id);
    expect((await app.inject({ url: '/api/onboarding', headers })).json().draft.startedAt).toBe(first.json().draft.startedAt);
  } finally { await close(); }
});

test('failed delivery invalidates the code and leaves the draft open', async () => {
  const { app, db, close } = await setup({ sendCode: async () => { throw new Error('offline'); } });
  try {
    const first = await app.inject({ url: '/api/onboarding' });
    const cookie = jar('', first);
    const response = await app.inject({ method: 'POST', url: '/api/auth/email/start', headers: { ...H, cookie }, payload: { email: 'new@example.test' } });
    expect(response.statusCode).toBe(503);
    expect(await db.select().from(emailCodes)).toHaveLength(0);
    expect((await app.inject({ url: '/api/onboarding', headers: { cookie } })).json().draft.startedAt).toBe(first.json().draft.startedAt);
  } finally { await close(); }
});
