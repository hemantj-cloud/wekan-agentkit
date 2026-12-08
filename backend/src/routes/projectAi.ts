import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { capabilitiesFor, clientFacts, components, defaultIntro, framingFor, templateById, type Workspace } from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest } from '../errors';
import { loadWorkspace, requireWorkspace } from '../services/workspace';
import { projectIn } from './projects';
import { configurationTask, introTask, rankingTask, requirementsTask, revisionTask, scopeWordingTask, withCore } from '../ai/tasks';
import type { AiContext, AiResult } from '../ai/service';
import type { Task } from '../ai/tasks';

/**
 * Project AI features (M42 A2, D32). One endpoint per feature; each builds the task's input from the stored project, client
 * and solution (never from the browser, except the revision request text), runs it through the AI service (mode, caps, rule
 * checks, fallback) and returns `source: 'model' | 'fallback'`. Nothing is saved here: the screen shows the result as a
 * labelled suggestion and the agency's accept goes through the normal project sync.
 */
export const AI_FEATURES = ['ranking', 'requirements', 'configuration', 'scope-wording', 'intro', 'revision'] as const;
export type AiFeature = typeof AI_FEATURES[number];
/** Wording that differs only in case, spacing or end punctuation isn't a suggestion. */
const same = (x: string) => x.toLowerCase().replace(/\s+/g, ' ').replace(/[\s.!;:,]+$/, '').trim();
const RevisionBody = z.object({ request: z.string().trim().min(1).max(6000) });

/** Everything the agency wrote about the client and this project: the only input requirement discovery may quote. */
export const notesOf = (s: Workspace, projectId: string) => {
  const p = projectIn(s, projectId);
  const c = s.clients.find(x => x.id === p.clientId);
  return [c?.note, p.problem, p.process, ...(c?.files ?? []).map(f => f.text)].map(x => x?.trim()).filter(Boolean).join('\n\n');
};

export function projectAiRoutes(app: FastifyInstance, { db, ai }: Deps) {
  app.post('/api/projects/:id/ai/:feature', async (req: FastifyRequest) => {
    const { id, feature } = req.params as { id: string; feature: string };
    if (!(AI_FEATURES as readonly string[]).includes(feature)) throw badRequest('Unknown AI feature.');
    const { ws, user } = await requireWorkspace(db, req);
    const s = (await loadWorkspace(db, ws.id))!;
    const p = projectIn(s, id);
    const client = s.clients.find(c => c.id === p.clientId)!;
    const w = components(s, p)[0];
    const t = w ? templateById(w.templateId) : undefined;
    const ctx: AiContext = { workspaceId: ws.id, userId: user.id, email: user.email, projectId: p.id, ip: req.ip };
    const facts = clientFacts({ ...client, note: [client.note, p.problem].filter(Boolean).join('\n') });
    const run = async <I, O>(task: Task<I, O>, input: I): Promise<AiResult<O>> =>
      ai ? ai.run(task, input, ctx) : { output: task.fallback(input), source: 'fallback', reason: 'no-model' };

    switch (feature as AiFeature) {
      case 'ranking': {
        const r = await run(rankingTask, { facts });
        return { feature, source: r.source, reason: r.reason, order: r.output };
      }
      case 'requirements': {
        const notes = notesOf(s, p.id);
        const r = notes ? await run(requirementsTask, { notes }) : { output: [] as never[], source: 'fallback' as const, reason: 'no-notes' };
        const have = new Set((p.requirements ?? []).map(x => x.text.trim().toLowerCase()));
        return { feature, source: r.source, reason: r.reason, requirements: r.output.filter(x => !have.has(x.text.trim().toLowerCase())) };
      }
      case 'configuration': {
        if (!w || !t) throw badRequest('Choose a solution first.');
        const r = await run(configurationTask, { t, facts, kindCaps: capabilitiesFor(t, client) });
        return { feature, source: r.source, reason: r.reason, workId: w.id, capabilities: withCore(t, r.output) };
      }
      case 'scope-wording': {
        const reqs = p.requirements ?? [];
        const r = reqs.length ? await run(scopeWordingTask, { lines: reqs.map(x => x.text) }) : { output: [], source: 'fallback' as const, reason: 'nothing-to-word' };
        return { feature, source: r.source, reason: r.reason, lines: reqs.map((x, i) => ({ id: x.id, text: x.text, suggested: r.output[i] ?? x.text })).filter(x => same(x.suggested) !== same(x.text)) };
      }
      case 'intro': {
        const fallback = defaultIntro(s, p);
        const r = await run(introTask, {
          client: client.name, agency: s.settings?.logoText || s.name, solution: p.name,
          outcome: t && w ? framingFor(t, w.config.capabilities).outcome : '', problem: p.problem, fallback,
        });
        return { feature, source: r.source, reason: r.reason, intro: r.output };
      }
      case 'revision': {
        const { request } = RevisionBody.parse(req.body);
        const r = await run(revisionTask, { request });
        return { feature, source: r.source, reason: r.reason, areas: r.output };
      }
    }
  });
}
