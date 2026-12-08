import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CreateProjectRequest, MutationResponse, PatchProjectRequest, SyncProjectRequest, blankClient, createProject, hostOf, inferName, upsertClient, deleteProject, phaseSteps, projectNext, templateById,
  type Project, type Workspace,
} from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest, conflict, notFound } from '../errors';
import { loadWorkspace, mutate, requireWorkspace, workspaceDto, type WorkspaceRow } from '../services/workspace';
import { applyProjectSync } from '../services/projectSync';

const respond = (ws: WorkspaceRow, state: Workspace, extra: Record<string, unknown> = {}) => MutationResponse.parse({ ...workspaceDto(ws, state), ...extra });

/** Finds a project inside the (already workspace-scoped) state. */
export function projectIn(s: Workspace, id: string): Project {
  const p = s.projects?.find(x => x.id === id);
  if (!p) throw notFound('Project not found.');
  return p;
}

/** The path a project opens at: its stage and step, or where the domain says the work waits. */
export const projectPath = (s: Workspace, p: Project) => { const n = projectNext(s, p); return '/projects/' + p.id + '/' + n.phase + '/' + n.step; };

export function projectRoutes(app: FastifyInstance, { db }: Deps) {
  const idOf = (req: FastifyRequest) => (req.params as { id: string }).id;

  app.get('/api/projects/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const p = projectIn(s, idOf(req));
    return { project: p, client: s.clients.find(c => c.id === p.clientId), next: projectNext(s, p) };
  });

  /**
   * A new project (v34 `NewProject`): for an existing client or a new one, optionally from a template. The client details were
   * just confirmed, so Discovery opens at Questions; a template already in a project for this client reopens that project.
   */
  app.post('/api/projects', async req => {
    const body = CreateProjectRequest.parse(req.body);
    const t = body.templateId ? templateById(body.templateId) : undefined;
    if (body.templateId && !t) throw badRequest('That template doesn’t exist.');
    if (body.seed && !t) throw badRequest('Choose a template to start from.');
    if (body.seed?.capabilities?.some(id => !t!.capabilities.some(c => c.id === id))) throw badRequest('Unknown capability for this template.');
    if (body.client && !body.client.name && !hostOf(body.client.website)) throw badRequest('Add the client’s website or name.');
    if (body.client?.website && !hostOf(body.client.website)) throw badRequest('That website doesn’t look right. Try something like example.com.');
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const c = body.clientId ? s.clients.find(x => x.id === body.clientId)
        : upsertClient(s, { ...blankClient(), name: body.client!.name || inferName(undefined, body.client!.website), website: body.client!.website, nameEdited: Boolean(body.client!.name) });
      if (!c) throw notFound('Client not found.');
      const existed = new Set((s.projects ?? []).map(p => p.id));
      const seed = body.seed ? () => ({ caps: body.seed!.capabilities, estimate: body.seed!.estimate as never, progress: body.seed!.progress as never, problem: body.seed!.problem }) : undefined;
      const p = createProject(s, c.id, body.templateId ? [body.templateId] : [], body.templateId ? 'template' : 'workspace', seed);
      p.clientConfirmed ??= new Date().toISOString();
      const fresh = !existed.has(p.id);
      const redirect = !fresh ? projectPath(s, p) + '?resumed' : '/projects/' + p.id + '/discover/questions';
      return { clientId: c.id, projectId: p.id, redirect };
    });
    return respond(ws, state, result);
  });

  /** The records a project page changed (v34 edit functions), validated and stored in one transaction. */
  app.post('/api/projects/:id/sync', async req => {
    const body = SyncProjectRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => { applyProjectSync(s, idOf(req), body); });
    return respond(ws, state, { projectId: idOf(req) });
  });

  /** Records where the agency is (stage and step). Gates are the domain's; this only remembers the position. */
  app.patch('/api/projects/:id', async req => {
    const body = PatchProjectRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const p = projectIn(s, idOf(req));
      const phase = body.phase ?? p.phase;
      if (body.step !== undefined && !phaseSteps[phase].some(x => x.id === body.step)) throw badRequest('That step isn’t part of this stage.');
      if (body.component !== undefined && !p.componentIds.includes(body.component)) throw badRequest('That solution isn’t part of this project.');
      if (body.phase) { p.phase = body.phase; if (body.step === undefined) p.step = phaseSteps[phase][0].id; }
      if (body.step !== undefined) p.step = body.step;
      if (body.component !== undefined) p.component = body.component;
    });
    return respond(ws, state, { projectId: idOf(req) });
  });

  /** Removes one project and its solution. Refused once anything in it is live. */
  app.delete('/api/projects/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const p = projectIn(s, idOf(req));
      if (!deleteProject(s, p.id)) throw conflict('PROJECT_LIVE', 'This project has a live solution. It can’t be removed.');
      return { clientId: p.clientId, redirect: '/projects' };
    });
    return respond(ws, state, result);
  });
}
