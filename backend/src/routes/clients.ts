import type { FastifyInstance, FastifyRequest } from 'fastify';
import { interpret, retryInput } from '../ai/interpret';
import {
  AddClientRequest, ImportRequest, ImportResponse, MutationResponse, PatchClientRequest, PutDraftRequest, SiteReadRequest,
  blankClient, findClient, hostOf, inferName, sameSiteClients, importRows, liveRelease, needs, templateById, upsertClient, withRetry, type Workspace,
} from '@agentkit/domain';
import type { Deps } from '../server';
import { HttpError, badRequest, conflict, notFound } from '../errors';
import { loadWorkspace, mutate, requireWorkspace, workspaceDto, type WorkspaceRow } from '../services/workspace';
import { attachSite, getOrCreateDraft, intakeScope, putDraft, restartDraft, saveIntake } from '../services/onboarding';
import { limit } from '../services/rateLimit';
import { readSite } from '../services/siteReader';
import { cachedRead } from '../services/siteCache';
import { draftAi } from './draftAi';

const needIds = new Set<string>(needs.map(n => n.id));
const respond = (ws: WorkspaceRow, state: Workspace, extra: { clientId?: string | null; workId?: string | null; projectId?: string | null; redirect?: string } = {}) => MutationResponse.parse({ ...workspaceDto(ws, state), ...extra });

