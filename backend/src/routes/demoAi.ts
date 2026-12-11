import { z } from 'zod';
import { buildHours, enabledCapabilities, framingFor, requiredIntegrations, templateById, TemplateIdSchema, typedActions } from '@agentkit/domain';
import { badRequest } from '../errors';
import { adviceTask, chatIntentTask } from '../ai/tasks';
import type { Ai, AiContext } from '../ai/service';

/**
 * AI inside the product experience (`AI_MODE=full`): reading a typed demo message, and answering a question about a
 * solution. The actions and the specification come from the catalogue on the server. Nothing is saved.
 */
const ChatBody = z.object({ templateId: TemplateIdSchema, message: z.string().trim().min(1).max(300) });
const AskBody = z.object({
  templateId: TemplateIdSchema, caps: z.array(z.string().max(60)).max(40), question: z.string().trim().min(1).max(300),
  answer: z.string().max(1000), points: z.array(z.string().max(300)).max(12).default([]),
});

export async function demoAi(ai: Ai | undefined, feature: string, body: unknown, ctx: AiContext) {
  if (feature === 'chat') {
    const { templateId, message } = ChatBody.parse(body);
    const r = await ai?.run(chatIntentTask, { message, actions: typedActions(templateId) }, ctx);
    return { source: r?.source ?? 'fallback', reason: r?.reason, action: r?.output ?? '' };
  }
  if (feature === 'ask') {
    const { templateId, caps, question, answer, points } = AskBody.parse(body);
    const t = templateById(templateId)!;
    const on = enabledCapabilities(t, caps).map(c => c.id);
    const facts = {
      solution: framingFor(t, caps).name, does: framingFor(t, caps).outcome, usedBy: t.users,
      capabilities: t.capabilities.map(c => ({ name: c.name, included: on.includes(c.id) })),
      clientProvides: requiredIntegrations(t, caps).map(i => i.name + ' (' + i.examples + ')'),
      limitations: t.limitations, buildHoursEstimate: buildHours(t, caps),
    };
    const r = await ai?.run(adviceTask, { question, facts, appAnswer: [answer, ...points].join(' ') }, ctx);
    return { source: r?.source ?? 'fallback', reason: r?.reason, answer: r?.output ?? '' };
  }
  throw badRequest('Unknown AI feature.');
}
