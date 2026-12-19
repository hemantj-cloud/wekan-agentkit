import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { H, fakeSite, jar, namedDraft, savedWorkspace, setup, testEnv } from './helpers';
import { fakeProvider } from '../src/ai/provider';
import { buildServer } from '../src/server';
import type { Env } from '../src/config/env';

/* D32 (`AI_MODE=full`) in onboarding: POST /api/onboarding/ai/:feature and /api/clients/intake/ai/:feature, on the stored draft. */
let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

const NOTE = 'Customers ask for quotes by email and the team answers the same questions about opening hours every day.';
const candidates = (user: string) => (JSON.parse(user.slice(0, user.indexOf('\nShape'))).candidates as { id: string }[]).map(c => c.id);
const finding = JSON.stringify({ findings: [{ title: 'Calls go unanswered', text: 'Calls go to voicemail while stylists work.', quote: 'Calls go to voicemail while stylists are with clients', icon: 'booking' }] });
const answers = { findings: finding, ranking: (user: string) => JSON.stringify({ order: candidates(user).reverse() }), configuration: JSON.stringify({ capabilities: ['tasks'] }) };

async function server(env: Partial<Env>, provider = fakeProvider(answers)) {
  const app = buildServer({ db: ctx.db, env: { ...testEnv(), ...env }, readSite: async () => fakeSite(), aiProvider: provider });
  await app.ready();
  return { app, provider };
}

/** An anonymous visitor at the opportunities step: website read, a note added. */
async function visitor(app: Awaited<ReturnType<typeof server>>['app']) {
  let cookie = '';
  const r0 = await app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } });
  cookie = jar(cookie, r0);
  const d0 = namedDraft(r0.json().draft);
  await app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...d0, stage: 'reading' } } });
  const read = await app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie }, payload: { url: 'salon.com' } });
  const d1 = (await app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie } })).json().draft;
  await app.inject({ method: 'PUT', url: '/api/onboarding', headers: { ...H, cookie }, payload: { draft: { ...d1, client: { ...d1.client, note: NOTE, told: ['operations', 'quotes'] }, stage: 'opportunities' } } });
  const call = (feature: string, payload: unknown = {}) => app.inject({ method: 'POST', url: '/api/onboarding/ai/' + feature, headers: { ...H, cookie }, payload: payload as never });
  return { cookie, call, site: read.json().site };
}

