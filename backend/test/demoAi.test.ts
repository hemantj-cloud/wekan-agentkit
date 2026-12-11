import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { H, setup, testEnv } from './helpers';
import { fakeProvider } from '../src/ai/provider';
import { buildServer } from '../src/server';

/* M52: POST /api/demo/ai/:feature. The actions and the specification come from the catalogue; nothing is saved. */
let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

async function ask(feature: 'chat' | 'ask', payload: object, answers: Record<string, string>, mode: 'full' | 'partial' = 'full') {
  const provider = fakeProvider(answers);
  const app = buildServer({ db: ctx.db, env: { ...testEnv(), AI_MODE: mode, AI_ANON_ENABLED: '1' }, aiProvider: provider });
  await app.ready();
  try {
    const res = await app.inject({ method: 'POST', url: '/api/demo/ai/' + feature, headers: H, payload });
    return { body: res.json(), calls: provider.calls };
  } finally { await app.close(); }
}

const chat = { templateId: 'quote-desk', message: 'knock a bit off for them' };
const question = { templateId: 'quote-desk', caps: [], question: 'Does it work offline?', answer: 'Here is what it does.' };

describe('demo AI (M52)', () => {
  test('a typed message becomes one of the desk’s actions, and anything else is refused', async () => {
    const good = await ask('chat', chat, { 'chat-intent': JSON.stringify({ action: 'none' }) });
    expect(good.body).toMatchObject({ source: 'model', action: 'none' });
    const bad = await ask('chat', chat, { 'chat-intent': JSON.stringify({ action: 'delete-everything' }) });
    expect(bad.body).toMatchObject({ source: 'fallback', action: '' });
  });

  test('an answer with a price or a new number is not shown', async () => {
    const good = await ask('ask', question, { advice: JSON.stringify({ answer: 'It is not decided yet, so confirm it with the client.' }) });
    expect(good.body.source).toBe('model');
    for (const answer of ['It costs $500 to run offline.', 'It keeps working offline for 987 days.', 'The specification does not say.']) {
      const bad = await ask('ask', question, { advice: JSON.stringify({ answer }) });
      expect(bad.body).toMatchObject({ source: 'fallback', answer: '' });
    }
  });

  test('outside full mode no model is called', async () => {
    const r = await ask('chat', chat, { 'chat-intent': JSON.stringify({ action: 'none' }) }, 'partial');
    expect(r.body).toMatchObject({ source: 'fallback', reason: 'mode' });
    expect(r.calls).toEqual([]);
  });
});
