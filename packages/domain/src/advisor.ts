import { buildHours, enabledCapabilities, framingFor, requiredIntegrations, type Template } from './catalogue';
import type { Match } from './discovery';

/**
 * A scripted helper for the opportunity page. It answers only from the template specification and
 * what was found about the client; it is not a language model and says so when it can't help.
 */
export type AdvisorReply = { text: string; points?: string[]; actions?: { label: string; capability: string; on: boolean }[];
  /** A change the person asked for; it is proposed with its consequences and applied only when they confirm. */
  apply?: { capability: string; on: boolean }; link?: 'economics' | 'alternative'; alternative?: string };
export type AdvisorContext = { t: Template; caps: string[]; clientName: string; alternatives: Match[]; value: string };

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const filler = new Set(['with', 'from', 'into', 'their', 'each', 'information', 'answers', 'answer']);
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3 && !filler.has(w)).map(w => w.replace(/s$/, ''));

/** The capability a request names, by its name or tool, e.g. “remove the request form” → Structured requests. */
export function namedCapability(t: Template, q: string) {
  const said = new Set(words(q));
  const scored = t.capabilities.map(c => ({ c, n: [...new Set([...words(c.name), ...words(c.tool.replace(/_/g, ' '))])].filter(w => said.has(w)).length }));
  const best = scored.sort((a, b) => b.n - a.n)[0];
  return best && best.n > 0 ? best.c : undefined;
}

