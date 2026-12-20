import { z } from 'zod';
import { capabilitiesFor, clientFacts, findingsFor, websiteFacts, ideaFor, ideaCopyFor, intakeSources, intakeExcerpts, pointsFor, templateById, TemplateIdSchema,  type Draft } from '@agentkit/domain';
import { badRequest } from '../errors';
import { configurationTask, rankingTask, summaryTask, withCore, type Task } from '../ai/tasks';
import { ideaTask, understandingTask } from '../ai/landing';
import type { Ai, AiContext, AiResult } from '../ai/service';

/**
 * AI on the onboarding draft (D32, `AI_MODE=full`): the opportunity order and suggested capabilities, before there is a
 * project. Used by `/api/onboarding/ai/:feature` (anonymous or signed in) and `/api/clients/intake/ai/:feature`. Inputs
 * come from the stored draft, never from the browser (only the template id is chosen there). Gating, caps (anonymous ones
 * included) and the rule checks are the AI service's. Nothing is saved: ordering is display-only and capabilities are
 * suggestions the agency accepts one at a time.
 */
export const DRAFT_AI_FEATURES = ['summary', 'ranking', 'configuration', 'understanding', 'idea'] as const;
const ConfigurationBody = z.object({ templateId: TemplateIdSchema });

export async function draftAi(ai: Ai | undefined, draft: Draft, feature: string, body: unknown, ctx: AiContext) {
  if (!(DRAFT_AI_FEATURES as readonly string[]).includes(feature)) throw badRequest('Unknown AI feature.');
  const client = draft.client;
  if (!client.website && !client.sample) throw badRequest('Add the client’s website first.');
  const facts = clientFacts(client);
  const run = async <I, O>(task: Task<I, O>, input: I): Promise<AiResult<O>> =>
    ai ? ai.run(task, input, ctx) : { output: task.fallback(input), source: 'fallback', reason: 'no-model' };
  if (feature === 'summary') {
    const sources = intakeSources(client);
    if (!sources.length) return { feature, source: 'fallback', findings: [] };
    const r = await run(summaryTask, { name: client.name, existing: client.findings ?? findingsFor(facts), sources });
    return { feature, source: r.source, reason: r.reason, findings: r.output.length ? r.output : intakeExcerpts(client) };
  }
  // What we understand and the idea page are written from the website's findings only; the agency's words stay as written.
  if (feature === 'understanding') {
    const web = websiteFacts(client);
    const { key } = pointsFor(client);
    const r = await run(understandingTask, { name: client.name, findings: web.slice(0, 20) });
    return { feature, source: r.source, reason: r.reason, key, points: r.output };
  }
  if (feature === 'idea') {
    const { templateId } = ConfigurationBody.parse(body ?? {});
    const t = templateById(templateId)!;
    const shown = pointsFor(client, draft.contextFindings);
    const publicPoints = shown.items.filter(p => p.by === 'ai' || p.by === 'rules');
    const points = publicPoints.map(({ headline, subtext }) => ({ headline, subtext }));
    const { key } = ideaFor(t, client);
    const base = ideaCopyFor(t, client.name, publicPoints);
    if (!points.length) return { feature, source: 'fallback', key, templateId: t.id, copy: base };
    const r = await run(ideaTask, { name: client.name, solution: t.name, base, points });
    const finding = (r.output.problem as { finding?: number }).finding;
    const evidence = finding === undefined ? base.evidence : publicPoints[finding]?.evidence;
    return { feature, source: r.source, reason: r.reason, key, templateId: t.id, copy: { ...r.output, evidence } };
  }
  if (feature === 'ranking') {
    const r = await run(rankingTask, { facts });
    return { feature, source: r.source, reason: r.reason, order: r.output };
  }
  const { templateId } = ConfigurationBody.parse(body ?? {});
  const t = templateById(templateId)!;
  const r = await run(configurationTask, { t, facts, kindCaps: capabilitiesFor(t, client) });
  return { feature, source: r.source, reason: r.reason, templateId: t.id, capabilities: withCore(t, r.output) };
}
