import { templateById } from './catalogue';
import { kindOf, rank, textEvidence, type ClientFacts, type Evidence, type Kind, type Match } from './discovery';

/**
 * Contextual intake: one to three questions, one at a time. Each question exists because its answer
 * changes which opportunity is recommended or whether a prerequisite is met.
 */
export type Option = { id: string; label: string; hint?: string; boost?: Record<string, number>; unsure?: boolean; value?: { template: string; key: string; value: number } };
export type Question = { id: string; prompt: string; lead: string; options: Option[]; custom: boolean };
export type Answers = Record<string, string>;

const unsure: Option = { id: 'unsure', label: 'Not sure', hint: 'We’ll keep options open', unsure: true };

const effortOptions: (Option & { kinds?: Kind[] })[] = [
  { id: 'lookup', label: 'Looking up product, stock and order details', boost: { knowledge: 5 }, kinds: ['supplier', 'organization', 'retail'] },
  { id: 'quotes', label: 'Building quotes from price lists', boost: { requests: 5 }, kinds: ['supplier', 'professional', 'organization', 'home'] },
  { id: 'enquiries', label: 'Answering enquiries and booking appointments', boost: { leads: 5 } },
  { id: 'followup', label: 'Following up with past customers', boost: { reactivation: 5 } },
  { id: 'shoppers', label: 'Helping shoppers pick the right product', boost: { shopify: 3 }, kinds: ['retail'] },
  { id: 'onboarding', label: 'Onboarding people and chasing documents', boost: { onboarding: 5 } },
  { id: 'searching', label: 'Answering the same internal questions', boost: { knowledge: 5 } },
  { id: 'reporting', label: 'Pulling reports together', boost: { briefing: 5 } },
  { id: 'approvals', label: 'Chasing requests and approvals', boost: { requests: 5 } },
];

const priors: Record<Kind, string[]> = {
  supplier: ['lookup', 'quotes', 'approvals', 'reporting'],
  beauty: ['enquiries', 'followup', 'onboarding', 'reporting'],
  health: ['enquiries', 'onboarding', 'followup', 'reporting'],
  home: ['enquiries', 'followup', 'reporting', 'approvals'],
  retail: ['shoppers', 'followup', 'enquiries', 'reporting'],
  organization: ['approvals', 'searching', 'onboarding', 'reporting'],
  professional: ['enquiries', 'onboarding', 'followup', 'reporting'],
  general: ['enquiries', 'followup', 'reporting', 'approvals'],
};

