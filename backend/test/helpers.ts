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
    AI_MODE: 'full', AI_WORKSPACE_MONTHLY_USD: 20, AI_PREVIEW_MONTHLY_USD: 200, AI_ANON_SESSION_CALLS: 3, AI_ANON_IP_DAILY_CALLS: 20, AI_ANON_DAILY_USD: 5,
  };
}

export async function setup(overrides: Partial<Deps> = {}) {
  const { db, pool } = createDb(process.env.TEST_DATABASE_URL!);
  await assertAgentkitDatabase(pool);
  const { rows } = await pool.query<{ d: string }>('select current_database() as d');
  if (!['agentkit_test', 'agentkit_ci'].includes(rows[0].d)) throw new Error('tests must run against agentkit_test (local) or agentkit_ci (CI)');
  await db.execute(sql`truncate users, sessions, workspaces, onboarding_drafts, clients, projects, proposals, proposal_decisions, revisions, rates, ai_calls, ai_cache, ai_alerts, work, expenses, site_reads_cache, rate_limits cascade`);
  const app = buildServer({ db, env: testEnv(), readSite: async () => fakeSite(), ...overrides });
  await app.ready();
  return { app, db, close: async () => { await app.close(); await pool.end(); } };
}

export const fakeSite = (): SiteRead => ({ status: 'read', url: 'https://salon.com/', title: 'A salon', description: 'Book an appointment online. Walk-ins welcome.', headings: ['Book an appointment'], excerpt: 'Calls go to voicemail while stylists are with clients. Join our loyalty club. We sell hair products. We serve local families. Customers can check stock levels. Our database stores orders.', at: new Date().toISOString() });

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
export async function savedWorkspace(ctx: Ctx, email = 'founder@test.dev', templateId = 'operations-desk') {
  const { cookie, user } = await signedInCookie(ctx.db, email);
  const get = async () => (await ctx.app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
  await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...namedDraft(await get()), stage: 'reading' } } });
  await ctx.app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'salon.com' } });
  await ctx.app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...(await get()), templateId, stage: 'save' } } });
  const saved = (await ctx.app.inject({ method: 'POST', url: '/api/onboarding/save', headers: { ...H, cookie }, payload: { agencyName: 'North Studio', ownerName: 'Sam' } })).json();
  return { cookie, user, ...saved as { workspaceId: string; clientId: string; workId: string } };
}

/** A client and one solution on a kit template, as the workspace adds them: the client, then a project from the template. */
export async function addSolution(req: ReturnType<typeof as>, name: string, website: string, templateId = 'operations-desk') {
  const client = await req('POST', '/api/clients', { name, website });
  const made = await req('POST', '/api/projects', { clientId: client.body.clientId, templateId });
  const work = (made.body.workspace.work as { id: string; clientId: string; templateId: string }[]).find(w => w.clientId === client.body.clientId && w.templateId === templateId)!;
  return { status: made.status, body: { ...made.body, clientId: client.body.clientId as string, workId: work.id } };
}

/** Request helper bound to one cookie. */
export const as = (ctx: Ctx, cookie: string) => async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown) => {
  const res = await ctx.app.inject({ method, url, headers: method === 'GET' ? { cookie } : { ...H, cookie }, payload: payload as never });
  return { status: res.statusCode, body: res.body ? (() => { try { return res.json(); } catch { return res.body; } })() : undefined, headers: res.headers };
};

/**
 * Production needs the client's approval of the current proposal and a reviewed build (M38). Records both for the project
 * holding `workId`, for the configuration as it is now: scope confirmed, a proposal generated and shared, approved.
 */
export async function approveCurrent(ctx: Ctx, workspaceId: string, workId: string) {
  const { mutate } = await import('../src/services/workspace');
  const d = await import('@agentkit/domain');
  await mutate(ctx.db, workspaceId, s => {
    const w = s.work.find(x => x.id === workId)!;
    const p = s.projects!.find(x => x.id === w.projectId || x.componentIds.includes(w.id))!;
    p.designed = { at: new Date().toISOString(), scope: d.scopeFingerprint(s, p) };
    d.generateProposal(s, p);
    d.shareProposal(p);
    d.recordDecision(s, p, 'approved');
    w.previewed = d.fingerprint(w);
  });
}
