import { sql } from 'drizzle-orm';
import { blankDraft, type Draft, type SiteRead } from '@agentkit/domain';
import { assertAgentkitDatabase, createDb } from '../src/db/client';
import { buildServer, type Deps } from '../src/server';
import { sessions, users } from '../src/db/schema';
import { randomToken, sha256 } from '../src/crypto';
import type { Env } from '../src/config/env';

export const H = { 'x-requested-with': 'agentkit', 'content-type': 'application/json' };

export function testEnv(): Env {
  return {
    NODE_ENV: 'test', PORT: 0, DATABASE_URL: process.env.TEST_DATABASE_URL!,
    SESSION_SECRET: 'test-secret-'.padEnd(64, 'x'), GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_REDIRECT_URI: 'http://localhost:5180/api/auth/google/callback', PUBLIC_APP_URL: 'http://localhost:5180',
  };
}

export async function setup(overrides: Partial<Deps> = {}) {
  const { db, pool } = createDb(process.env.TEST_DATABASE_URL!);
  await assertAgentkitDatabase(pool);
  const { rows } = await pool.query<{ d: string }>('select current_database() as d');
  if (!['agentkit_test', 'agentkit_ci'].includes(rows[0].d)) throw new Error('tests must run against agentkit_test (local) or agentkit_ci (CI)');
  await db.execute(sql`truncate users, sessions, workspaces, onboarding_drafts, clients, work, expenses, site_reads_cache, rate_limits cascade`);
  const app = buildServer({ db, env: testEnv(), readSite: async () => fakeSite(), ...overrides });
  await app.ready();
  return { app, db, close: async () => { await app.close(); await pool.end(); } };
}

export const fakeSite = (): SiteRead => ({ status: 'read', url: 'https://salon.com/', title: 'A salon', description: 'Book an appointment online. Walk-ins welcome.', headings: ['Book an appointment'], excerpt: 'Calls go to voicemail while stylists are with clients. Join our loyalty club.', at: new Date().toISOString() });

/** Cookie header from a response's set-cookie, merged into an existing jar. */
export function jar(prev: string, res: { headers: Record<string, unknown> }) {
  const set = res.headers['set-cookie'];
  const list = (Array.isArray(set) ? set : set ? [set] : []) as string[];
  const map = new Map(prev ? prev.split('; ').map(p => p.split('=') as [string, string]) : []);
  for (const c of list) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (v) map.set(k, v); else map.delete(k); }
  return [...map].map(([k, v]) => k + '=' + v).join('; ');
}

/** Creates a signed-in session directly in the DB (no test-only login route exists). */
export async function signedInCookie(db: Awaited<ReturnType<typeof setup>>['db'], email = 'founder@test.dev') {
  const [u] = await db.insert(users).values({ googleSub: 'sub-' + email, email, name: 'Test Founder' }).returning();
  const raw = randomToken();
  await db.insert(sessions).values({ idHash: sha256(raw), userId: u.id, expiresAt: new Date(Date.now() + 86_400_000) });
  return { cookie: 'wk_sid=' + raw, user: u };
}

export const namedDraft = (base: Draft = blankDraft()): Draft => ({ ...base, client: { ...base.client, name: 'Corner Salon', website: 'salon.com' } });

type Ctx = Awaited<ReturnType<typeof setup>>;
/** A signed-in founder who went through onboarding and saved: workspace, one client (Corner Salon) and one solution. */
export async function savedWorkspace(ctx: Ctx, email = 'founder@test.dev', templateId = 'leads') {
  const { cookie, user } = await signedInCookie(ctx.db, email);
  const get = async () => (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
  await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...namedDraft(await get()), stage: 'reading' } } });
  await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'salon.com' } });
  await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...(await get()), templateId, stage: 'save' } } });
  const saved = (await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'North Studio', ownerName: 'Sam' } })).json();
  return { cookie, user, ...saved as { workspaceId: string; clientId: string; workId: string } };
}

/** Request helper bound to one cookie. */
export const as = (ctx: Ctx, cookie: string) => async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown) => {
  const res = await ctx.app.inject({ method, url, headers: method === 'GET' ? { cookie } : { ...H, cookie }, payload: payload as never });
  return { status: res.statusCode, body: res.body ? (() => { try { return res.json(); } catch { return res.body; } })() : undefined, headers: res.headers };
};
