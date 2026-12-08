import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  AdvanceRequest, DeployRequest, DeployResponse, IncidentPatch, MutationResponse, PatchWorkRequest, TestRunResponse,
  approved, envOf, previewed, recordBuild, verified, type Env,
  advanceDeploy, beginDeploy, deploySteps, deployable, fingerprint, latestRelease, liveRelease, log, recordTests, removeWork, templateById, verifyRelease,
  type Config, type Template, type Work, type Workspace,
} from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest, conflict, notFound } from '../errors';
import { loadWorkspace, mutate, requireWorkspace, workspaceDto, type WorkspaceRow } from '../services/workspace';

const respond = (ws: WorkspaceRow, state: Workspace, extra: Record<string, unknown> = {}) => MutationResponse.parse({ ...workspaceDto(ws, state), ...extra });

/** Finds a solution inside the (already workspace-scoped) state. */
/**
 * Production needs the client's approval of the current proposal (the agreement still matches scope and prices) and a
 * reviewed build (M38). Development and Staging stay open for rehearsal. Solutions outside a project have nothing approved.
 */
function productionGate(s: Workspace, w: Work, env: Env) {
  if (env !== 'production') return;
  const p = s.projects?.find(x => x.id === w.projectId || x.componentIds.includes(w.id));
  if (!p || !approved(s, p)) throw conflict('NOT_APPROVED', 'Production needs the client’s approval of the current proposal. Development and Staging stay open.');
  if (!previewed(w)) throw conflict('NOT_REVIEWED', 'Review and approve the tested build before deploying to Production.');
}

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

  /** Starts a (simulated) deployment, or resumes the failed/interrupted one for the same configuration. */
  app.post('/api/work/:id/releases', async req => {
    const { env } = DeployRequest.parse(req.body ?? {});
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const { w } = workIn(s, idOf(req));
      if (!deployable(w)) throw conflict('NOT_DEPLOYABLE', 'Every blocking test must pass for this configuration before it can be deployed.');
      productionGate(s, w, env);
      const latest = latestRelease(w, env);
      if (latest && latest.status === 'live' && latest.fingerprint === fingerprint(w)) return { version: latest.version, noop: true };
      const release = beginDeploy(w, env)!;
      w.stage = 'deploy';
      return { version: release.version, noop: false };
    });
    return DeployResponse.parse({ ...workspaceDto(ws, state), workId: idOf(req), ...result });
  });

  /** Builds the current configuration (deterministic; names the failing step and its fix) and stores it on the solution. */
  app.post('/api/work/:id/build', async req => {
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const { w, t } = workIn(s, idOf(req));
      const client = s.clients.find(c => c.id === w.clientId);
      if (!client) throw notFound('Client not found.');
      recordBuild(w, t, client);
    });
    return respond(ws, state, { workId: idOf(req) });
  });

  /** Runs the next deployment step. The server owns the sequence; the client only paces it. */
  app.post('/api/work/:id/releases/:version/advance', async req => {
    const { fail } = AdvanceRequest.parse(req.body ?? {});
    const version = Number((req.params as { version: string }).version);
    const { ws } = await requireWorkspace(db, req);
    const { result: stopped, state } = await mutate(db, ws.id, s => {
      const { w } = workIn(s, idOf(req));
      const release = w.releases.find(r => r.version === version);
      if (!release) throw notFound('Release not found.');
      if (release.status !== 'deploying') throw conflict('NOT_DEPLOYING', 'This release isn’t deploying.');
      // A newer configuration can't ride on an older deployment. The stop is committed before the 409 is returned.
      const gate = (() => { try { productionGate(s, w, envOf(release)); return true; } catch { return false; } })();
      if (release.fingerprint !== fingerprint(w) || !deployable(w) || !gate) {
        release.status = 'failed'; release.failedStep = release.step;
        log(w, 'Version ' + version + ' stopped: the configuration changed during deployment.');
        return true;
      }
      if (fail) log(w, 'Practice failure requested at “' + deploySteps[release.step] + '” (simulated).');
      advanceDeploy(w, version, fail);
      return false;
    });
    if (stopped) throw conflict('CONFIG_CHANGED', 'The configuration changed during deployment. Test it and deploy again.');
    return DeployResponse.parse({ ...workspaceDto(ws, state), workId: idOf(req), version });
  });

  /** Checks the deployed configuration (not the draft) and stores the result on the release. */
  app.post('/api/work/:id/releases/:version/verify', async req => {
    const version = Number((req.params as { version: string }).version);
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const { w, t } = workIn(s, idOf(req));
      const release = w.releases.find(r => r.version === version);
      if (!release) throw notFound('Release not found.');
      if (release.status !== 'live') throw conflict('NOT_LIVE', 'Only a live release can be verified.');
      verifyRelease(w, t, release);
      // As v34: a verified Production release of the current configuration ends the update in progress.
      if (verified(release) && envOf(release) === 'production' && release.fingerprint === fingerprint(w)) delete w.updating;
    });
    return DeployResponse.parse({ ...workspaceDto(ws, state), workId: idOf(req), version });
  });

  /** Incident handling: reconnect the integration, then a health check resolves it. */
  app.patch('/api/work/:id/incidents/:incidentId', async req => {
    const body = IncidentPatch.parse(req.body);
    const incidentId = (req.params as { incidentId: string }).incidentId;
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const { w, t } = workIn(s, idOf(req));
      const inc = w.incidents?.find(i => i.id === incidentId);
      if (!inc) throw notFound('Incident not found.');
      if (body.reconnected && !inc.reconnected) { inc.reconnected = true; log(w, 'Reconnected ' + (t.integrations.find(i => i.id === inc.integration)?.name ?? 'the connection') + ' (sandbox · simulated).'); }
      if (body.resolved && !inc.resolved) {
        if (!inc.reconnected && inc.integration) throw conflict('NOT_RECONNECTED', 'Reconnect the integration first.');
        inc.resolved = new Date().toISOString(); log(w, 'Resolved incident: ' + inc.title + '.');
      }
    });
    return respond(ws, state, { workId: idOf(req) });
  });
}