export function advise(ctx: AdvisorContext, question: string): AdvisorReply {
  const { t, caps, clientName } = ctx;
  const q = question.toLowerCase();
  const enabled = enabledCapabilities(t, caps);
  const optional = t.capabilities.filter(c => !c.core);
  const mentioned = t.integrations.find(i => [i.name, ...i.examples.split(/,\s*/)].some(n => q.includes(n.toLowerCase().split(' ')[0])) || q.includes(i.id));

  const remove = /\b(remove|drop|turn off|switch off|disable|take out|get rid of|don.?t need|no longer need)\b/.test(q);
  const add = !remove && /\b(add|include|turn on|switch on|enable|bring back)\b/.test(q);
  const named = (remove || add) ? namedCapability(t, q) : undefined;
  if (named) {
    const on = enabled.some(c => c.id === named.id);
    if (named.core) return { text: `${named.name} is the core of the ${framingFor(t, caps).noun}, so it can’t be removed. Without it there’s nothing for the rest to work on.`, points: optional.length ? ['You can switch these off instead: ' + optional.map(c => lower(c.name)).join(', ') + '.'] : undefined };
    if (remove && !on) return { text: `${named.name} is already off in this configuration.` };
    if (add && on) return { text: `${named.name} is already part of this configuration.` };
    const next = add ? [...caps, named.id] : caps.filter(c => c !== named.id);
    const hours = buildHours(t, next) - buildHours(t, caps);
    const system = named.needs ? t.integrations.find(i => i.id === named.needs) : undefined;
    const stillNeeded = system && requiredIntegrations(t, next).some(i => i.id === system.id);
    return {
      text: `I can ${remove ? 'remove' : 'add'} ${lower(named.name)}. Nothing changes until you apply it.`,
      points: [
        `${hours > 0 ? 'Adds' : 'Saves'} about ${Math.abs(hours)} build hours.`,
        ...(system ? [add ? `Needs a connection to ${lower(system.name)} (${system.examples}).` : stillNeeded ? `${system.name} is still needed by other parts.` : `${system.name} is no longer needed.`] : []),
        ...(named.consequential ? [add ? 'It takes actions, so a person confirms each one.' : 'One fewer action that needs confirmation.'] : []),
        'The preview, architecture, tests and economics update when you apply.',
      ],
      apply: { capability: named.id, on: add },
    };
  }
  if (/(don.?t|doesn.?t|do not|without|no) (use|have)|what if they (don|do not)/.test(q) || (mentioned && /without|no |don/.test(q))) {
    const integration = mentioned ?? requiredIntegrations(t, caps)[0];
    if (!integration) return { text: `This configuration doesn’t depend on any outside system, so ${clientName} doesn’t need one.` };
    const dependent = enabled.filter(c => c.needs === integration.id);
    return {
      text: `Without a ${lower(integration.name)}, ${dependent.length ? dependent.map(c => '“' + c.name + '”').join(' and ') + ' won’t work' : 'nothing in this configuration is affected'}.` + (dependent.some(c => c.core) ? ' That part is essential, so this solution would need one of: ' + integration.examples + '.' : ' The rest still works, and the assistant hands those requests to a person instead.'),
      actions: dependent.filter(c => !c.core).map(c => ({ label: 'Remove ' + lower(c.name), capability: c.id, on: false })),
    };
  }
  if (/alternativ|instead|other option|something else|what else|other solution/.test(q)) {
    if (!ctx.alternatives.length) return { text: `Nothing else fits ${clientName} as clearly from what we found. You can still browse all seven templates.`, link: 'alternative' };
    return { text: `Other options that fit ${clientName}:`, points: ctx.alternatives.slice(0, 3).map(m => `${m.template.name} — ${m.reasons[0]?.label ?? m.template.tagline}`), link: 'alternative', alternative: ctx.alternatives[0].template.id };
  }
  if (/how long|time|hours|effort|difficult|hard|complex|build it|who builds/.test(q)) {
    const hours = buildHours(t, caps);
    return { text: `About ${hours} hours of build effort for this configuration (${enabled.length} capabilities, ${requiredIntegrations(t, caps).length} connections).`, points: [...t.build, 'No developers? Implementation Assistance can build most of it; Developer Consultation guides your own team.'] };
  }
  if (/discount|rep.?s? limit|above.*limit/.test(q) && enabled.some(c => c.id === 'quote')) {
    return { text: 'Discounts within a rep’s limit apply straight away. Anything above it is routed to the sales manager, and the quote stays a draft until it’s approved.', points: ['The limits and approvers come from the client’s pricing rules and are set during the build.', 'Nothing is sent to the customer; the rep reviews every draft.'] };
  }
  if (/who can see|contract pric|restricted|confidential/.test(q) && enabled.some(c => c.id === 'data')) {
    return { text: 'Each person only sees data their role allows. Contract pricing, for example, can be limited to account managers, and is left out of answers for everyone else.', points: ['Access is read-only and limited to approved tables and views.', 'Every answer shows the source table and when the data was read.'] };
  }
  if (/wrong|risk|fail|limit|can.?t|cannot|downside|concern|problem/.test(q)) {
    return { text: 'What to be upfront about:', points: [...t.limitations, 'Every capability has a test that must pass before deployment, and failures go to a named person.'] };
  }
  if (/mcp|protocol|tool call|how does it work|architecture|technical/.test(q)) {
    return { text: 'The assistant never touches systems directly. An MCP server lists the exact tools it may call, each with its own inputs and permissions.', points: [t.howItRuns, 'The same tools can serve several surfaces, for example a website chat and ChatGPT.'] };
  }
  if (/data|privacy|secure|security|gdpr|permission|access/.test(q)) {
    const needed = requiredIntegrations(t, caps);
    return { text: needed.length ? `${clientName} approves exactly this access before anything is connected:` : 'This configuration doesn’t connect to client systems.', points: [...needed.map(i => `${i.name}: ${lower(i.scope)}`), ...(enabled.some(c => c.consequential) ? ['Consequential actions wait for a person to confirm.'] : [])] };
  }
  if (/custom|change|add|remove|brand|tone|tailor|modify|adapt|configur/.test(q)) {
    return { text: 'You can switch these parts on or off. The demo, tests and estimate update with them:', actions: optional.map(c => ({ label: (enabled.some(e => e.id === c.id) ? 'Remove ' : 'Add ') + lower(c.name), capability: c.id, on: !enabled.some(e => e.id === c.id) })), points: ['The assistant’s name, tone and approved answers are set during the build.'] };
  }
  if (/price|cost|charge|earn|margin|profit|fee|budget/.test(q)) {
    return { text: 'The economics step works this out from usage, hosting, AI consumption and your time, and everything there is editable.', link: 'economics' };
  }
  if (/worth|value|roi|why would|convince|benefit|pay for/.test(q)) {
    return { text: ctx.value ? `${framingFor(t, caps).outcome} On the starting assumptions that’s ${ctx.value}. Confirm those numbers with ${clientName}; they’re estimates, not promises.` : `${framingFor(t, caps).outcome} What that is worth depends on ${clientName}’s own volumes, so it’s worked out with them after you sign in, not assumed here.` };
  }
  if (/chatgpt|openai/.test(q)) {
    const note = t.limitations.find(l => /chatgpt/i.test(l));
    return { text: note ?? 'This template runs on the client’s own surface. The same MCP tools could later be offered as a ChatGPT app, subject to review.' };
  }
  if (/who|use it|users|customers|staff/.test(q)) return { text: `${t.users} use it through the ${lower(t.surfaceLabel)}. ${t.buyer} usually buy it.` };
  return { text: `I can only answer from this template’s specification and what we found about ${clientName}. Try asking about alternatives, build effort, risks, data access or what you can change.` };
}

/** Questions a founder commonly asks the advisor. Each one is answered from the template specification only. */
const commonQuestions = ['What if they don’t use a calendar?', 'What are the alternatives?', 'How long would it take to build?', 'What could go wrong?'];
const extensionQuestions: Record<string, string[]> = {
  data: ['What if they don’t share inventory data?', 'Who can see contract pricing?', 'What could go wrong?', 'How long would it take to build?'],
  quote: ['What if they don’t have a price book?', 'What happens above a rep’s discount limit?', 'What could go wrong?', 'How long would it take to build?'],
};
export const suggestedQuestionsFor = (caps: string[]) => extensionQuestions[caps.find(c => extensionQuestions[c]) ?? ''] ?? commonQuestions;