const confirmations: Record<string, (name: string, kind?: Kind) => Omit<Question, 'id' | 'lead'>> = {
  leads: name => ({ prompt: `When an enquiry reaches ${name} after hours or while the team is busy, what usually happens?`, custom: true, options: [
    { id: 'waits', label: 'It waits until someone is free', boost: { leads: 4 } },
    { id: 'voicemail', label: 'It goes to voicemail or an inbox', boost: { leads: 4 } },
    { id: 'covered', label: 'Someone always answers quickly', boost: { leads: -4 } }, unsure] }),
  shopify: name => ({ prompt: `Does ${name} sell through a Shopify store?`, custom: false, options: [
    { id: 'yes', label: 'Yes, on Shopify', boost: { shopify: 6 } },
    { id: 'other', label: 'Another platform', boost: { shopify: -10 } },
    { id: 'none', label: 'They don’t sell online', boost: { shopify: -10 } }, unsure] }),
  knowledge: (name, kind) => kind === 'supplier' ? { prompt: `Where do ${name}’s teams find product, stock and pricing answers today?`, custom: true, options: [
    { id: 'systems', label: 'Across several systems and spreadsheets', boost: { knowledge: 4 } },
    { id: 'colleagues', label: 'They ask colleagues or the supply team', boost: { knowledge: 4 } },
    { id: 'single', label: 'One system answers it quickly', boost: { knowledge: -4 } }, unsure] }
  : ({ prompt: `Roughly how many people work at ${name}?`, custom: false, options: [
    { id: 'small', label: 'Under 50', boost: { knowledge: -4 }, value: { template: 'knowledge', key: 'people', value: 30 } },
    { id: 'mid', label: '50 to 200', boost: { knowledge: 2 }, value: { template: 'knowledge', key: 'people', value: 120 } },
    { id: 'large', label: '200 or more', boost: { knowledge: 4 }, value: { template: 'knowledge', key: 'people', value: 250 } }, unsure] }),
  reactivation: name => ({ prompt: `Does ${name} keep a list of past customers who agreed to hear from them?`, custom: true, options: [
    { id: 'yes', label: 'Yes, with consent recorded', boost: { reactivation: 4 } },
    { id: 'partly', label: 'A list, but consent isn’t tracked', hint: 'Consent comes first in the build', boost: { reactivation: 1 } },
    { id: 'no', label: 'No customer list', boost: { reactivation: -5 } }, unsure] }),
  onboarding: name => ({ prompt: `Who does ${name} onboard most often?`, custom: true, options: [
    { id: 'customers', label: 'New customers or patients', boost: { onboarding: 3 } },
    { id: 'staff', label: 'New staff or contractors', boost: { onboarding: 3 } },
    { id: 'vendors', label: 'Suppliers or vendors', boost: { onboarding: 3 } },
    { id: 'rarely', label: 'Hardly anyone each month', boost: { onboarding: -5 } }, unsure] }),
  briefing: name => ({ prompt: `How do ${name}’s leaders see how the business did each week?`, custom: true, options: [
    { id: 'manual', label: 'Someone builds a report by hand', boost: { briefing: 4 } },
    { id: 'none', label: 'Mostly, they don’t', boost: { briefing: 2 } },
    { id: 'dashboard', label: 'A live dashboard already covers it', boost: { briefing: -3 } }, unsure] }),
  requests: (name, kind) => kind === 'supplier' ? { prompt: `How does ${name}’s sales team put quotes together today?`, custom: true, options: [
    { id: 'email', label: 'By hand from price lists, approved over email', boost: { requests: 4 } },
    { id: 'system', label: 'In a quoting tool that’s slow to use', boost: { requests: 2 } },
    { id: 'rare', label: 'Quotes are rare', boost: { requests: -4 } }, unsure] }
  : ({ prompt: `How do requests like purchases or system access get approved at ${name}?`, custom: true, options: [
    { id: 'email', label: 'By email or chat, then someone chases', boost: { requests: 4 } },
    { id: 'system', label: 'A ticketing tool, but requests arrive incomplete', boost: { requests: 2 } },
    { id: 'rare', label: 'There aren’t many requests', boost: { requests: -4 } }, unsure] }),
};

const audience: Omit<Question, 'id' | 'lead'> = { prompt: '', custom: false, options: [
  { id: 'customers', label: 'Their customers', hint: 'Enquiries, bookings, shopping', boost: { leads: 2, shopify: 1, onboarding: 1 } },
  { id: 'team', label: 'Their team', hint: 'Questions, requests, approvals', boost: { knowledge: 2, requests: 2 } },
  { id: 'leaders', label: 'The owner or managers', hint: 'How the business is doing', boost: { briefing: 4 } },
  unsure] };

export const answerLabel = (q: Question, value: string) => value.startsWith('custom:') ? value.slice(7) : q.options.find(o => o.id === value)?.label ?? value;

function build(id: string, facts: ClientFacts, prior: Answers): Question | undefined {
  const name = facts.name || 'your client';
  const ranked = rank({ ...facts, extra: answerEvidence(facts, prior) });
  if (id === 'effort') {
    const kind = kindOf(facts);
    const score = (o: Option) => Object.keys(o.boost ?? {}).reduce((s, t) => s + (ranked.find(m => m.template.id === t)?.score ?? 0), 0);
    const options = effortOptions
      .filter(o => !o.kinds || o.kinds.includes(kind) || ranked.find(m => m.template.id === 'shopify')!.score >= 4)
      .sort((a, b) => score(b) - score(a) || (priors[kind].indexOf(a.id) + 1 || 9) - (priors[kind].indexOf(b.id) + 1 || 9))
      .slice(0, 5);
    const lead = facts.site?.status === 'read' ? `We’ve got a good understanding of ${name}. A few quick answers will help us find the right opportunities.` : `We couldn’t read ${name}’s website, so a few quick answers will help us find the right opportunities.`;
    return { id, lead, prompt: `Where do you think ${name}’s team spends the most unnecessary manual effort?`, options: [...options, unsure], custom: true };
  }
  if (id === 'audience') return { id, ...audience, lead: 'No problem. This narrows it down just as well.', prompt: `Who would use an AI assistant at ${name} day to day?` };
  const template = id.startsWith('confirm-') ? id.slice(8) : '';
  const make = confirmations[template];
  if (!make) return undefined;
  const why = ranked.find(m => m.template.id === template)?.reasons.find(r => r.source === 'site');
  const lead = why ? `We noticed ${name} ${why.label.charAt(0).toLowerCase() + why.label.slice(1)}. One quick check.` : `One quick check before we show you what fits ${name}.`;
  return { id, lead, ...make(name, kindOf(facts)) };
}

