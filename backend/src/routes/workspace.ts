import type { FastifyInstance } from 'fastify';
import { WorkspaceResponse } from '@agentkit/domain';
import type { Deps } from '../server';
import { loadWorkspace, requireWorkspace, workspaceDto } from '../services/workspace';

export function workspaceRoutes(app: FastifyInstance, { db }: Deps) {
  app.get('/api/workspace', async req => {
    const { ws } = await requireWorkspace(db, req);
    const state = (await loadWorkspace(db, ws.id))!;
    return WorkspaceResponse.parse(workspaceDto(ws, state));
  });
}
