import { and, eq, inArray } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { hostOf, matchesFor, normalizeWorkspace, type Agency, type Client, type Expense, type Project, type Proposal, type Work, type Workspace } from '@agentkit/domain';
import type { Db } from '../db/client';
import { clients, expenses, projects, proposalDecisions, proposals, revisions, work, workspaces } from '../db/schema';
import { readSession, userFor, type SessionUser } from '../auth/session';
import { conflict, notFound, unauthorized } from '../errors';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;
export type WorkspaceRow = typeof workspaces.$inferSelect;

export const toClient = (row: typeof clients.$inferSelect): Client => ({ ...(row.data as Omit<Client, 'id' | 'name' | 'website' | 'createdAt'>), id: row.id, name: row.name, website: row.website, createdAt: row.createdAt.toISOString() });
export const toWork = (row: typeof work.$inferSelect): Work => ({ ...(row.data as Omit<Work, 'id' | 'clientId' | 'templateId' | 'stage' | 'createdAt' | 'updatedAt'>), id: row.id, clientId: row.clientId, templateId: row.templateId, stage: row.stage as Work['stage'], createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const toExpense = (row: typeof expenses.$inferSelect): Expense => ({ id: row.id, clientId: row.clientId, workId: row.workId ?? undefined, label: row.label, amount: row.amountCents / 100, kind: row.kind as Expense['kind'], at: row.createdAt.toISOString() });

type ProjectRest = Omit<Project, 'id' | 'clientId' | 'phase' | 'step' | 'createdAt' | 'updatedAt' | 'proposals' | 'revisions'>;
type DecisionRow = typeof proposalDecisions.$inferSelect;
type ProposalRest = Omit<Proposal, 'version' | 'decision'>;

/** A project with its proposal versions (each with its latest decision) and its revisions, from their own tables. */
export function toProject(row: typeof projects.$inferSelect, versions: (typeof proposals.$inferSelect)[], decisions: DecisionRow[], revs: (typeof revisions.$inferSelect)[]): Project {
  const p: Project = { ...(row.data as ProjectRest), id: row.id, clientId: row.clientId, phase: row.phase as Project['phase'], createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
  if (row.step) p.step = row.step;
  const mine = versions.filter(v => v.projectId === row.id).sort((a, b) => a.version - b.version);
  if (mine.length) p.proposals = mine.map(v => {
    const latest = decisions.filter(d => d.projectId === row.id && d.version === v.version).at(-1);
    const x: Proposal = { ...(v.data as ProposalRest), version: v.version };
    if (latest) x.decision = { ...(latest.data as Omit<NonNullable<Proposal['decision']>, 'status' | 'at'>), status: latest.status as NonNullable<Proposal['decision']>['status'], at: latest.at.toISOString() };
    return x;
  });
  const r = revs.filter(x => x.projectId === row.id).sort((a, b) => a.seq - b.seq);
  if (r.length) p.revisions = r.map(x => x.data as NonNullable<Project['revisions']>[number]);
  return p;
}
function projectRow(workspaceId: string, p: Project) {
  const { id, clientId, phase, step, createdAt, updatedAt: _u, proposals: _p, revisions: _r, ...data } = p;
  return { id, workspaceId, clientId, phase, step: step ?? null, scopeFp: p.designed?.scope ?? null, data, createdAt: new Date(createdAt), updatedAt: new Date() };
}
/** JSON with object keys sorted: jsonb stores keys in its own order, so stored and incoming records compare by content. */
export const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, (x as Record<string, unknown>)[k]])) : x);
const proposalRest = (x: Proposal): ProposalRest => { const { version: _v, decision: _d, ...rest } = x; return rest; };

function clientRow(workspaceId: string, c: Client) {
  const { id, name, website, createdAt, ...data } = c;
  return { id, workspaceId, name, website, host: hostOf(website), data, createdAt: new Date(createdAt), updatedAt: new Date() };
}
export function workRow(workspaceId: string, w: Work) {
  const { id, clientId, templateId, stage, createdAt, updatedAt: _u, ...data } = w;
  return { id, workspaceId, clientId, templateId, stage, data, createdAt: new Date(createdAt), updatedAt: new Date() };
}

