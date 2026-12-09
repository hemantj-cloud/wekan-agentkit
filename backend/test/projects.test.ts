import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sql } from 'drizzle-orm';
import { generateProposal, latestProposal, recordDecision, shareProposal, type Project, type Workspace } from '@agentkit/domain';
import { as, savedWorkspace, setup } from './helpers';
import { loadWorkspace, mutate } from '../src/services/workspace';
import { work } from '../src/db/schema';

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

const projectsOf = (body: { workspace: { projects: Project[] } }) => body.workspace.projects;

describe('projects (M33)', () => {
  test('a saved solution opens as a project that holds it', async () => {
    const r = await a('GET', '/api/workspace');
    const ps = projectsOf(r.body);
    expect(ps).toHaveLength(1);
    expect(ps[0].componentIds).toEqual([A.workId]);
    expect(r.body.workspace.work[0].projectId).toBe(ps[0].id);
    const one = await a('GET', '/api/projects/' + ps[0].id);
    expect(one.status).toBe(200);
    expect(one.body.client.name).toBe('Corner Salon');
    expect(one.body.next.phase).toMatch(/discover|sell|deliver|live/);
  });

  test('a solution stored before projects gets one on read, and keeps it once written', async () => {
    // A v18 row: no projectId, no project row.
    await ctx.db.execute(sql`delete from projects where workspace_id = ${B.workspaceId}`);
    await ctx.db.execute(sql`update work set data = data - 'projectId' where workspace_id = ${B.workspaceId}`);
    const read = projectsOf((await b('GET', '/api/workspace')).body);
    expect(read).toHaveLength(1);
    expect(read[0].id).toBe('p-' + B.workId);
    expect(read[0].origin).toBe('earlier');
    // The next write stores it.
    await b('PATCH', '/api/projects/' + read[0].id, { phase: 'sell', step: 'economics' });
    const rows = await ctx.db.execute(sql`select id, phase, step from projects where workspace_id = ${B.workspaceId}`);
    expect(rows.rows).toEqual([{ id: 'p-' + B.workId, phase: 'sell', step: 'economics' }]);
    const [w] = await ctx.db.select().from(work).where(sql`${work.id} = ${B.workId}`);
    expect((w.data as { projectId: string }).projectId).toBe('p-' + B.workId);
  });

  test('every project route is scoped to the workspace: another workspace gets 404', async () => {
    const id = projectsOf((await a('GET', '/api/workspace')).body)[0].id;
    expect((await b('GET', '/api/projects/' + id)).status).toBe(404);
    expect((await b('PATCH', '/api/projects/' + id, { phase: 'sell' })).status).toBe(404);
    expect((await b('DELETE', '/api/projects/' + id)).status).toBe(404);
    expect((await b('POST', '/api/projects', { clientId: A.clientId, templateId: 'approved-actions' })).status).toBe(404);
    expect((await a('GET', '/api/projects/nope')).status).toBe(404);
  });

  test('a new client and an empty project in one call; the same website and name reuse the client', async () => {
    const r = await a('POST', '/api/projects', { client: { name: '', website: 'harbour-bakery.com' } });
    expect(r.status).toBe(200);
    const p = projectsOf(r.body).find(x => x.id === r.body.projectId)!;
    expect(p.componentIds).toEqual([]);
    expect(p.clientConfirmed).toBeTruthy();
    const c = r.body.workspace.clients.find((x: { id: string }) => x.id === r.body.clientId);
    expect(c.website).toBe('harbour-bakery.com');
    expect((await a('POST', '/api/projects', { client: { name: '', website: 'not a site' } })).status).toBe(400);
    expect((await a('POST', '/api/projects', { clientId: A.clientId, client: { name: 'X', website: '' } })).status).toBe(400);
    await a('DELETE', '/api/projects/' + p.id);
    await a('DELETE', '/api/clients/' + c.id);
  });

  test('PATCH checks the step belongs to the stage', async () => {
    const id = projectsOf((await a('GET', '/api/workspace')).body)[0].id;
    expect((await a('PATCH', '/api/projects/' + id, { phase: 'sell', step: 'build' })).status).toBe(400);
    expect((await a('PATCH', '/api/projects/' + id, { phase: 'nowhere' })).status).toBe(400);
    const r = await a('PATCH', '/api/projects/' + id, { phase: 'discover', step: 'scope' });
    expect(r.status).toBe(200);
    expect(projectsOf(r.body)[0]).toMatchObject({ phase: 'discover', step: 'scope' });
  });

  test('a new project for another template; the same template reopens its project', async () => {
    const made = await a('POST', '/api/projects', { clientId: A.clientId, templateId: 'approved-actions' });
    expect(made.status).toBe(200);
    expect(made.body.redirect).toBe('/projects/' + made.body.projectId + '/discover/questions');
    expect(projectsOf(made.body)).toHaveLength(2);
    const again = await a('POST', '/api/projects', { clientId: A.clientId, templateId: 'approved-actions' });
    expect(again.body.projectId).toBe(made.body.projectId);
    expect(again.body.redirect).toMatch(/\?resumed$/);
    expect((await a('POST', '/api/projects', { clientId: A.clientId, templateId: 'made-up' })).status).toBe(400);
    const gone = await a('DELETE', '/api/projects/' + made.body.projectId);
    expect(gone.status).toBe(200);
    expect(projectsOf(gone.body)).toHaveLength(1);
    expect(gone.body.workspace.work.some((w: { templateId: string }) => w.templateId === 'approved-actions')).toBe(false);
  });

  test('a project started from the client page keeps the opportunity\'s capabilities and problem (M39)', async () => {
    const caps = ['entities', 'search', 'record', 'roles'];
    expect((await a('POST', '/api/projects', { clientId: A.clientId, seed: { capabilities: caps } })).status).toBe(400);
    expect((await a('POST', '/api/projects', { clientId: A.clientId, templateId: 'database-connector', seed: { capabilities: ['nope'] } })).status).toBe(400);
    const made = await a('POST', '/api/projects', { clientId: A.clientId, templateId: 'database-connector', seed: { capabilities: caps, problem: 'Staff can’t find the policy.' } });
    expect(made.status).toBe(200);
    const w = made.body.workspace.work.find((x: { templateId: string }) => x.templateId === 'database-connector');
    expect(w.config.capabilities).toEqual(caps);
    expect(w.problem).toBe('Staff can’t find the policy.');
    expect(w.projectId).toBe(made.body.projectId);
    expect((await a('DELETE', '/api/projects/' + made.body.projectId)).status).toBe(200);
  });

  test('proposal versions, decisions and revisions persist; a shared version is frozen; decisions are append-only', async () => {
    const pid = projectsOf((await a('GET', '/api/workspace')).body)[0].id;
    await mutate(ctx.db, A.workspaceId, s => { const p = s.projects!.find(x => x.id === pid)!; generateProposal(s, p); shareProposal(p); });
    await mutate(ctx.db, A.workspaceId, s => { const p = s.projects!.find(x => x.id === pid)!; recordDecision(s, p, 'changes', { note: 'Fewer steps' }); });
    await mutate(ctx.db, A.workspaceId, s => { const p = s.projects!.find(x => x.id === pid)!; recordDecision(s, p, 'approved', { evidence: 'Email of 8 Dec' }); });
    const s = (await loadWorkspace(ctx.db, A.workspaceId)) as Workspace;
    const p = s.projects!.find(x => x.id === pid)!;
    const v1 = latestProposal(p)!;
    expect(v1.version).toBe(1);
    expect(v1.sharedAt).toBeTruthy();
    expect(v1.decision).toMatchObject({ status: 'approved', evidence: 'Email of 8 Dec' });
    expect(p.agreement?.proposal).toBe(1);
    const decisions = await ctx.db.execute(sql`select status from proposal_decisions where project_id = ${pid} order by at, created_at`);
    expect(decisions.rows.map(r => r.status)).toEqual(['awaiting', 'changes', 'approved']);

    // The server refuses to rewrite a shared version…
    await expect(mutate(ctx.db, A.workspaceId, s2 => { latestProposal(s2.projects!.find(x => x.id === pid)!)!.intro = 'Rewritten'; })).rejects.toMatchObject({ status: 409, code: 'PROPOSAL_FROZEN' });
    // …and so does the database.
    await expect(ctx.db.execute(sql`update proposals set data = '{}'::jsonb where project_id = ${pid}`)).rejects.toThrow();
    await expect(ctx.db.execute(sql`update proposal_decisions set status = 'declined' where project_id = ${pid}`)).rejects.toThrow();

    // Revisions are append-only too.
    await mutate(ctx.db, A.workspaceId, s2 => { s2.projects!.find(x => x.id === pid)!.revisions = [{ at: new Date().toISOString(), fromVersion: 1, toVersion: 2, request: 'Add WhatsApp', changes: ['Adds WhatsApp'], unsupported: [] }]; });
    await expect(mutate(ctx.db, A.workspaceId, s2 => { s2.projects!.find(x => x.id === pid)!.revisions![0].request = 'Other'; })).rejects.toMatchObject({ code: 'REVISION_RECORDED' });
    const after = (await loadWorkspace(ctx.db, A.workspaceId))!.projects!.find(x => x.id === pid)!;
    expect(after.revisions).toHaveLength(1);
    expect(after.revisions![0].request).toBe('Add WhatsApp');
  });

  test('deleting a client removes its projects', async () => {
    const r = await b('DELETE', '/api/clients/' + B.clientId);
    expect(r.status).toBe(200);
    expect(projectsOf(r.body)).toHaveLength(0);
    const rows = await ctx.db.execute(sql`select count(*)::int as n from projects where workspace_id = ${B.workspaceId}`);
    expect(rows.rows[0].n).toBe(0);
  });
});
