import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { H, as, fakeSite, savedWorkspace, setup, testEnv } from './helpers';
import { fakeProvider } from '../src/ai/provider';
import { buildServer } from '../src/server';
import { mutate } from '../src/services/workspace';

/* M42 A2 (D32): POST /api/projects/:id/ai/:feature. Inputs come from the stored project; output is a suggestion, never saved. */
let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

const NOTES = 'Bookings must only be made during opening hours. The owner wants reminders sent by text the day before.';
const candidates = (user: string) => (JSON.parse(user.slice(0, user.indexOf('\nShape'))).candidates as { id: string }[]).map(c => c.id);
const answers = {
  ranking: (user: string) => JSON.stringify({ order: candidates(user).reverse() }),
  requirements: JSON.stringify({ requirements: [
    { text: 'Bookings must only be made in opening hours.', kind: 'constraint', quote: 'Bookings must only be made during opening hours' },
    { text: 'The owner wants reminders sent by text the day before.', kind: 'requirement', quote: 'The owner wants reminders sent by text the day before' },
  ] }),
  configuration: JSON.stringify({ capabilities: ['tasks'] }),
  'scope-wording': JSON.stringify({ lines: ['Bookings only during opening hours.', 'Reply within 2 minutes.'] }),
  'brief-intro': JSON.stringify({ intro: 'We propose a desk to help your team handle booking requests. It would organise requests for the team to review.' }),
  'revision-analysis': JSON.stringify({ areas: ['pricing', 'capabilities'] }),
};

async function project(app: typeof ctx.app, email: string, mode: 'rules' | 'partial' | 'full' = 'full') {
  const A = await savedWorkspace({ ...ctx, app } as typeof ctx, email);
  const { result: projectId } = await mutate(ctx.db, A.workspaceId, s => {
    const p = s.projects!.find(x => x.componentIds.includes(A.workId))!;
    const c = s.clients.find(c => c.id === p.clientId)!;
    c.note = NOTES;
    // What the agency was told is evidence, so the ranking has kit templates to order.
    c.told = ['operations', 'quotes'];
    p.requirements = [
      { id: 'r1', text: 'Bookings only in opening hours', kind: 'constraint', source: 'agency', confirmed: false },
      { id: 'r2', text: 'Reply within 2 minutes', kind: 'requirement', source: 'agency', confirmed: false },
    ];
    return p.id;
  });
  return { ...A, projectId, call: (feature: string, payload?: unknown) => as({ ...ctx, app } as typeof ctx, A.cookie)('POST', `/api/projects/${projectId}/ai/${feature}`, payload ?? {}), mode };
}

async function server(mode: 'rules' | 'partial' | 'full', provider = fakeProvider(answers)) {
  const app = buildServer({ db: ctx.db, env: { ...testEnv(), AI_MODE: mode }, readSite: async () => fakeSite(), aiProvider: provider });
  await app.ready();
  return { app, provider };
}