/** Loads a workspace as the domain record that model.ts operates on. Every query is filtered by the workspace id. */
export async function loadWorkspace(db: Conn, workspaceId: string, opts: { raw?: boolean } = {}): Promise<Workspace | undefined> {
  const reads = [
    () => db.select().from(workspaces).where(eq(workspaces.id, workspaceId)),
    () => db.select().from(clients).where(eq(clients.workspaceId, workspaceId)).orderBy(clients.createdAt),
    () => db.select().from(work).where(eq(work.workspaceId, workspaceId)).orderBy(work.createdAt),
    () => db.select().from(expenses).where(eq(expenses.workspaceId, workspaceId)).orderBy(expenses.createdAt),
    () => db.select().from(projects).where(eq(projects.workspaceId, workspaceId)).orderBy(projects.createdAt),
    () => db.select().from(proposals).where(eq(proposals.workspaceId, workspaceId)),
    () => db.select().from(proposalDecisions).where(eq(proposalDecisions.workspaceId, workspaceId)).orderBy(proposalDecisions.at, proposalDecisions.createdAt),
    () => db.select().from(revisions).where(eq(revisions.workspaceId, workspaceId)),
  ] as const;
  // On the pool the reads run together (one connection each). Inside a transaction they share one pg client, where
  // overlapping client.query() calls are deprecated (removed in pg@9), so they run one after another.
  const inTransaction = 'rollback' in db;
  const out: unknown[] = [];
  if (inTransaction) for (const r of reads) out.push(await r());
  else out.push(...await Promise.all(reads.map(r => r())));
  const [[ws], cs, ws2, ex, ps, vs, ds, rs] = out as [WorkspaceRow[], (typeof clients.$inferSelect)[], (typeof work.$inferSelect)[], (typeof expenses.$inferSelect)[],
    (typeof projects.$inferSelect)[], (typeof proposals.$inferSelect)[], DecisionRow[], (typeof revisions.$inferSelect)[]];
  if (!ws) return undefined;
  const state: Workspace = { version: 1, name: ws.name, agency: ws.agency as Agency, settings: ws.settings as Workspace['settings'], clients: cs.map(toClient), work: ws2.map(toWork), projects: ps.map(p => toProject(p, vs, ds, rs)), expenses: ex.map(toExpense), ready: true };
  // Every solution belongs to a project; solutions from before projects get one (`p-<work id>`) at the stage their progress implies.
  // On reads this is in memory only; the next write stores it (see mutate).
  return opts.raw ? state : normalizeWorkspace(state);
}

/** Writes back clients, solutions and expenses that a domain operation added, changed or removed. Scoped to one workspace. */
export async function persistChanges(db: Conn, workspaceId: string, before: Workspace, after: Workspace) {
  const was = new Map(before.clients.map(c => [c.id, canon(c)]));
  for (const c of after.clients) {
    if (was.get(c.id) === canon(c)) continue;
    const row = clientRow(workspaceId, c);
    await db.insert(clients).values(row).onConflictDoUpdate({ target: clients.id, set: { name: row.name, website: row.website, host: row.host, data: row.data, updatedAt: row.updatedAt }, setWhere: eq(clients.workspaceId, workspaceId) });
  }
  await persistProjects(db, workspaceId, before.projects ?? [], after.projects ?? []);
  const wasWork = new Map(before.work.map(w => [w.id, canon(w)]));
  for (const w of after.work) {
    if (wasWork.get(w.id) === canon(w)) continue;
    const row = workRow(workspaceId, w);
    await db.insert(work).values(row).onConflictDoUpdate({ target: work.id, set: { stage: row.stage, data: row.data, updatedAt: row.updatedAt }, setWhere: eq(work.workspaceId, workspaceId) });
  }
  const goneWork = before.work.filter(w => !after.work.some(x => x.id === w.id)).map(w => w.id);
  if (goneWork.length) await db.delete(work).where(and(eq(work.workspaceId, workspaceId), inArray(work.id, goneWork)));
  const goneProjects = (before.projects ?? []).filter(p => !(after.projects ?? []).some(x => x.id === p.id)).map(p => p.id);
  if (goneProjects.length) await db.delete(projects).where(and(eq(projects.workspaceId, workspaceId), inArray(projects.id, goneProjects)));
  const goneClients = before.clients.filter(c => !after.clients.some(x => x.id === c.id)).map(c => c.id);
  if (goneClients.length) await db.delete(clients).where(and(eq(clients.workspaceId, workspaceId), inArray(clients.id, goneClients)));
  const beforeEx = before.expenses ?? [], afterEx = after.expenses ?? [];
  for (const e of afterEx) {
    if (beforeEx.some(x => x.id === e.id)) continue;
    await db.insert(expenses).values({ id: e.id, workspaceId, clientId: e.clientId, workId: e.workId ?? null, label: e.label, amountCents: Math.round(e.amount * 100), kind: e.kind, createdAt: new Date(e.at) });
  }
  const goneEx = beforeEx.filter(e => !afterEx.some(x => x.id === e.id)).map(e => e.id);
  if (goneEx.length) await db.delete(expenses).where(and(eq(expenses.workspaceId, workspaceId), inArray(expenses.id, goneEx)));
}

/**
 * Projects, their proposal versions, decisions and revisions. A shared version is frozen and decisions and revisions are
 * append-only: a domain operation that tries to rewrite them is refused (409) rather than stored (the database refuses too).
 */
