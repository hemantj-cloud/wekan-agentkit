import type { FastifyInstance } from 'fastify';
import { and, eq, inArray } from 'drizzle-orm';
import { DeleteWorkspaceRequest, PatchWorkspaceRequest, WorkspaceResponse } from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest } from '../errors';
import { clients, expenses, onboardingDrafts, rateLimits, work, workspaces } from '../db/schema';
import { loadWorkspace, requireWorkspace, workspaceDto } from '../services/workspace';

export function workspaceRoutes(app: FastifyInstance, { db }: Deps) {
  app.get('/api/workspace', async req => {
    const { ws } = await requireWorkspace(db, req);
    const state = (await loadWorkspace(db, ws.id))!;
    return WorkspaceResponse.parse(workspaceDto(ws, state));
  });

  /** Agency name, owner's name and the agency profile used for builder recommendations. */
  app.patch('/api/workspace', async req => {
    const body = PatchWorkspaceRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const patch: Partial<typeof workspaces.$inferInsert> = { updatedAt: new Date() };
    if (body.name !== undefined) patch.name = body.name;
    if (body.owner !== undefined) patch.owner = body.owner;
    if (body.agency !== undefined) patch.agency = body.agency;
    if (body.settings !== undefined) patch.settings = Object.fromEntries(Object.entries(body.settings).filter(([, v]) => v !== undefined && v !== ''));
    const [row] = await db.update(workspaces).set(patch).where(eq(workspaces.id, ws.id)).returning();
    const state = (await loadWorkspace(db, ws.id))!;
    return WorkspaceResponse.parse(workspaceDto(row, state));
  });

  /** Deletes the workspace and everything in it, in one transaction. The Google account and session stay; the founder can start again. */
  app.delete('/api/workspace', async req => {
    const { confirm } = DeleteWorkspaceRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    if (confirm.trim() !== ws.name.trim()) throw badRequest('Type the workspace name exactly to confirm.');
    await db.transaction(async tx => {
      await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, ws.id)).for('update');
      await tx.delete(expenses).where(eq(expenses.workspaceId, ws.id));
      await tx.delete(work).where(eq(work.workspaceId, ws.id));
      await tx.delete(clients).where(eq(clients.workspaceId, ws.id));
      await tx.delete(onboardingDrafts).where(eq(onboardingDrafts.workspaceId, ws.id));
      await tx.delete(rateLimits).where(inArray(rateLimits.key, ['site:ws:' + ws.id]));
      await tx.delete(workspaces).where(and(eq(workspaces.id, ws.id), eq(workspaces.ownerUserId, ws.ownerUserId)));
    });
    req.log.info({ workspaceId: ws.id }, 'workspace deleted');
    return { deleted: true, redirect: '/' };
  });
}
