import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { capabilitiesFor, clientFacts, components, defaultIntro, framingFor, templateById } from '@agentkit/domain';
import type { Deps } from '../server';
import { badRequest } from '../errors';
import { loadWorkspace, requireWorkspace } from '../services/workspace';
import { projectIn } from './projects';
import { configurationTask, introTask, rankingTask, requirementsTask, revisionTask, scopeWordingTask, withCore } from '../ai/tasks';
import { requirementSections, sourceFor } from '../ai/sections';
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

const SectionBody = z.object({ section: z.number().int().nonnegative().default(0) });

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
        const { section } = SectionBody.parse(req.body ?? {});
        const sections = requirementSections(client, p);
        const part = sections[section];
        if (!part) return { feature, source: 'fallback', reason: 'no-notes', requirements: [], sections: sections.length };
        const r = await run(requirementsTask, { notes: part.notes });
        const have = new Set((p.requirements ?? []).map(x => x.text.trim().toLowerCase()));
        const requirements = r.output.flatMap(item => {
          const source = sourceFor(part, item.quote);
          if (!source || have.has(item.text.trim().toLowerCase())) return [];
          have.add(item.text.trim().toLowerCase());
          return [{ ...item, sourceName: source.name, source: source.file ? 'file' : 'note' }];
        });
        return { feature, source: r.source, reason: r.reason, requirements, sections: sections.length };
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
