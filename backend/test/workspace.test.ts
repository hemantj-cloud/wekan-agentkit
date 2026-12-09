import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { as, savedWorkspace, setup, signedInCookie } from './helpers';
import { workspaces } from '../src/db/schema';

let ctx: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await ctx.close(); });

describe('GET /api/workspace', () => {
  test('signed out → 401; signed in without a workspace → 404', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/api/workspace' })).statusCode).toBe(401);
    const { cookie } = await signedInCookie(ctx.db, 'nows@test.dev');
    expect((await as(ctx, cookie)('GET', '/api/workspace')).status).toBe(404);
  });

  test('an empty workspace has no clients, work or matches', async () => {
    const { cookie, user } = await signedInCookie(ctx.db, 'empty@test.dev');
    await ctx.db.insert(workspaces).values({ ownerUserId: user.id, name: 'Empty Studio', owner: 'Ada' });
    const { status, body } = await as(ctx, cookie)('GET', '/api/workspace');
    expect(status).toBe(200);
    expect(body.workspace).toMatchObject({ name: 'Empty Studio', owner: 'Ada', clients: [], work: [], expenses: [] });
    expect(body.matches).toEqual({});
  });

  test('a saved solution comes back with its client, and only the owner’s data', async () => {
    const a = await savedWorkspace(ctx, 'a@test.dev');
    const b = await savedWorkspace(ctx, 'b@test.dev', 'database-connector');
    const { body } = await as(ctx, a.cookie)('GET', '/api/workspace');
    expect(body.workspace.name).toBe('North Studio');
    expect(body.workspace.clients.map((c: { name: string }) => c.name)).toEqual(['Corner Salon']);
    expect(body.workspace.work).toHaveLength(1);
    expect(body.workspace.work[0]).toMatchObject({ id: a.workId, templateId: 'operations-desk', stage: 'build', releases: [] });
    // The client has a solution, so it isn't a "new opportunity".
    expect(body.matches).toEqual({});
    expect(JSON.stringify(body)).not.toContain(b.workId);
  });
});
