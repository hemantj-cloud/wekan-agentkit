import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { generateProposal, recordDecision, scopeFingerprint, shareProposal, startRevision, stepDone, templateById, type Project, type Work, type Workspace } from '@agentkit/domain';
import { as, savedWorkspace, setup } from './helpers';
import { loadWorkspace, mutate } from '../src/services/workspace';

let ctx: Awaited<ReturnType<typeof setup>>;
let A: Awaited<ReturnType<typeof savedWorkspace>>, B: Awaited<ReturnType<typeof savedWorkspace>>;
let a: ReturnType<typeof as>, b: ReturnType<typeof as>;
beforeAll(async () => {
  ctx = await setup();
  A = await savedWorkspace(ctx, 'sync-a@test.dev');
  B = await savedWorkspace(ctx, 'sync-b@test.dev');
  a = as(ctx, A.cookie); b = as(ctx, B.cookie);
});
afterAll(async () => { await ctx.close(); });

const state = async () => (await a('GET', '/api/workspace')).body.workspace as Workspace;
const mine = (s: Workspace) => { const p = s.projects![0]; return { p, w: s.work.find(w => w.id === p.componentIds[0])!, c: s.clients.find(c => c.id === p.clientId)! }; };
const sync = (id: string, body: { projects?: unknown[]; client?: unknown; work?: unknown[] }) => a('POST', '/api/projects/' + id + '/sync', { projects: [], work: [], ...body });

