import { eq } from 'drizzle-orm';
import { hostOf, type Agency, type Client, type Work, type Workspace } from '@agentkit/domain';
import type { Db } from '../db/client';
import { clients, work, workspaces } from '../db/schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;

export const toClient = (row: typeof clients.$inferSelect): Client => ({ ...(row.data as Omit<Client, 'id' | 'name' | 'website' | 'createdAt'>), id: row.id, name: row.name, website: row.website, createdAt: row.createdAt.toISOString() });
export const toWork = (row: typeof work.$inferSelect): Work => ({ ...(row.data as Omit<Work, 'id' | 'clientId' | 'templateId' | 'stage' | 'createdAt' | 'updatedAt'>), id: row.id, clientId: row.clientId, templateId: row.templateId, stage: row.stage as Work['stage'], createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });

function clientRow(workspaceId: string, c: Client) {
  const { id, name, website, createdAt, ...data } = c;
  return { id, workspaceId, name, website, host: hostOf(website), data, createdAt: new Date(createdAt), updatedAt: new Date() };
}
function workRow(workspaceId: string, w: Work) {
  const { id, clientId, templateId, stage, createdAt, updatedAt: _u, ...data } = w;
  return { id, workspaceId, clientId, templateId, stage, data, createdAt: new Date(createdAt), updatedAt: new Date() };
}

/** Loads a workspace as the domain record that model.ts operates on. */
export async function loadWorkspace(db: Conn, workspaceId: string): Promise<Workspace | undefined> {
  const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  if (!ws) return undefined;
  const cs = await db.select().from(clients).where(eq(clients.workspaceId, workspaceId)).orderBy(clients.createdAt);
  const ws2 = await db.select().from(work).where(eq(work.workspaceId, workspaceId)).orderBy(work.createdAt);
  return { version: 1, name: ws.name, agency: ws.agency as Agency, clients: cs.map(toClient), work: ws2.map(toWork), ready: true };
}

/** Writes back clients and solutions that a domain operation added or changed. */
export async function persistChanges(db: Conn, workspaceId: string, before: Workspace, after: Workspace) {
  const was = new Map(before.clients.map(c => [c.id, JSON.stringify(c)]));
  for (const c of after.clients) {
    if (was.get(c.id) === JSON.stringify(c)) continue;
    const row = clientRow(workspaceId, c);
    await db.insert(clients).values(row).onConflictDoUpdate({ target: clients.id, set: { name: row.name, website: row.website, host: row.host, data: row.data, updatedAt: row.updatedAt } });
  }
  const wasWork = new Map(before.work.map(w => [w.id, JSON.stringify(w)]));
  for (const w of after.work) {
    if (wasWork.get(w.id) === JSON.stringify(w)) continue;
    const row = workRow(workspaceId, w);
    await db.insert(work).values(row).onConflictDoUpdate({ target: work.id, set: { stage: row.stage, data: row.data, updatedAt: row.updatedAt } });
  }
}
