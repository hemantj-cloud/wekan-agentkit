import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { H, fakeSite, setup, testEnv } from './helpers';
import { aiService } from '../src/ai/service';
import { fakeProvider } from '../src/ai/provider';
import { enabledTasks } from '../src/ai/modes';
import { allTasks, findingsTask, introTask, rankingTask } from '../src/ai/tasks';
import { buildServer } from '../src/server';
import { parseEnv } from '../src/config/env';

/* D32, M42 A1: AI_MODE decides which tasks may call the model; the rest get their rule-based fallback with no provider call. */
let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

const good = JSON.stringify({ findings: [{ title: 'Calls go unanswered', text: 'Calls go to voicemail while stylists work.', quote: 'Calls go to voicemail while stylists are with clients', icon: 'booking' }] });
const intro = { client: 'Salon', agency: 'Agency', solution: 'Booking desk', outcome: 'Fewer missed calls', fallback: 'Rule-based intro.' };
const signedIn = { workspaceId: undefined as string | undefined };

describe('AI modes (D32)', () => {
  test('enabled tasks: rules = none, partial = findings and the landing copy, full = every task', () => {
    expect(enabledTasks('rules')).toEqual([]);
    expect(enabledTasks('partial')).toEqual(['findings', 'understanding', 'idea']);
    expect(enabledTasks('full')).toEqual(allTasks.map(t => t.id));
  });

  test('AI_MODE defaults to partial when unset or empty, and refuses anything else', () => {
    const base = { DATABASE_URL: 'postgres://u:p@h/agentkit_test', SESSION_SECRET: 'x'.repeat(40), GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b', GOOGLE_REDIRECT_URI: 'http://localhost/cb', PUBLIC_APP_URL: 'http://localhost' };
    expect(parseEnv(base).AI_MODE).toBe('partial');
    expect(parseEnv({ ...base, AI_MODE: '' }).AI_MODE).toBe('partial');
    expect(parseEnv({ ...base, AI_MODE: 'full' }).AI_MODE).toBe('full');
    expect(() => parseEnv({ ...base, AI_MODE: 'everything' })).toThrow();
  });

  test('rules: no task calls the provider; each returns its fallback, logged with reason "mode"', async () => {
    await ctx.db.execute(sql`truncate ai_calls, ai_cache, ai_alerts`);
    const fake = fakeProvider({ findings: good, 'brief-intro': '{"intro":"A warm opening paragraph for the client about the booking desk."}' });
    const ai = aiService(ctx.db, { ...testEnv(), AI_MODE: 'rules' }, fake);
    const ws = { workspaceId: signedIn.workspaceId, sessionHash: 'm1' };
    expect(await ai.run(findingsTask, { name: 'Salon', site: fakeSite() }, ws)).toEqual({ output: [], source: 'fallback', reason: 'mode' });
    expect((await ai.run(introTask, intro, ws)).output).toBe('Rule-based intro.');
    expect(fake.calls).toHaveLength(0);
    const r = await ctx.db.execute(sql`select distinct reason from ai_calls`);
    expect(r.rows).toEqual([{ reason: 'mode' }]);
  });

  test('partial: findings may call the model, the other tasks may not', async () => {
    const fake = fakeProvider({ findings: good, ranking: '{"order":[]}' });
    const env = { ...testEnv(), AI_MODE: 'partial' as const, AI_ANON_ENABLED: '1' as const };
    const ai = aiService(ctx.db, env, fake);
    expect((await ai.run(findingsTask, { name: 'Salon P', site: fakeSite() }, { sessionHash: 'p1' })).source).toBe('model');
    expect((await ai.run(introTask, intro, { sessionHash: 'p1' })).reason).toBe('mode');
    expect((await ai.run(rankingTask, { facts: { name: 'Salon', website: 'salon.com', note: '', told: [] } as never }, { sessionHash: 'p1' })).reason).toBe('mode');
    expect(fake.calls.map(c => c.task)).toEqual(['findings']);
  });

  test('GET /api/ai/mode: the mode and the tasks that can call the model (none without a model)', async () => {
    for (const [mode, provider, tasks] of [['full', fakeProvider({}), allTasks.map(t => t.id)], ['partial', fakeProvider({}), ['findings', 'understanding', 'idea']], ['rules', fakeProvider({}), []], ['full', undefined, []]] as const) {
      const app = buildServer({ db: ctx.db, env: { ...testEnv(), AI_MODE: mode, AI_ANON_ENABLED: '1' }, readSite: async () => fakeSite(), aiProvider: provider });
      await app.ready();
      try {
        const r = await app.inject({ method: 'GET', url: '/api/ai/mode', headers: H });
        expect(r.json()).toEqual({ mode, model: Boolean(provider), tasks });
      } finally { await app.close(); }
    }
  });

  test('GET /api/ai/mode: a visitor without a workspace gets no tasks while anonymous calls are off', async () => {
    const app = buildServer({ db: ctx.db, env: { ...testEnv(), AI_MODE: 'full', AI_ANON_ENABLED: '0' }, readSite: async () => fakeSite(), aiProvider: fakeProvider({}) });
    await app.ready();
    try {
      expect((await app.inject({ method: 'GET', url: '/api/ai/mode', headers: H })).json()).toEqual({ mode: 'full', model: true, tasks: [] });
    } finally { await app.close(); }
  });
});
