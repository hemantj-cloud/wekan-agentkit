import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { AddExpenseRequest, MutationResponse, billingView, ledgerView } from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest, notFound } from '../errors';
import { loadWorkspace, mutate, requireWorkspace, workspaceDto } from '../services/workspace';

/** Billing is computed from the workspace on each request; only verified live releases count (domain `portfolio`). */
export function billingRoutes(app: FastifyInstance, { db }: Deps) {
  app.get('/api/billing', async req => {
    const { ws } = await requireWorkspace(db, req);
    return billingView((await loadWorkspace(db, ws.id))!);
  });

  app.get('/api/billing/:clientId', async req => {
    const { clientId } = req.params as { clientId: string };
    const { ws } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const client = s.clients.find(c => c.id === clientId);
    if (!client) throw notFound('Client not found.');
    return { client: { id: client.id, name: client.name }, ledger: ledgerView(s, client.id) };
  });

  app.post('/api/expenses', async req => {
    const body = AddExpenseRequest.parse(req.body);
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      if (!s.clients.some(c => c.id === body.clientId)) throw notFound('Client not found.');
      if (body.workId && !s.work.some(w => w.id === body.workId && w.clientId === body.clientId)) throw badRequest('That solution isn’t for this client.');
      const amount = Math.round(body.amount * 100) / 100;
      const e = { id: randomUUID(), clientId: body.clientId, workId: body.workId, label: body.label, amount, kind: body.kind, at: new Date().toISOString() };
      s.expenses = [...(s.expenses ?? []), e];
      return e.clientId;
    });
    return { ...MutationResponse.parse({ ...workspaceDto(ws, state), clientId: result }), ledger: ledgerView(state, result) };
  });

  app.delete('/api/expenses/:id', async req => {
    const { id } = req.params as { id: string };
    const { ws } = await requireWorkspace(db, req);
    const { result, state } = await mutate(db, ws.id, s => {
      const e = (s.expenses ?? []).find(x => x.id === id);
      if (!e) throw notFound('Expense not found.');
      s.expenses = (s.expenses ?? []).filter(x => x.id !== id);
      return e.clientId;
    });
    return { ...MutationResponse.parse({ ...workspaceDto(ws, state), clientId: result }), ledger: ledgerView(state, result) };
  });
}
