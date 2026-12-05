import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { as, savedWorkspace, setup } from './helpers';

let ctx: Awaited<ReturnType<typeof setup>>;
let A: Awaited<ReturnType<typeof savedWorkspace>>, B: Awaited<ReturnType<typeof savedWorkspace>>;
let a: ReturnType<typeof as>, b: ReturnType<typeof as>;
beforeAll(async () => {
  ctx = await setup();
  A = await savedWorkspace(ctx, 'a@test.dev');
  B = await savedWorkspace(ctx, 'b@test.dev');
  a = as(ctx, A.cookie); b = as(ctx, B.cookie);
});
afterAll(async () => { await ctx.close(); });

const count = async (table: string, ws: string) => Number((await ctx.db.execute(sql.raw(`select count(*)::int as n from ${table} where workspace_id = '${ws}'`))).rows[0].n);

describe('account', () => {
  test('PATCH /api/workspace saves name, owner and agency profile; validates', async () => {
    expect((await a('PATCH', '/api/workspace', { name: '  ' })).status).toBe(400);
    expect((await a('PATCH', '/api/workspace', { agency: { focus: 'nope' } })).status).toBe(400);
    const r = await a('PATCH', '/api/workspace', { name: 'Renamed Studio', owner: 'Ada', agency: { focus: 'web', developers: 'some' } });
    expect(r.status).toBe(200);
    expect(r.body.workspace).toMatchObject({ name: 'Renamed Studio', owner: 'Ada', agency: { focus: 'web', developers: 'some' } });
    expect((await a('GET', '/api/workspace')).body.workspace.name).toBe('Renamed Studio');
    expect((await b('GET', '/api/workspace')).body.workspace.name).not.toBe('Renamed Studio');
  });

  test('DELETE needs the exact name and removes every workspace row in one go; the other workspace is untouched', async () => {
    await a('POST', '/api/clients', { name: 'Extra Co', website: 'extraco.com', templateId: 'leads' });
    await a('POST', '/api/expenses', { clientId: A.clientId, label: 'Travel', amount: 50, kind: 'one-time' });
    expect(await count('clients', A.workspaceId)).toBe(2);
    expect((await a('DELETE', '/api/workspace', { confirm: 'wrong' })).status).toBe(400);
    expect(await count('clients', A.workspaceId)).toBe(2);
    const r = await a('DELETE', '/api/workspace', { confirm: 'Renamed Studio' });
    expect(r.status).toBe(200);
    for (const t of ['clients', 'work', 'expenses', 'onboarding_drafts']) expect(await count(t, A.workspaceId)).toBe(0);
    expect(Number((await ctx.db.execute(sql`select count(*)::int as n from workspaces where id = ${A.workspaceId}`)).rows[0].n)).toBe(0);
    expect((await a('GET', '/api/workspace')).status).toBe(404);
    const me = (await a('GET', '/api/auth/me')).body;
    expect(me.user.email).toBe('a@test.dev');
    expect(me.workspace).toBeNull();
    expect(await count('clients', B.workspaceId)).toBe(1);
    expect((await b('GET', '/api/workspace')).status).toBe(200);
  });

  test('signed out: 401', async () => {
    const anon = as(ctx, '');
    expect((await anon('PATCH', '/api/workspace', { name: 'x' })).status).toBe(401);
    expect((await anon('DELETE', '/api/workspace', { confirm: 'x' })).status).toBe(401);
  });
});
