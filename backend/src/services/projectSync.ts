import { agreementFor, fingerprint, findClient, hostOf, latestProposal, normalizeWorkspace, templateById, type Client, type Project, type Work, type Workspace } from '@agentkit/domain';
import type { SyncProjectBody } from '@agentkit/domain';
import { HttpError, badRequest, conflict, notFound } from '../errors';
import { canon } from './workspace';

/**
 * Applies the records a project page changed (v34's `edit`, `editP`, `editClient`, `changeWork`, `changeScope`), for one
 * project's client only. The page proposes; this decides (D19): records outside the client are refused, server-owned fields
 * (homepage reads, tests, releases, builds, usage, incidents, the client's recorded agreement) keep their stored values, a new
 * project holds at most one solution, and shared proposals, decisions and revisions stay as they are (`persistProjects`).
 */
/**
 * Makes `target` the incoming record (fields the page deleted, such as a finished revision draft, go too), with `keep`, the
 * values the server owns, on top. `keep` is read before anything changes.
 */
function replaceWith<T extends object>(target: T, next: object, keep: Partial<T>) {
  const t = target as Record<string, unknown>;
  for (const k of Object.keys(t)) delete t[k];
  Object.assign(t, next, keep);
  for (const [k, v] of Object.entries(t)) if (v === undefined) delete t[k];
}

export function applyProjectSync(s: Workspace, projectId: string, body: SyncProjectBody, now = new Date().toISOString()) {
  const p = s.projects?.find(x => x.id === projectId);
  if (!p) throw notFound('Project not found.');
  const clientId = p.clientId;

  if (body.client) {
    if (body.client.id !== clientId) throw badRequest('That client doesn’t belong to this project.');
    const c = s.clients.find(x => x.id === clientId)!;
    const next = body.client as Client;
    const other = findClient({ ...s, clients: s.clients.filter(x => x.id !== c.id) }, { name: next.name, website: next.website });
    if (other && (next.name !== c.name || hostOf(next.website) !== hostOf(c.website))) {
      throw new HttpError(409, 'DUPLICATE', other.name + ' is already in your clients.', { clientId: other.id });
    }
    const moved = hostOf(next.website) !== hostOf(c.website);
    if (next.website && !hostOf(next.website)) throw badRequest('That website doesn’t look right. Try something like example.com.');
    replaceWith(c, next, { id: c.id, createdAt: c.createdAt, origin: c.origin, site: moved ? undefined : c.site, ...(moved ? { findings: undefined } : {}) });
  }

  const works = new Map(s.work.map(w => [w.id, w]));
  const projects = new Map((s.projects ?? []).map(x => [x.id, x]));
  const incomingProjectIds = new Set(body.projects.map(x => x.id));
  for (const x of body.projects) if (x.clientId !== clientId) throw badRequest('A project for another client can’t be changed here.');

  for (const raw of body.work) {
    const w = raw as unknown as Work;
    if (w.clientId !== clientId) throw badRequest('A solution for another client can’t be changed here.');
    const old = works.get(w.id);
    if (old) {
      if (old.clientId !== clientId) throw notFound('Solution not found.');
      // "Reviewed" is the agency's statement about the build as it is now: a new mark is bound by the server to the current
      // fingerprint; an unchanged one keeps its stored value (so a stale review can't be carried onto a new configuration).
      const reviewed = w.previewed !== old.previewed && Boolean(w.previewed);
      const keptReview = w.previewed === old.previewed ? old.previewed : undefined;
      replaceWith(old, w, { previewed: keptReview,
        id: old.id, clientId, templateId: old.templateId, createdAt: old.createdAt, projectId: old.projectId ?? w.projectId,
        tests: old.tests, releases: old.releases, usage: old.usage, incidents: old.incidents, build: old.build, updatedAt: now,
      });
      if (reviewed) old.previewed = fingerprint(old);
    } else {
      if (!templateById(w.templateId)) throw badRequest('That template doesn’t exist.');
      if (!w.projectId || !(projects.has(w.projectId) || incomingProjectIds.has(w.projectId))) throw badRequest('A new solution needs its project.');
      if (s.work.some(x => x.clientId === clientId && x.templateId === w.templateId && x.projectId && x.projectId !== w.projectId)) throw conflict('IN_ANOTHER_PROJECT', 'That solution is already in another project for this client.');
      const fresh: Work = { ...w, clientId, createdAt: now, updatedAt: now, releases: [] };
      delete fresh.tests; delete fresh.usage; delete fresh.incidents; delete fresh.build; delete fresh.previewed;
      s.work.push(fresh);
      works.set(fresh.id, fresh);
    }
  }

  const decided: Project[] = [];
  for (const raw of body.projects) {
    const x = raw as unknown as Project;
    const old = projects.get(x.id);
    // A decision is recorded against a version the client saw: refuse one on a version that isn't shared.
    const before = new Map((old?.proposals ?? []).map(v => [v.version, canon(v.decision ?? null)]));
    const changedDecision = (x.proposals ?? []).filter(v => before.get(v.version) !== canon(v.decision ?? null) && v.decision);
    if (changedDecision.some(v => !v.sharedAt)) throw conflict('NOT_SHARED', 'Share this proposal version before recording the client’s decision.');
    for (const id of x.componentIds) {
      const w = works.get(id);
      if (!w || w.clientId !== clientId) throw badRequest('A project can only hold this client’s solutions.');
      const holder = [...projects.values()].find(y => y.id !== x.id && y.componentIds.includes(id) && !incomingProjectIds.has(y.id));
      if (holder) throw conflict('IN_ANOTHER_PROJECT', 'That solution is already in another project.');
    }
    if (old) {
      // One solution per project; older multi-solution projects keep what they hold but don't grow (v34).
      if (x.componentIds.length > Math.max(1, old.componentIds.length)) throw conflict('ONE_SOLUTION', 'A project holds one solution. Start a separate project for another.');
      replaceWith(old, x, { id: old.id, clientId, createdAt: old.createdAt, origin: old.origin, agreement: old.agreement, updatedAt: now });
      if (changedDecision.length) decided.push(old);
    } else {
      if (x.componentIds.length > 1) throw conflict('ONE_SOLUTION', 'A project holds one solution.');
      const fresh: Project = { ...x, clientId, createdAt: now, updatedAt: now, origin: 'workspace' };
      delete fresh.agreement; delete fresh.proposals; delete fresh.revisions;
      s.projects = [...(s.projects ?? []), fresh];
      projects.set(fresh.id, fresh);
    }
  }
  // The agreement Production checks (M38) is the server's: computed from the project as stored, for a newly approved version.
  for (const x of decided) {
    const v = latestProposal(x);
    if (v?.sharedAt && v.decision?.status === 'approved') x.agreement = { ...agreementFor(s, x), at: v.decision.at, proposal: v.version };
    else if (v && x.agreement?.proposal === v.version) delete x.agreement;
  }
  for (const w of s.work) if (w.clientId === clientId) w.projectId = [...projects.values()].find(x => x.componentIds.includes(w.id))?.id ?? w.projectId;
  normalizeWorkspace(s);
  return p;
}
