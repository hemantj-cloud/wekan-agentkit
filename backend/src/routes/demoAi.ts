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
});

export async function demoAi(ai: Ai | undefined, feature: string, body: unknown, ctx: AiContext) {
  if (feature === 'chat') {
    const { templateId, message } = ChatBody.parse(body);
    const r = await ai?.run(chatIntentTask, { message, actions: typedActions(templateId) }, ctx);
    return { source: r?.source ?? 'fallback', reason: r?.reason, action: r?.output ?? '' };
  }
  if (feature === 'ask') {
    const { templateId, caps, question } = AskBody.parse(body);
    const t = templateById(templateId)!;
    // Only server-authored statements can become an answer. Browser text is never evidence.
    const included = enabledCapabilities(t, caps);
    const statements = [
      framingFor(t, caps).outcome,
      'The intended users are ' + t.users + '.',
      ...included.map(c => c.name + '. ' + c.detail),
      ...t.capabilities.filter(c => !included.includes(c)).map(c => c.name + ' is outside the proposed scope.'),
      ...requiredIntegrations(t, caps).map(i => 'The client would need to provide access to ' + i.name + '.'),
      ...t.limitations,
      'The estimated build effort is ' + buildHours(t, caps) + ' hours.',
    ];
    const r = await ai?.run(adviceTask, { question, statements }, ctx);
    return { source: r?.source ?? 'fallback', reason: r?.reason, answer: r?.output ?? '' };
  }
  throw badRequest('Unknown AI feature.');
}