async function persistProjects(db: Conn, workspaceId: string, before: Project[], after: Project[]) {
  const was = new Map(before.map(p => [p.id, p]));
  for (const p of after) {
    const old = was.get(p.id);
    const row = projectRow(workspaceId, p);
    if (!old || canon(projectRow(workspaceId, old).data) !== canon(row.data) || old.phase !== p.phase || old.step !== p.step || old.clientId !== p.clientId)
      await db.insert(projects).values(row).onConflictDoUpdate({ target: projects.id, set: { clientId: row.clientId, phase: row.phase, step: row.step, scopeFp: row.scopeFp, data: row.data, updatedAt: row.updatedAt }, setWhere: eq(projects.workspaceId, workspaceId) });
    const oldVersions = new Map((old?.proposals ?? []).map(x => [x.version, x]));
    for (const x of oldVersions.values()) {
      if (!(p.proposals ?? []).some(y => y.version === x.version)) throw conflict('PROPOSAL_FROZEN', 'Proposal versions are kept; a version can’t be removed.');
    }
    for (const x of p.proposals ?? []) {
      const prev = oldVersions.get(x.version);
      const rest = proposalRest(x);
      if (prev?.sharedAt && canon(proposalRest(prev)) !== canon(rest)) throw conflict('PROPOSAL_FROZEN', 'Version ' + x.version + ' was shared with the client and can’t change. Changes go into a new version.');
      if (!prev || canon(proposalRest(prev)) !== canon(rest))
        await db.insert(proposals).values({ projectId: p.id, version: x.version, workspaceId, data: rest, sharedAt: x.sharedAt ? new Date(x.sharedAt) : null })
          .onConflictDoUpdate({ target: [proposals.projectId, proposals.version], set: { data: rest, sharedAt: x.sharedAt ? new Date(x.sharedAt) : null, updatedAt: new Date() }, setWhere: eq(proposals.workspaceId, workspaceId) });
      if (x.decision && canon(x.decision) !== canon(prev?.decision)) {
        const { status, at, ...data } = x.decision;
        await db.insert(proposalDecisions).values({ workspaceId, projectId: p.id, version: x.version, status, at: new Date(at), data });
      }
    }
    const oldRevs = old?.revisions ?? [], revs = p.revisions ?? [];
    if (oldRevs.some((r, i) => canon(r) !== canon(revs[i]))) throw conflict('REVISION_RECORDED', 'Applied revisions are kept as they were recorded.');
    for (let i = oldRevs.length; i < revs.length; i++) await db.insert(revisions).values({ workspaceId, projectId: p.id, seq: i, data: revs[i] });
  }
}

/** The signed-in user and their workspace. 401 when signed out, 404 when they have no workspace yet. */
export async function requireWorkspace(db: Db, req: FastifyRequest): Promise<{ user: SessionUser; ws: WorkspaceRow }> {
  const user = await userFor(db, await readSession(db, req));
  if (!user) throw unauthorized();
  const [ws] = await db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id));
  if (!ws) throw notFound('You don’t have a workspace yet.');
  return { user, ws };
}

/**
 * Runs a domain operation on the workspace in one transaction. The workspace row is locked first, so concurrent
 * requests for the same workspace apply one after another instead of overwriting each other.
 */
export async function mutate<T>(db: Db, workspaceId: string, fn: (state: Workspace, tx: Tx) => T | Promise<T>): Promise<{ result: T; state: Workspace }> {
  return db.transaction(async tx => {
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, workspaceId)).for('update');
    const before = await loadWorkspace(tx, workspaceId, { raw: true });
    if (!before) throw notFound('You don’t have a workspace yet.');
    const after = normalizeWorkspace(structuredClone(before));
    const result = await fn(after, tx);
    normalizeWorkspace(after);
    await persistChanges(tx, workspaceId, before, after);
    return { result, state: after };
  });
}

/** For clients without a solution: the strongest evidence-backed match, computed with the domain ranking. */
export function topMatches(state: Workspace) {
  const out: Record<string, { templateId: string; reason: string }> = {};
  for (const c of state.clients) {
    if (state.work.some(w => w.clientId === c.id)) continue;
    const m = matchesFor(c)[0];
    if (m) out[c.id] = { templateId: m.template.id, reason: m.reasons[0]?.label ?? '' };
  }
  return out;
}

/** The workspace as the API returns it. */
export function workspaceDto(ws: WorkspaceRow, state: Workspace) {
  return { workspace: { id: ws.id, owner: ws.owner, name: state.name, agency: state.agency, settings: state.settings ?? {}, clients: state.clients, work: state.work, projects: state.projects ?? [], expenses: state.expenses ?? [] }, matches: topMatches(state) };
}
