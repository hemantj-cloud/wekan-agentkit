import { and, eq, inArray } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { hostOf, matchesFor, type Agency, type Client, type Expense, type Work, type Workspace } from '@agentkit/domain';
import type { Db } from '../db/client';
import { clients, expenses, work, workspaces } from '../db/schema';
import { readSession, userFor, type SessionUser } from '../auth/session';
import { notFound, unauthorized } from '../errors';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;
export type WorkspaceRow = typeof workspaces.$inferSelect;

export const toClient = (row: typeof clients.$inferSelect): Client => ({ ...(row.data as Omit<Client, 'id' | 'name' | 'website' | 'createdAt'>), id: row.id, name: row.name, website: row.website, createdAt: row.createdAt.toISOString() });
export const toWork = (row: typeof work.$inferSelect): Work => ({ ...(row.data as Omit<Work, 'id' | 'clientId' | 'templateId' | 'stage' | 'createdAt' | 'updatedAt'>), id: row.id, clientId: row.clientId, templateId: row.templateId, stage: row.stage as Work['stage'], createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const toExpense = (row: typeof expenses.$inferSelect): Expense => ({ id: row.id, clientId: row.clientId, workId: row.workId ?? undefined, label: row.label, amount: row.amountCents / 100, kind: row.kind as Expense['kind'], at: row.createdAt.toISOString() });

function clientRow(workspaceId: string, c: Client) {
  const { id, name, website, createdAt, ...data } = c;
  return { id, workspaceId, name, website, host: hostOf(website), data, createdAt: new Date(createdAt), updatedAt: new Date() };
}
function workRow(workspaceId: string, w: Work) {
  const { id, clientId, templateId, stage, createdAt, updatedAt: _u, ...data } = w;
  return { id, workspaceId, clientId, templateId, stage, data, createdAt: new Date(createdAt), updatedAt: new Date() };
}

/** Loads a workspace as the domain record that model.ts operates on. Every query is filtered by the workspace id. */
export async function loadWorkspace(db: Conn, workspaceId: string): Promise<Workspace | undefined> {
  const reads = [
    () => db.select().from(workspaces).where(eq(workspaces.id, workspaceId)),
    () => db.select().from(clients).where(eq(clients.workspaceId, workspaceId)).orderBy(clients.createdAt),
    () => db.select().from(work).where(eq(work.workspaceId, workspaceId)).orderBy(work.createdAt),
    () => db.select().from(expenses).where(eq(expenses.workspaceId, workspaceId)).orderBy(expenses.createdAt),
  ] as const;
  // On the pool the reads run together (one connection each). Inside a transaction they share one pg client, where
  // overlapping client.query() calls are deprecated (removed in pg@9), so they run one after another.
  const inTransaction = 'rollback' in db;
  const [[ws], cs, ws2, ex] = inTransaction
    ? [await reads[0](), await reads[1](), await reads[2](), await reads[3]()]
    : await Promise.all([reads[0](), reads[1](), reads[2](), reads[3]()]);
  if (!ws) return undefined;
  return { version: 1, name: ws.name, agency: ws.agency as Agency, clients: cs.map(toClient), work: ws2.map(toWork), expenses: ex.map(toExpense), ready: true };
}

/** Writes back clients, solutions and expenses that a domain operation added, changed or removed. Scoped to one workspace. */
export async function persistChanges(db: Conn, workspaceId: string, before: Workspace, after: Workspace) {
  const was = new Map(before.clients.map(c => [c.id, JSON.stringify(c)]));
  for (const c of after.clients) {
    if (was.get(c.id) === JSON.stringify(c)) continue;
    const row = clientRow(workspaceId, c);
    await db.insert(clients).values(row).onConflictDoUpdate({ target: clients.id, set: { name: row.name, website: row.website, host: row.host, data: row.data, updatedAt: row.updatedAt }, setWhere: eq(clients.workspaceId, workspaceId) });
  }
  const wasWork = new Map(before.work.map(w => [w.id, JSON.stringify(w)]));
  for (const w of after.work) {
    if (wasWork.get(w.id) === JSON.stringify(w)) continue;
    const row = workRow(workspaceId, w);
    await db.insert(work).values(row).onConflictDoUpdate({ target: work.id, set: { stage: row.stage, data: row.data, updatedAt: row.updatedAt }, setWhere: eq(work.workspaceId, workspaceId) });
  }
  const goneWork = before.work.filter(w => !after.work.some(x => x.id === w.id)).map(w => w.id);
  if (goneWork.length) await db.delete(work).where(and(eq(work.workspaceId, workspaceId), inArray(work.id, goneWork)));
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
    const before = await loadWorkspace(tx, workspaceId);
    if (!before) throw notFound('You don’t have a workspace yet.');
    const after = structuredClone(before);
    const result = await fn(after, tx);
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
  return { workspace: { id: ws.id, owner: ws.owner, name: state.name, agency: state.agency, clients: state.clients, work: state.work, expenses: state.expenses ?? [] }, matches: topMatches(state) };
}