describe('project sync (M36): the page proposes, the server decides', () => {
  test('a Discovery change is stored; server-owned fields keep their stored values', async () => {
    const { p, w, c } = mine(await state());
    // The server's own records: a test run and a release the page can't forge or erase.
    await mutate(ctx.db, A.workspaceId, s => { const x = s.work.find(y => y.id === w.id)!; x.tests = { at: new Date().toISOString(), fingerprint: 'stored', results: [] } as never; });
    const r = await sync(p.id, {
      projects: [{ ...p, problem: 'Calls go unanswered after six.', problemConfirmed: new Date().toISOString(), agreement: { at: new Date().toISOString(), scope: 'x', components: [], setup: 1, monthly: 1 } }],
      client: { ...c, note: 'Two salons in town.', site: { status: 'read', title: 'forged', at: new Date().toISOString() } },
      work: [{ ...w, problem: 'Calls go unanswered after six.', tests: undefined, releases: [{ version: 9 }] }],
    });
    expect(r.status).toBe(200);
    const s = (await loadWorkspace(ctx.db, A.workspaceId))!;
    const after = mine(s);
    expect(after.p.problem).toBe('Calls go unanswered after six.');
    expect(after.p.agreement).toBeUndefined();
    expect(after.c.note).toBe('Two salons in town.');
    expect(after.c.site?.title).toBe('A salon');
    expect(after.w.problem).toBe('Calls go unanswered after six.');
    expect((after.w.tests as { fingerprint: string }).fingerprint).toBe('stored');
    expect(after.w.releases).toEqual([]);
  });

  test('records of another client or workspace are refused', async () => {
    const { p, w } = mine(await state());
    const other = (await b('GET', '/api/workspace')).body.workspace as Workspace;
    const op = other.projects![0];
    expect((await b('POST', '/api/projects/' + p.id + '/sync', { projects: [p], work: [] })).status).toBe(404);
    expect((await sync(p.id, { projects: [{ ...op }] })).status).toBe(400);
    expect((await sync(p.id, { work: [{ ...w, clientId: op.clientId }] })).status).toBe(400);
    expect((await sync(p.id, { client: { ...other.clients[0] } })).status).toBe(400);
  });

  test('one solution per project; another solution starts a separate project', async () => {
    const { p, w } = mine(await state());
    const t = templateById('database-connector')!;
    const extra: Work = { ...structuredClone(w), id: crypto.randomUUID(), templateId: t.id, projectId: p.id, releases: [] };
    const grow = await sync(p.id, { projects: [{ ...p, componentIds: [...p.componentIds, extra.id] }], work: [extra] });
    expect(grow.status).toBe(409);
    expect(grow.body.error.code).toBe('ONE_SOLUTION');
    const sep: Project = { ...p, id: crypto.randomUUID(), componentIds: [extra.id], name: '', proposals: undefined, revisions: undefined };
    const ok = await sync(p.id, { projects: [sep], work: [{ ...extra, projectId: sep.id }] });
    expect(ok.status).toBe(200);
    const s = (await loadWorkspace(ctx.db, A.workspaceId))!;
    expect(s.projects!.find(x => x.id === sep.id)!.origin).toBe('workspace');
    expect(s.work.find(x => x.id === extra.id)!.projectId).toBe(sep.id);
    const two = await sync(p.id, { projects: [{ ...sep, id: crypto.randomUUID(), componentIds: [extra.id, w.id] }] });
    expect(two.status).toBe(409);
  });

  test('a confirmed scope goes stale when the configuration changes, not when a price does', async () => {
    let { p, w } = mine(await state());
    const fp = scopeFingerprint(await state(), p);
    expect((await sync(p.id, { projects: [{ ...p, designed: { at: new Date().toISOString(), scope: fp } }] })).status).toBe(200);
    let s = (await loadWorkspace(ctx.db, A.workspaceId))!;
    ({ p, w } = mine(s));
    expect(stepDone(s, p, 'discover', 'scope')).toBe(true);
    // A price edit: same fingerprint, still confirmed.
    await sync(p.id, { work: [{ ...w, estimate: { ...w.estimate, setupPrice: (w.estimate.setupPrice ?? 0) + 100 } }] });
    s = (await loadWorkspace(ctx.db, A.workspaceId))!;
    expect(scopeFingerprint(s, mine(s).p)).toBe(fp);
    expect(stepDone(s, mine(s).p, 'discover', 'scope')).toBe(true);
    // A capability change: the scope needs confirming again.
    const caps = mine(s).w.config.capabilities;
    const t = templateById(w.templateId)!;
    const optional = t.capabilities.find(c => !c.core && !caps.includes(c.id))?.id ?? t.capabilities.find(c => !c.core && caps.includes(c.id))!.id;
    await sync(p.id, { work: [{ ...mine(s).w, config: { ...mine(s).w.config, capabilities: caps.includes(optional) ? caps.filter(x => x !== optional) : [...caps, optional] } }] });
    s = (await loadWorkspace(ctx.db, A.workspaceId))!;
    expect(scopeFingerprint(s, mine(s).p)).not.toBe(fp);
    expect(stepDone(s, mine(s).p, 'discover', 'scope')).toBe(false);
    const stored = await ctx.db.query.projects.findFirst({ where: (x, { eq }) => eq(x.id, p.id) });
    expect(stored?.scopeFp).toBe(fp);
  });

  test('renaming to another client on the same website is refused (D15)', async () => {
    const { p, c } = mine(await state());
    const add = await a('POST', '/api/clients', { name: 'Corner Salon East', website: c.website });
    expect(add.status).toBe(200);
    const r = await sync(p.id, { client: { ...c, name: 'Corner Salon East' } });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('DUPLICATE');
  });

  test('decisions (M37): the agreement is the server’s; a shared version is compared by content; deleted fields stay deleted', async () => {
    const C = await savedWorkspace(ctx, 'sync-c@test.dev');
    const c = as(ctx, C.cookie);
    const load = async () => (await c('GET', '/api/workspace')).body.workspace as Workspace;
    const put = (id: string, projects: unknown[], work: unknown[] = []) => c('POST', '/api/projects/' + id + '/sync', { projects, work });
    let s = await load();
    let p = s.projects![0];
    p.designed = { at: new Date().toISOString(), scope: scopeFingerprint(s, p) };
    generateProposal(s, p);
    shareProposal(p);
    expect((await put(p.id, [p])).status).toBe(200);
    // Back from the server (jsonb reorders keys), then sent again with the keys reversed: still the same version.
    s = await load(); p = s.projects![0];
    const reversed = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).reverse());
    p.proposals = p.proposals!.map(v => reversed(v as never) as never);
    recordDecision(s, p, 'approved');
    p.agreement = { ...p.agreement!, setup: 1, monthly: 1 };
    expect((await put(p.id, [p])).status).toBe(200);
    s = (await loadWorkspace(ctx.db, C.workspaceId))!; p = s.projects![0];
    expect(p.agreement?.proposal).toBe(1);
    expect(p.agreement?.setup).toBeGreaterThan(1);
    // Editing a shared version is refused.
    const forged = structuredClone(p);
    forged.proposals![0].scope = 'changed';
    expect((await put(p.id, [forged])).status).toBe(409);
    // A revision draft the page starts and then discards is gone on the server too.
    startRevision(p);
    expect((await put(p.id, [p])).status).toBe(200);
    expect((await loadWorkspace(ctx.db, C.workspaceId))!.projects![0].revision).toBeTruthy();
    delete p.revision;
    expect((await put(p.id, [p])).status).toBe(200);
    expect((await loadWorkspace(ctx.db, C.workspaceId))!.projects![0].revision).toBeUndefined();
    // Declined and deleted: its versions and decisions go with it.
    expect((await c('DELETE', '/api/projects/' + p.id)).status).toBe(200);
    expect((await loadWorkspace(ctx.db, C.workspaceId))!.projects ?? []).toHaveLength(0);
  });
});