/** Neutralises spreadsheet formulas (=, +, -, @) and quotes cells for CSV. */
export function csvCell(v: string) {
  const safe = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

/** Only the same client (same website and name) is a duplicate; another name on the same website is a separate client (D15). */
const duplicate = (existing: { id: string; name: string }) => new HttpError(409, 'DUPLICATE', existing.name + ' is already in your clients.', { clientId: existing.id });

export function clientRoutes(app: FastifyInstance, deps: Deps) {
  const { db } = deps;
  const read = (host: string) => cachedRead(db, host, deps.readSite ?? readSite);
  const idOf = (req: FastifyRequest) => (req.params as { id: string }).id;

  app.get('/api/clients', async req => {
    const { ws } = await requireWorkspace(db, req);
    const state = (await loadWorkspace(db, ws.id))!;
    return { clients: state.clients };
  });

  /** The short form: a client by name and website. Solutions start as projects (`POST /api/projects`). */
  app.post('/api/clients', async req => {
    const body = AddClientRequest.parse(req.body);
    if (body.website && !hostOf(body.website)) throw badRequest('That website doesn’t look right. Try something like example.com.');
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const existing = findClient(s, body);
      if (existing) throw duplicate(existing);
      const c = upsertClient(s, { ...blankClient(), name: body.name, website: body.website });
      return { clientId: c.id, workId: null, redirect: '/clients/' + c.id };
    });
    return respond(ws, state, result);
  });

  app.post('/api/clients/import', async req => {
    const body = ImportRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const preview = (s: Workspace) => {
      const { clients, skipped, error } = importRows(body.rows);
      const seen: Workspace = { ...s, clients: [...s.clients] };
      const rows = clients.map(c => {
        const dup = findClient(seen, c);
        const sameSite = dup ? [] : sameSiteClients(seen, c).map(x => x.name);
        if (!dup) seen.clients.push({ ...c, id: 'new-' + seen.clients.length });
        return { c, dup, sameSite };
      });
      return { rows, skipped, error };
    };
    if (body.dryRun) {
      const p = preview((await loadWorkspace(db, ws.id))!);
      return ImportResponse.parse({ clients: p.rows.map(({ c, dup, sameSite }) => ({ name: c.name, website: c.website, note: c.note, duplicateOf: dup ? dup.id : null, sameSite })), skipped: p.skipped, error: p.error, added: 0, duplicates: p.rows.filter(r => r.dup).length });
    }
    const { result } = await mutate(db, ws.id, s => {
      const p = preview(s);
      if (p.error) return { ...p, added: 0, duplicates: 0 };
      let added = 0, duplicates = 0;
      for (const { c } of p.rows) { if (findClient(s, c)) { duplicates++; continue; } upsertClient(s, c); added++; }
      return { ...p, added, duplicates };
    });
    return ImportResponse.parse({ clients: [], skipped: result.skipped, error: result.error, added: result.added, duplicates: result.duplicates });
  });

  app.get('/api/clients/export.csv', async (req, reply) => {
    const { ws } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const rows = [['name', 'website', 'needs', 'notes', 'solutions'], ...s.clients.map(c => [c.name, c.website, c.told.join('; '), c.note, s.work.filter(w => w.clientId === c.id).map(w => templateById(w.templateId)?.name ?? '').join('; ')])];
    const name = (s.name.replace(/[^\w]+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'agency') + '-clients.csv';
    return reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', 'attachment; filename="' + name + '"').send(rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n');
  });

  /* ---------- intake: the onboarding journey inside the workspace, without registration ---------- */
  const intake = async (req: FastifyRequest) => { const { ws, user } = await requireWorkspace(db, req); return { ws, user, scope: intakeScope(ws.id, user.id), userId: user.id }; };
  app.get('/api/clients/intake', async req => ({ draft: await getOrCreateDraft(db, (await intake(req)).scope) }));
  app.put('/api/clients/intake', async req => {
    const body = PutDraftRequest.parse(req.body);
    return { draft: await putDraft(db, (await intake(req)).scope, body.draft as never, body.activeMsDelta) };
  });
  app.post('/api/clients/intake/restart', async req => ({ draft: await restartDraft(db, (await intake(req)).scope) }));
  app.post('/api/clients/intake/site-read', async req => {
    const { url, retry, refresh } = SiteReadRequest.parse(req.body);
    const host = hostOf(url);
    if (!host) throw badRequest('That doesn’t look like a website address.');
    const { ws, user, scope } = await intake(req);
    await limit(db, 'site:ws:' + ws.id, 10, 60_000);
    // Same AI findings as onboarding (D32): the intake is the onboarding journey inside the workspace.
    const raw = retry ? retryInput((await getOrCreateDraft(db, scope)).client, host) : refresh ? await (deps.readSite ?? readSite)(host) : await read(host);
    const site = await interpret(deps.ai, raw, inferName(raw, url), { workspaceId: ws.id, userId: user.id, email: user.email, ip: req.ip });
    await attachSite(db, scope, site, host, retry);
    return { site };
  });
  app.post('/api/clients/intake/ai/:feature', async req => {
    const { ws, user, scope } = await intake(req);
    return draftAi(deps.ai, await getOrCreateDraft(db, scope), (req.params as { feature: string }).feature, req.body, { workspaceId: ws.id, userId: user.id, email: user.email, ip: req.ip });
  });
  app.post('/api/clients/intake/save', async req => {
    const { ws, userId } = await intake(req);
    const { state, ...result } = await saveIntake(db, ws.id, userId);
    return respond(ws, state, result);
  });

  /* ---------- one client ---------- */
  app.get('/api/clients/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const client = s.clients.find(c => c.id === idOf(req));
    if (!client) throw notFound('Client not found.');
    return { client, work: s.work.filter(w => w.clientId === client.id) };
  });

  app.patch('/api/clients/:id', async req => {
    const body = PatchClientRequest.parse(req.body);
    if (body.website && !hostOf(body.website)) throw badRequest('That website doesn’t look right. Try something like example.com.');
    if (body.told?.some(x => !needIds.has(x))) throw badRequest('Unknown need.');
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const c = s.clients.find(x => x.id === idOf(req));
      if (!c) throw notFound('Client not found.');
      const next = { name: body.name ?? c.name, website: body.website ?? c.website };
      const other = findClient({ ...s, clients: s.clients.filter(x => x.id !== c.id) }, next);
      if ((body.name !== undefined || body.website !== undefined) && other) throw duplicate(other);
      if (hostOf(next.website) !== hostOf(c.website)) delete c.site;
      Object.assign(c, next);
      if (body.note !== undefined) c.note = body.note;
      if (body.told !== undefined) c.told = [...new Set(body.told)];
    });
    return respond(ws, state, { clientId: idOf(req) });
  });

  app.delete('/api/clients/:id', async req => {
    const { ws } = await requireWorkspace(db, req);
    const { state } = await mutate(db, ws.id, s => {
      const c = s.clients.find(x => x.id === idOf(req));
      if (!c) throw notFound('Client not found.');
      if (s.work.some(w => w.clientId === c.id && liveRelease(w))) throw conflict('CLIENT_LIVE', 'This client has a live solution. Retire it before removing the client.');
      s.work = s.work.filter(w => w.clientId !== c.id);
      s.projects = (s.projects ?? []).filter(p => p.clientId !== c.id);
      s.expenses = (s.expenses ?? []).filter(e => e.clientId !== c.id);
      s.clients = s.clients.filter(x => x.id !== c.id);
    });
    return respond(ws, state);
  });

  app.post('/api/clients/:id/site-read', async req => {
    const { user, ws } = await requireWorkspace(db, req);
    const before = (await loadWorkspace(db, ws.id))!;
    const c0 = before.clients.find(x => x.id === idOf(req));
    if (!c0) throw notFound('Client not found.');
    const host = hostOf(c0.website);
    if (!host) throw badRequest('This client has no website to read.');
    await limit(db, 'site:ws:' + ws.id, 10, 60_000);
    const retry = (req.body as { retry?: boolean } | undefined)?.retry === true;
    const raw = retry ? retryInput(c0, host) : await read(host);
    const site = await interpret(deps.ai, raw, inferName(raw, c0.website), { workspaceId: ws.id, userId: user.id, email: user.email, ip: req.ip });
    const { state } = await mutate(db, ws.id, s => {
      const c = s.clients.find(x => x.id === idOf(req));
      if (!c || hostOf(c.website) !== host) return;
      if (!retry) c.site = site;
      else if (c.site?.retryable && c.site.at === site.at) Object.assign(c, withRetry(c, site));
    });
    return respond(ws, state, { clientId: idOf(req) });
  });
}
