import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  MutationResponse, PatchWorkRequest, TestRunResponse, fingerprint, liveRelease, log, recordTests, removeWork, templateById,
  type Config, type Template, type Work, type Workspace,
} from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest, conflict, notFound } from '../errors';
import { loadWorkspace, mutate, requireWorkspace, workspaceDto, type WorkspaceRow } from '../services/workspace';

const respond = (ws: WorkspaceRow, state: Workspace, extra: Record<string, unknown> = {}) => MutationResponse.parse({ ...workspaceDto(ws, state), ...extra });

/** Finds a solution inside the (already workspace-scoped) state. */
export function workIn(s: Workspace, id: string): { w: Work; t: Template } {
  const w = s.work.find(x => x.id === id);
  const t = w && templateById(w.templateId);
  if (!w || !t) throw notFound('Solution not found.');
  return { w, t };
}

/** Rejects capabilities and connections the template doesn't have. */
function checkConfig(t: Template, c: Config) {
  if (c.capabilities.some(id => !t.capabilities.some(x => x.id === id))) throw badRequest('Unknown capability for this template.');
  if (Object.keys(c.connections).some(id => !t.integrations.some(i => i.id === id))) throw badRequest('Unknown integration for this template.');
}

/** Applies the founder's edit and writes the activity log entries the prototype recorded for it. */
function applyPatch(w: Work, t: Template, body: ReturnType<typeof PatchWorkRequest.parse>) {
  if (body.config) {
    checkConfig(t, body.config);
    const before = w.config;
    for (const i of t.integrations) {
      const was = before.connections[i.id] ?? 'none', now = body.config.connections[i.id] ?? 'none';
      if (was === now) continue;
      log(w, now === 'sandbox' ? 'Connected ' + i.name + ' in the sandbox (simulated).' : now === 'unavailable' ? 'Marked ' + i.name + ' as not available for this client.' : 'Disconnected ' + i.name + '.');
    }
    if (before.dataAccess !== body.config.dataAccess) log(w, body.config.dataAccess ? 'Recorded client approval for data access.' : 'Removed client approval for data access.');
    w.config = { ...body.config, capabilities: [...new Set(body.config.capabilities)] };
  }
  if (body.estimate) w.estimate = body.estimate as Work['estimate'];
  if (body.problem !== undefined) w.problem = body.problem.trim() || undefined;
  if (body.stage) w.stage = body.stage;
  if (body.previewed) w.previewed = fingerprint(w);
  w.updatedAt = new Date().toISOString();
}

export function workRoutes(app: FastifyInstance, { db }: Deps) {
  const idOf = (req: FastifyRequest) => (req.params as { id: string }).id;

  app.get('/api/work/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const { w } = workIn(s, idOf(req));
    return { work: w, client: s.clients.find(c => c.id === w.clientId) };
  });

  app.patch('/api/work/:id', async req => {
    const body = PatchWorkRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => { const { w, t } = workIn(s, idOf(req)); applyPatch(w, t, body); });
    return respond(ws, state, { workId: idOf(req) });
  });

  app.delete('/api/work/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const { w } = workIn(s, idOf(req));
      if (liveRelease(w)) throw conflict('WORK_LIVE', 'This solution is live. It can’t be removed.');
      removeWork(s, w.id);
      return { clientId: w.clientId, redirect: '/clients/' + w.clientId };
    });
    return respond(ws, state, result);
  });

  /** Runs the domain test suite on the server and stores the result bound to the configuration fingerprint. */
  app.post('/api/work/:id/tests', async req => {
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const { w, t } = workIn(s, idOf(req));
      const start = performance.now();
      recordTests(w, t);
      return { ms: performance.now() - start };
    });
    return TestRunResponse.parse({ ...workspaceDto(ws, state), workId: idOf(req), ms: result.ms });
  });
}
