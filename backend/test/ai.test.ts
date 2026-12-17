import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { templateById, type SiteRead } from '@agentkit/domain';
import { H, as, fakeSite, savedWorkspace, setup, testEnv } from './helpers';
import { aiService } from '../src/ai/service';
import { fakeProvider } from '../src/ai/provider';
import { findingsTask, introTask, rankingTask, scopeWordingTask, requirementsTask, configurationTask, revisionTask } from '../src/ai/tasks';
import { buildServer } from '../src/server';

let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

const site: SiteRead = fakeSite();
const good = JSON.stringify({ findings: [{ title: 'Calls go unanswered', text: 'Calls go to voicemail while stylists work.', quote: 'Calls go to voicemail while stylists are with clients', icon: 'booking' }] });
const invented = JSON.stringify({ findings: [{ title: 'Big chain', text: 'They have 40 salons.', quote: 'We run 40 salons across the country', icon: 'business' }] });
const rows = async (task: string) => (await ctx.db.execute(sql`select outcome, reason, valid, test, input_tokens from ai_calls where task = ${task} order by created_at`)).rows;
const clear = () => ctx.db.execute(sql`truncate ai_calls, ai_cache, ai_alerts`);

describe('AI service (M34): the model proposes, the rules decide', () => {
  test('no provider or model: the fallback, logged as such', async () => {
    await clear();
    const ai = aiService(ctx.db, testEnv(), undefined);
    const r = await ai.run(findingsTask, { name: 'Salon', site }, { sessionHash: 's1' });
    expect(r).toEqual({ output: [], source: 'fallback', reason: 'no-model' });
    expect(await rows('findings')).toEqual([{ outcome: 'fallback', reason: 'no-model', valid: false, test: false, input_tokens: 0 }]);
  });

  test('anonymous visitors get the fallback until AI_ANON_ENABLED; then ~3 calls per session', async () => {
    await clear();
    const fake = fakeProvider({ findings: good, ranking: '{"order":[]}' });
    const off = aiService(ctx.db, testEnv(), fake);
    expect((await off.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'anon', ip: '1.1.1.1' })).reason).toBe('anonymous');
    expect(fake.calls).toHaveLength(0);
    const on = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fake);
    for (let i = 0; i < 3; i++) {
      const r = await on.run(findingsTask, { name: 'Salon ' + i, site }, { sessionHash: 'anon', ip: '1.1.1.1' });
      expect(r.source).toBe('model');
      expect(r.output[0]).toMatchObject({ by: 'ai', quote: 'Calls go to voicemail while stylists are with clients', source: 'Homepage' });
    }
    expect((await on.run(findingsTask, { name: 'Salon 4', site }, { sessionHash: 'anon', ip: '1.1.1.1' })).reason).toBe('capped');
    // Another session on the same IP still has its own allowance.
    expect((await on.run(findingsTask, { name: 'Salon 5', site }, { sessionHash: 'anon2', ip: '1.1.1.1' })).source).toBe('model');
  });

  test('public text is cached by content; agency input is not', async () => {
    await clear();
    const fake = fakeProvider({ findings: good });
    const ai = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fake);
    await ai.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'c1' });
    const again = await ai.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'c2' });
    expect(again).toMatchObject({ source: 'model', reason: 'cache' });
    expect(fake.calls).toHaveLength(1);
    const updated = {
      ...findingsTask,
      prompt: (input: Parameters<typeof findingsTask.prompt>[0]) => {
        const prompt = findingsTask.prompt(input);
        return { ...prompt, system: prompt.system + ' Use shorter headings.' };
      },
    };
    await ai.run(updated, { name: 'Salon', site }, { sessionHash: 'c3' });
    expect(fake.calls).toHaveLength(2);
    expect(requirementsTask.private && rankingTask.private && introTask.private).toBe(true);
    expect(findingsTask.private).toBe(false);
  });

  test('an invented quote or number is refused: two attempts, then the fallback; both calls logged as invalid', async () => {
    await clear();
    const fake = fakeProvider({ findings: invented });
    const ai = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fake);
    const r = await ai.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'x' });
    expect(r).toMatchObject({ source: 'fallback', reason: 'invalid', output: [] });
    expect(fake.calls).toHaveLength(2);
    expect((await rows('findings')).map(x => x.reason)).toEqual(['invalid', 'invalid']);
    // Not JSON at all: same.
    const junk = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fakeProvider({ findings: 'Sure! Here are the findings.' }));
    expect((await junk.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'y' })).reason).toBe('invalid');
    // Provider down: the fallback, logged as an error.
    const down = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fakeProvider({}, { fail: true }));
    expect((await down.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'z' })).reason).toBe('error');
  });

  test('agency input never goes to a free model', async () => {
    await clear();
    const fake = fakeProvider({ requirements: '{"requirements":[]}', findings: good });
    const ai = aiService(ctx.db, { ...testEnv(), AI_MODEL: 'some/model:free' }, fake);
    expect((await ai.run(requirementsTask, { notes: 'Must never book on Sundays.' }, { workspaceId: undefined, sessionHash: 'f' })).reason).toBe('free-model-private');
    const { workspaceId } = await savedWorkspace(ctx, 'free@test.dev');
    expect((await ai.run(requirementsTask, { notes: 'Must never book on Sundays.' }, { workspaceId })).reason).toBe('free-model-private');
    expect(fake.calls).toHaveLength(0);
    // Public homepage text may use it.
    expect((await ai.run(findingsTask, { name: 'Salon', site }, { workspaceId })).source).toBe('model');
  });

  test('workspace monthly cap with alerts at 50/80/100%; a preview account gets the higher cap', async () => {
    await clear();
    const { workspaceId, user } = await savedWorkspace(ctx, 'cap@test.dev');
    const fake = fakeProvider({ 'brief-intro': '{"intro":"We propose a booking desk for the salon. It would help staff answer enquiries and book visits."}' }, { costUsd: 6 });
    const env = { ...testEnv(), AI_WORKSPACE_MONTHLY_USD: 20 };
    const ai = aiService(ctx.db, env, fake);
    const input = { client: 'Salon', agency: 'North', solution: 'Desk', outcome: 'More bookings', fallback: 'Fallback intro.' };
    for (let i = 0; i < 4; i++) expect((await ai.run(introTask, input, { workspaceId, userId: user.id, email: user.email })).source).toBe('model');
    expect((await ai.run(introTask, input, { workspaceId, email: user.email })).reason).toBe('capped');
    const alerts = await ctx.db.execute(sql`select threshold from ai_alerts where workspace_id = ${workspaceId} order by threshold`);
    expect(alerts.rows.map(r => r.threshold)).toEqual([50, 80, 100]);
    const preview = aiService(ctx.db, { ...env, PREVIEW_EMAILS: 'someone@else.dev, CAP@test.dev' }, fake);
    expect((await preview.run(introTask, input, { workspaceId, email: user.email })).source).toBe('model');
  });

  test('rule checks: ranking only reorders evidence-backed matches; no numbers in the intro; wording keeps numbers; capabilities from the template', () => {
    const facts = { name: 'Salon', website: 'salon.com', site, told: [], note: '' };
    const ids = rankingTask.fallback({ facts });
    expect(rankingTask.check([...ids].reverse(), { facts })).toBeUndefined();
    expect(rankingTask.check([...ids, 'not-a-template'], { facts })).toMatch(/reordering/);
    expect(introTask.check('Save 30% on calls.', { client: '', agency: '', solution: '', outcome: '', fallback: '' })).toMatch(/number/);
    expect(scopeWordingTask.check(['Replies within 5 minutes.'], { lines: ['Answers in 2 minutes.'] })).toMatch(/number/);
    expect(scopeWordingTask.check(['Reply within 2 minutes.'], { lines: ['Reply within 2 minutes'] })).toBeUndefined();
    const t = templateById('operations-desk')!;
    expect(configurationTask.check(['made-up'], { t, facts, kindCaps: [] })).toMatch(/not in this template/);
    expect(requirementsTask.check([{ text: 'We never book on Sundays.', kind: 'constraint', quote: 'We never book on Sundays' }], { notes: 'We never book on Sundays.' })).toBeUndefined();
    expect(requirementsTask.check([{ text: 'Never book on Sundays.', kind: 'constraint', quote: 'closed all weekend long' }], { notes: 'We never book on Sundays.' })).toMatch(/not in the notes/);
    expect(revisionTask.schema.safeParse({ areas: ['pricing', 'nonsense'] }).success).toBe(false);
  });

  test('onboarding site-read: AI findings for a signed-in founder, rule-based for anonymous visitors; usage is per workspace', async () => {
    await clear();
    const app = buildServer({ db: ctx.db, env: testEnv(), readSite: async () => fakeSite(), aiProvider: fakeProvider({ findings: good }) });
    await app.ready();
    try {
      const anon = await app.inject({ method: 'POST', url: '/api/onboarding/site-read', headers: H, payload: { url: 'salon.com' } });
      expect(anon.json().site.findings).toBeUndefined();
      const A = await savedWorkspace({ ...ctx, app } as typeof ctx, 'usage-a@test.dev');
      const B = await savedWorkspace({ ...ctx, app } as typeof ctx, 'usage-b@test.dev');
      const read = await app.inject({ method: 'POST', url: '/api/clients/' + A.clientId + '/site-read', headers: { ...H, cookie: A.cookie } });
      const client = read.json().workspace.clients.find((c: { id: string }) => c.id === A.clientId);
      expect(client.site.findings[0]).toMatchObject({ by: 'ai', title: 'Calls go unanswered' });
      const usage = (await as({ ...ctx, app } as typeof ctx, A.cookie)('GET', '/api/ai/usage')).body;
      expect(usage.total.modelCalls).toBeGreaterThanOrEqual(1);
      expect(usage.capUsd).toBe(20);
      expect(usage.byFeature[0]).toMatchObject({ feature: 'website-interpretation', model: 'fake-model' });
      const other = (await as({ ...ctx, app } as typeof ctx, B.cookie)('GET', '/api/ai/usage')).body;
      expect(other.total.modelCalls).toBe(other.total.modelCalls); // B's own count only
      const ws = await ctx.db.execute(sql`select count(*)::int as n from ai_calls where workspace_id = ${B.workspaceId} and task = 'findings' and outcome = 'ok'`);
      expect(other.total.modelCalls).toBe(ws.rows[0].n);
    } finally { await app.close(); }
  });
});

test('a second attempt corrects rejected topics without losing valid findings', async () => {
  await clear();
  const accepted = JSON.parse(good).findings[0];
  const newFact = { title: 'Online appointments', text: 'Book an appointment online.', quote: 'Book an appointment online.' };
  let calls = 0;
  const fake = fakeProvider({ findings: () => JSON.stringify({ findings: ++calls === 1
    ? { journey: accepted, offering: JSON.parse(invented).findings[0] }
    : { journey: null, offering: newFact } }) });
  const ai = aiService(ctx.db, { ...testEnv(), AI_ANON_ENABLED: '1' }, fake);
  const result = await ai.run(findingsTask, { name: 'Salon', site }, { sessionHash: 'correction' });
  expect(result.output.map(f => f.title)).toEqual([newFact.title, accepted.title]);
  expect(calls).toBe(2);
});