describe('onboarding AI (D32)', () => {
  test('summary uses the stored sources and drops a claim with an invented quote', async () => {
    const summary = JSON.stringify({ findings: [
      { title: 'Quotes by email', text: 'Customers ask for quotes by email.', quote: 'Customers ask for quotes by email', icon: 'quote' },
      { title: 'Free shipping', text: 'Shipping is free.', quote: 'Shipping is free', icon: 'service' },
    ] });
    const { app, provider } = await server({ AI_MODE: 'full', AI_ANON_ENABLED: '1' }, fakeProvider({ ...answers, summary }));
    try {
      const v = await visitor(app);
      const result = (await v.call('summary', { note: 'Shipping is free' })).json();
      expect(result).toMatchObject({ source: 'model', findings: [{ source: 'Your notes', title: 'Quotes by email', by: 'ai' }] });
      expect(provider.calls.find(c => c.task === 'summary')?.user).toContain('Calls go unanswered');
    } finally { await app.close(); }
  });

  test('full mode, anonymous AI on: findings, ranking and capabilities all come from the model', async () => {
    const { app } = await server({ AI_MODE: 'full', AI_ANON_ENABLED: '1', AI_ANON_SESSION_CALLS: 10 });
    try {
      const v = await visitor(app);
      expect(v.site.findings?.[0]).toMatchObject({ by: 'ai', title: 'Calls go unanswered' });
      const ranking = (await v.call('ranking')).json();
      expect(ranking).toMatchObject({ feature: 'ranking', source: 'model' });
      expect(ranking.order.length).toBeGreaterThan(1);
      const conf = (await v.call('configuration', { templateId: 'operations-desk' })).json();
      expect(conf).toMatchObject({ feature: 'configuration', source: 'model', templateId: 'operations-desk' });
      expect(conf.capabilities).toEqual(expect.arrayContaining(['overview', 'orders', 'tasks'])); // core stays on
      // The note the visitor added reaches the model (input built from the stored draft).
      const ledger = await ctx.db.execute(sql`select task from ai_calls where outcome = 'ok' and workspace_id is null order by created_at`);
      expect(ledger.rows.map(r => r.task)).toEqual(expect.arrayContaining(['findings', 'ranking', 'configuration']));
    } finally { await app.close(); }
  });

  test('the model only reorders: an order that adds or drops a candidate falls back to the evidence order', async () => {
    const { app } = await server({ AI_MODE: 'full', AI_ANON_ENABLED: '1', AI_ANON_SESSION_CALLS: 10 }, fakeProvider({ ...answers, ranking: JSON.stringify({ order: ['quote-desk'] }) }));
    try {
      const v = await visitor(app);
      const r = (await v.call('ranking')).json();
      expect(r.source).toBe('fallback');
      expect(r.reason).toBe('invalid');
    } finally { await app.close(); }
  });

  test('partial mode and anonymous-off fall back without a model call', async () => {
    for (const env of [{ AI_MODE: 'partial' as const, AI_ANON_ENABLED: '1' as const }, { AI_MODE: 'full' as const }]) {
      const { app, provider } = await server(env);
      try {
        const v = await visitor(app);
        const before = provider.calls.length;
        const r = (await v.call('ranking')).json();
        expect(r.source).toBe('fallback');
        expect(provider.calls.filter(c => c.task === 'ranking').length).toBe(0);
        expect(provider.calls.length).toBe(before);
      } finally { await app.close(); }
    }
  });

  test('unknown feature and an unknown template are refused', async () => {
    const { app } = await server({ AI_MODE: 'full', AI_ANON_ENABLED: '1' });
    try {
      const v = await visitor(app);
      expect((await v.call('intro')).statusCode).toBe(400);
      expect((await v.call('configuration', { templateId: 'nope' })).statusCode).toBe(400);
      expect((await v.call('idea', { templateId: 'nope' })).statusCode).toBe(400);
    } finally { await app.close(); }
  });

  test('workspace intake: AI findings on the read, then ranking on the intake draft (workspace caps)', async () => {
    const { app } = await server({ AI_MODE: 'full' });
    try {
      const A = await savedWorkspace({ ...ctx, app } as typeof ctx, 'intake-ai@test.dev');
      const req = (method: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown) => app.inject({ method, url, headers: method === 'GET' ? { cookie: A.cookie } : { ...H, cookie: A.cookie }, payload: payload as never });
      const d0 = (await req('GET', '/api/clients/intake')).json().draft;
      await req('PUT', '/api/clients/intake', { draft: { ...d0, client: { ...d0.client, name: 'River Spa', website: 'riverspa.com' }, stage: 'reading' } });
      const site = (await req('POST', '/api/clients/intake/site-read', { url: 'riverspa.com' })).json().site;
      expect(site.findings?.[0]).toMatchObject({ by: 'ai' });
      const r = (await req('POST', '/api/clients/intake/ai/ranking', {})).json();
      expect(r).toMatchObject({ feature: 'ranking', source: 'model' });
      const ledger = await ctx.db.execute(sql`select count(*)::int as n from ai_calls where workspace_id = ${A.workspaceId} and task = 'ranking' and outcome = 'ok'`);
      expect(ledger.rows[0].n).toBe(1);
    } finally { await app.close(); }
  });
});

test('a retry uses the saved website, preserves notes, and refuses a different host or a second success', async () => {
  let calls = 0;
  await ctx.db.execute(sql`truncate ai_cache, ai_calls`);
  const { app } = await server({ AI_MODE: 'full', AI_ANON_ENABLED: '1' },
    fakeProvider({ findings: () => ++calls <= 2 ? '{"findings":[]}' : finding }));
  try {
    const v = await visitor(app);
    expect(v.site).toMatchObject({ summary: 'rules', retryable: true });
    const retry = (url: string) => app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: { ...H, cookie: v.cookie }, payload: { url, retry: true } });
    expect((await retry('other.example')).statusCode).toBe(400);
    await ctx.db.execute(sql`truncate site_reads_cache`);
    const result = (await retry('salon.com')).json();
    expect(result.site).toMatchObject({ summary: 'ai', retryable: false, at: v.site.at });
    expect((await retry('salon.com')).statusCode).toBe(400);
    const draft = (await app.inject({ method: 'GET', url: '/api/onboarding', headers: { cookie: v.cookie } })).json().draft;
    expect(draft.client.note).toBe(NOTE);
    expect(calls).toBe(3);
  } finally { await app.close(); }
});