/** Evidence from intake answers. Custom answers are read for the same signals as notes. */
export function answerEvidence(facts: Pick<ClientFacts, 'name'> & Partial<ClientFacts>, answers: Answers = {}): Evidence[] {
  const out: Evidence[] = [];
  const kind = kindOf({ website: '', told: [], note: '', ...facts });
  for (const [id, value] of Object.entries(answers)) {
    if (value.startsWith('custom:')) { out.push(...textEvidence(value.slice(7), 'answer')); continue; }
    const options = id === 'effort' ? effortOptions : id === 'audience' ? audience.options : confirmations[id.slice(8)]?.(facts.name, kind).options;
    const option = options?.find(o => o.id === value);
    for (const [templateId, weight] of Object.entries(option?.boost ?? {})) {
      out.push({ templateId, label: option!.label, quote: 'You answered', source: 'answer', weight });
    }
  }
  return out;
}

/** Value assumptions implied by answers, for example staff count. */
export function valueOverrides(answers: Answers = {}, templateId: string) {
  const out: Record<string, number> = {};
  for (const [id, value] of Object.entries(answers)) {
    const option = confirmations[id.slice(8)]?.('').options.find(o => o.id === value);
    if (option?.value && option.value.template === templateId) out[option.value.key] = option.value.value;
  }
  return out;
}

const confirmed = (answers: Answers, templateId: string) => 'confirm-' + templateId in answers;

/** The next question to ask, or undefined when the context is sufficient. Always at least one, never more than three. */
export function nextQuestion(facts: ClientFacts, answers: Answers = {}): Question | undefined {
  const asked = Object.keys(answers);
  if (asked.length >= 3) return undefined;
  const ranked = rank({ ...facts, extra: answerEvidence(facts, answers) });
  const [top, second] = ranked as [Match, Match];
  const gap = top.score - second.score;
  const ask = (id: string) => asked.includes(id) ? undefined : build(id, facts, answers);
  if (!asked.length) return top.score >= 5 && gap >= 3 && confirmations[top.template.id] ? ask('confirm-' + top.template.id) : ask('effort');
  const sufficient = top.score >= 3 && confirmed(answers, top.template.id) && (gap >= 3 || top.score >= 9);
  if (sufficient) return undefined;
  if (!asked.includes('effort') && (top.score < 5 || gap < 3)) return ask('effort');
  if (answers.effort === 'unsure' && !asked.includes('audience')) return ask('audience');
  if (top.score >= 2 && !confirmed(answers, top.template.id)) return ask('confirm-' + top.template.id);
  if (second.score >= 2 && !confirmed(answers, second.template.id)) return ask('confirm-' + second.template.id);
  return undefined;
}

/** The question shown at a position in the sequence, rebuilt from the answers given before it. */
export function questionAt(facts: ClientFacts, answers: Answers, step: number): Question | undefined {
  const ids = Object.keys(answers);
  const prior = Object.fromEntries(ids.slice(0, step).map(id => [id, answers[id]]));
  if (step < ids.length) return build(ids[step], facts, prior);
  return nextQuestion(facts, answers);
}

/** Changing an earlier answer drops the answers that depended on it. */
export function answerAt(answers: Answers, step: number, id: string, value: string): Answers {
  const ids = Object.keys(answers);
  const kept = Object.fromEntries(ids.slice(0, step).map(k => [k, answers[k]]));
  if (ids[step] === id && answers[id] === value) return answers;
  return { ...kept, [id]: value };
}

/** Short, honest feedback after an answer: what it changed. */
export function feedback(facts: ClientFacts, before: Answers, after: Answers) {
  const was = rank({ ...facts, extra: answerEvidence(facts, before) })[0];
  const now = rank({ ...facts, extra: answerEvidence(facts, after) });
  const lead = now[0];
  if (lead.score < 3) return 'Noted. We’ll keep looking.';
  const dropped = was.score >= 3 && now.find(m => m.template.id === was.template.id)!.score < 3;
  if (dropped) return `Good to know. That rules out the ${was.template.name}.`;
  if (lead.template.id !== was.template.id || was.score < 3) return `That points to the ${lead.template.name}.`;
  return `That strengthens the ${lead.template.name}.`;
}

export const templateLabel = (id: string) => templateById(id)?.name ?? id;