describe('project AI features (M42 A2)', () => {
  test('full mode: every feature answers from the model, shaped for the screen, with the project in the ledger', async () => {
    const { app } = await server('full');
    try {
      const A = await project(app, 'ai-full@test.dev');
      const ranking = (await A.call('ranking')).body;
      expect(ranking).toMatchObject({ feature: 'ranking', source: 'model' });
      expect(ranking.order.length).toBeGreaterThan(0);

      const reqs = (await A.call('requirements')).body;
      expect(reqs.source).toBe('model');
      expect(reqs.requirements.map((r: { kind: string }) => r.kind)).toEqual(['constraint', 'requirement']);

      const conf = (await A.call('configuration')).body;
      expect(conf).toMatchObject({ source: 'model', workId: A.workId });
      expect(conf.capabilities).toEqual(expect.arrayContaining(['overview', 'orders', 'tasks'])); // core stays on

      const wording = (await A.call('scope-wording')).body;
      expect(wording.source).toBe('model');
      // Only lines whose wording changed come back; the unchanged one ("Reply within 2 minutes") is left out.
      expect(wording.lines).toEqual([{ id: 'r1', text: 'Bookings only in opening hours', suggested: 'Bookings only during opening hours.' }]);

      const intro = (await A.call('intro')).body;
      expect(intro).toMatchObject({ source: 'model' });
      expect(intro.intro).toMatch(/booking request/);

      const rev = (await A.call('revision', { request: 'Can it be cheaper, and also handle cancellations?' })).body;
      expect(rev).toMatchObject({ source: 'model', areas: ['pricing', 'capabilities'] });

      const ledger = await ctx.db.execute(sql`select count(*)::int as n from ai_calls where project_id = ${A.projectId} and outcome = 'ok'`);
      expect(ledger.rows[0].n).toBe(6);
    } finally { await app.close(); }
  });

  test('requirements reach the last file and linked page with verified source names', async () => {
    const quotes = ['Managers approve discounts.', 'Customer service reviews all returns.'];
    const provider = fakeProvider({ requirements: (body: string) => {
      const notes = JSON.parse(body.split('\nShape')[0]).notes as string;
      return JSON.stringify({ requirements: quotes.filter(q => notes.includes(q)).map(quote =>
        ({ kind: 'requirement', text: quote, quote, sourceName: 'invented.docx' })) });
    } });
    const { app } = await server('full', provider);
    try {
      const A = await project(app, 'intake@test.dev');
      await mutate(ctx.db, A.workspaceId, s => {
        const c = s.clients[0];
        c.files = [
          { name: 'history.txt', text: 'Past orders. '.repeat(1050), type: 'text/plain', size: 13650 },
          { name: 'terms.txt', text: quotes[0], type: 'text/plain', size: 27 },
        ];
        c.links = ['https://store.example/terms'];
        c.linkPages = [{ url: c.links[0], text: quotes[1] }];
      });
      const first = (await A.call('requirements')).body;
      expect(first.sections).toBeGreaterThan(1);
      const last = (await A.call('requirements', { section: first.sections - 1 })).body;
      expect(last.requirements.map((r: { sourceName: string }) => r.sourceName)).toEqual(['terms.txt', 'https://store.example/terms']);
      expect(provider.calls.filter(c => c.task === 'requirements').every(c => JSON.parse(c.user.split('\nShape')[0]).notes.length <= 8000)).toBe(true);
    } finally { await app.close(); }
  });

  test('a model answer that breaks a rule is refused: requirements not in the notes fall back to none', async () => {
    const bad = fakeProvider({ ...answers, requirements: JSON.stringify({ requirements: [{ text: 'Integrate with their CRM.', kind: 'requirement', quote: 'they use HubSpot for every lead' }] }) });
    const { app } = await server('full', bad);
    try {
      const A = await project(app, 'ai-bad@test.dev');
      expect((await A.call('requirements')).body).toMatchObject({ source: 'fallback', reason: 'invalid', requirements: [] });
    } finally { await app.close(); }
  });

  test('rules and partial modes: every project feature returns its rule-based result without calling the model', async () => {
    for (const mode of ['rules', 'partial'] as const) {
      const { app, provider } = await server(mode);
      try {
        const A = await project(app, 'ai-' + mode + '@test.dev');
        const before = provider.calls.length;
        for (const f of ['ranking', 'requirements', 'configuration', 'scope-wording', 'intro']) expect((await A.call(f)).body).toMatchObject({ source: 'fallback', reason: 'mode' });
        expect((await A.call('revision', { request: 'Make it cheaper' })).body).toMatchObject({ source: 'fallback', reason: 'mode', areas: [] });
        const intro = (await A.call('intro')).body.intro;
        expect(intro).toContain('We propose'); // defaultIntro
        expect(provider.calls.length).toBe(before); // only onboarding's findings (partial) ran before
      } finally { await app.close(); }
    }
  });

  test('access: signed out 401, another workspace 404, unknown feature 400, empty revision request 400', async () => {
    const { app } = await server('full');
    try {
      const A = await project(app, 'ai-owner@test.dev');
      const B = await savedWorkspace({ ...ctx, app } as typeof ctx, 'ai-other@test.dev');
      expect((await app.inject({ method: 'POST', url: `/api/projects/${A.projectId}/ai/intro`, headers: H, payload: {} })).statusCode).toBe(401);
      expect((await as({ ...ctx, app } as typeof ctx, B.cookie)('POST', `/api/projects/${A.projectId}/ai/intro`, {})).status).toBe(404);
      expect((await A.call('everything')).status).toBe(400);
      expect((await A.call('revision', { request: ' ' })).status).toBe(400);
    } finally { await app.close(); }
  });
});
