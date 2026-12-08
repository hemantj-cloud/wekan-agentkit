import { knownSystems, requiredIntegrations, templateById } from './catalogue';
import { kindOf, rank, textEvidence, type ClientFacts, type Evidence, type Kind } from './discovery';

/**
 * Onboarding asks exactly one question, with several answers allowed. Its options come from the kind of business
 * and what the website showed. The per-template confirmations are asked later, in a project's Discover phase.
 */
export type Option = { id: string; label: string; hint?: string; boost?: Record<string, number>; unsure?: boolean; value?: { template: string; key: string; value: number } };
export type Question = { id: string; prompt: string; lead: string; options: Option[]; custom: boolean; em?: string; multi?: boolean };
export type Answers = Record<string, string>;

/** Several answers to one question are stored together, one per line. */
export const splitAnswer = (value = '') => value.split('\n').map(x => x.trim()).filter(Boolean);
export const joinAnswer = (values: string[]) => [...new Set(values)].join('\n');

export const notSure: Option = { id: 'unsure', label: 'Not sure yet', unsure: true };
export const possibilities: Option = { id: 'unsure', label: 'I’m not sure — show me the possibilities', unsure: true };

/** The onboarding options; also used by the v18 adaptive intake in `v18.ts`. */
export const effortOptions: (Option & { kinds?: Kind[] })[] = [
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

export const priors: Record<Kind, string[]> = {
  insurance: ['enquiries', 'searching', 'onboarding', 'followup'],
  supplier: ['lookup', 'quotes', 'approvals', 'reporting'],
  furnishing: ['quotes', 'lookup', 'enquiries', 'reporting'],
  beauty: ['enquiries', 'followup', 'onboarding', 'reporting'],
  health: ['enquiries', 'onboarding', 'followup', 'reporting'],
  home: ['enquiries', 'followup', 'reporting', 'approvals'],
  retail: ['shoppers', 'followup', 'enquiries', 'reporting'],
  organization: ['approvals', 'searching', 'onboarding', 'reporting'],
  professional: ['enquiries', 'onboarding', 'followup', 'reporting'],
  general: ['enquiries', 'followup', 'reporting', 'approvals'],
};

export const confirmations: Record<string, (name: string, kind?: Kind) => Omit<Question, 'id' | 'lead'>> = {
  leads: name => ({ prompt: `When an enquiry reaches ${name} after hours or while the team is busy, what usually happens?`, em: 'after hours', custom: true, options: [
    { id: 'waits', label: 'It waits until someone is free', boost: { leads: 4 } },
    { id: 'voicemail', label: 'It goes to voicemail or an inbox', boost: { leads: 4 } },
    { id: 'covered', label: 'Someone always answers quickly', boost: { leads: -4 } }, notSure] }),
  shopify: name => ({ prompt: `Does ${name} sell through a Shopify store?`, em: 'Shopify store', custom: false, options: [
    { id: 'yes', label: 'Yes, on Shopify', boost: { shopify: 6 } },
    { id: 'other', label: 'Another platform', boost: { shopify: -10 } },
    { id: 'none', label: 'They don’t sell online', boost: { shopify: -10 } }, notSure] }),
  knowledge: (name, kind) => kind === 'supplier' ? { prompt: `Where do ${name}’s teams find product, stock and pricing answers today?`, em: 'product, stock and pricing answers', custom: true, options: [
    { id: 'systems', label: 'Across several systems and spreadsheets', boost: { knowledge: 4 } },
    { id: 'colleagues', label: 'They ask colleagues or the supply team', boost: { knowledge: 4 } },
    { id: 'single', label: 'One system answers it quickly', boost: { knowledge: -4 } }, notSure] }
  : ({ prompt: `Roughly how many people work at ${name}?`, em: 'how many people', custom: false, options: [
    { id: 'small', label: 'Under 50', boost: { knowledge: -4 }, value: { template: 'knowledge', key: 'people', value: 30 } },
    { id: 'mid', label: '50 to 200', boost: { knowledge: 2 }, value: { template: 'knowledge', key: 'people', value: 120 } },
    { id: 'large', label: '200 or more', boost: { knowledge: 4 }, value: { template: 'knowledge', key: 'people', value: 250 } }, notSure] }),
  reactivation: name => ({ prompt: `Does ${name} keep a list of past customers who agreed to hear from them?`, em: 'past customers', custom: true, options: [
    { id: 'yes', label: 'Yes, with consent recorded', boost: { reactivation: 4 } },
    { id: 'partly', label: 'A list, but consent isn’t tracked', hint: 'Consent comes first in the build', boost: { reactivation: 1 } },
    { id: 'no', label: 'No customer list', boost: { reactivation: -5 } }, notSure] }),
  onboarding: name => ({ prompt: `Who does ${name} onboard most often?`, em: 'onboard most often', custom: true, multi: true, options: [
    { id: 'customers', label: 'New customers or patients', boost: { onboarding: 3 } },
    { id: 'staff', label: 'New staff or contractors', boost: { onboarding: 3 } },
    { id: 'vendors', label: 'Suppliers or vendors', boost: { onboarding: 3 } },
    { id: 'rarely', label: 'Hardly anyone each month', boost: { onboarding: -5 } }, notSure] }),
  briefing: name => ({ prompt: `How do ${name}’s leaders see how the business did each week?`, em: 'how the business did', custom: true, options: [
    { id: 'manual', label: 'Someone builds a report by hand', boost: { briefing: 4 } },
    { id: 'none', label: 'Mostly, they don’t', boost: { briefing: 2 } },
    { id: 'dashboard', label: 'A live dashboard already covers it', boost: { briefing: -3 } }, notSure] }),
  requests: (name, kind) => kind === 'supplier' ? { prompt: `How does ${name}’s sales team put quotes together today?`, em: 'put quotes together', custom: true, options: [
    { id: 'email', label: 'By hand from price lists, approved over email', boost: { requests: 4 } },
    { id: 'system', label: 'In a quoting tool that’s slow to use', boost: { requests: 2 } },
    { id: 'rare', label: 'Quotes are rare', boost: { requests: -4 } }, notSure] }
  : ({ prompt: `How do requests like purchases or system access get approved at ${name}?`, em: 'get approved', custom: true, options: [
    { id: 'email', label: 'By email or chat, then someone chases', boost: { requests: 4 } },
    { id: 'system', label: 'A ticketing tool, but requests arrive incomplete', boost: { requests: 2 } },
    { id: 'rare', label: 'There aren’t many requests', boost: { requests: -4 } }, notSure] }),
};

/** The v18 onboarding's follow-up when the founder isn't sure (`v18.ts`). Stored v18 drafts may carry an `audience` answer, so it still counts as evidence. */
export const audience: Omit<Question, 'id' | 'lead'> = { prompt: '', custom: false, options: [
  { id: 'customers', label: 'Their customers', hint: 'Enquiries, bookings, shopping', boost: { leads: 2, shopify: 1, onboarding: 1 } },
  { id: 'team', label: 'Their team', hint: 'Questions, requests, approvals', boost: { knowledge: 2, requests: 2 } },
  { id: 'leaders', label: 'The owner or managers', hint: 'How the business is doing', boost: { briefing: 4 } },
  notSure] };

export const answerLabel = (q: Question, value: string) => splitAnswer(value).map(v => v.startsWith('custom:') ? v.slice(7) : q.options.find(o => o.id === v)?.label ?? v).join(', ');

/** The one onboarding question: where the client's team loses time, with options for this kind of business. */
export function effortQuestion(facts: ClientFacts): Question {
  const name = facts.name || 'your client';
  const ranked = rank({ ...facts, extra: [] });
  const kind = kindOf(facts);
  const score = (o: Option) => Object.keys(o.boost ?? {}).reduce((s, t) => s + (ranked.find(m => m.template.id === t)?.score ?? 0), 0);
  const options = effortOptions
    .filter(o => !o.kinds || o.kinds.includes(kind) || ranked.find(m => m.template.id === 'shopify')!.score >= 4)
    .sort((a, b) => score(b) - score(a) || (priors[kind].indexOf(a.id) + 1 || 9) - (priors[kind].indexOf(b.id) + 1 || 9))
    .slice(0, 5)
    .map(({ kinds: _k, ...o }) => o);
  return { id: 'effort', lead: '', prompt: `Where does ${name}’s team spend the most time on manual work?`, em: 'time on manual work', options: [...options, possibilities], custom: true, multi: true };
}

/** A follow-up question for one template in a project, asked in Discover. */
export function confirmation(templateId: string, facts: ClientFacts): Question | undefined {
  const make = confirmations[templateId];
  if (!make) return undefined;
  const name = facts.name || 'your client';
  const reasons = rank({ ...facts, extra: [] }).find(m => m.template.id === templateId)?.reasons ?? [];
  const told = reasons.find(r => r.source === 'note' || r.source === 'file');
  const why = reasons.find(r => r.source === 'site');
  const lower = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const lead = told ? `You mentioned ${name} ${lower(told.label)}.` : why ? `We noticed ${name} ${lower(why.label)}.` : '';
  return { id: 'confirm-' + templateId, lead, ...make(name, kindOf(facts)) };
}

/** Which system the client uses for each integration a template needs. Several can apply, and “none” is an answer. */
export function systemQuestions(templateId: string, caps: string[], name: string): Question[] {
  const t = templateById(templateId);
  if (!t) return [];
  return requiredIntegrations(t, caps).map(i => ({
    id: 'system-' + t.id + '-' + i.id, lead: '', em: i.name.toLowerCase(), custom: true, multi: true,
    prompt: `Which ${i.name.toLowerCase()} does ${name} use?`,
    options: [...knownSystems(i).slice(0, 5).map(s => ({ id: s, label: s })), { id: 'none', label: 'They don’t have one' }, notSure],
  }));
}

/** Evidence from answers. Custom answers are read for the same signals as notes. */
export function answerEvidence(facts: Pick<ClientFacts, 'name'> & Partial<ClientFacts>, answers: Answers = {}): Evidence[] {
  const out: Evidence[] = [];
  const kind = kindOf({ website: '', told: [], note: '', ...facts });
  for (const [id, raw] of Object.entries(answers)) {
    if (id.startsWith('system-')) continue;
    const options = id === 'effort' ? effortOptions : id === 'audience' ? audience.options : confirmations[id.slice(8)]?.(facts.name, kind).options;
    for (const value of splitAnswer(raw)) {
      if (value.startsWith('custom:')) { out.push(...textEvidence(value.slice(7), 'answer')); continue; }
      const option = options?.find(o => o.id === value);
      for (const [templateId, weight] of Object.entries(option?.boost ?? {})) out.push({ templateId, label: option!.label, quote: 'You answered', source: 'answer', weight });
    }
  }
  return out;
}

/** Value assumptions implied by answers, for example staff count. */
export function valueOverrides(answers: Answers = {}, templateId: string) {
  const out: Record<string, number> = {};
  for (const [id, raw] of Object.entries(answers)) {
    for (const value of splitAnswer(raw)) {
      const option = confirmations[id.slice(8)]?.('').options.find(o => o.id === value);
      if (option?.value && option.value.template === templateId) out[option.value.key] = option.value.value;
    }
  }
  return out;
}

/** The person said they weren't sure and wants to see more than the strongest match. */
export const wantsPossibilities = (answers: Answers = {}) => splitAnswer(answers.effort).includes('unsure');

export const templateLabel = (id: string) => templateById(id)?.name ?? id;

/* ---------- Discover: conditional follow-up questions ---------- */

export type QComponent = { templateId: string; caps: string[]; systems?: Record<string, string> };
/** A question worth asking, why its answer matters, and what it is about. */
export type Asked = { q: Question; why: string; templateId?: string; integration?: string };

const recommendedOf = (facts: ClientFacts, answers: Answers) =>
  rank({ ...facts, extra: [...(facts.extra ?? []), ...answerEvidence(facts, answers)] }).filter(m => m.score >= 3 || (m.score >= 2 && m.reasons.length > 0));

/**
 * Every question whose answer would change the recommendation, the scope or the economics, given what is already known.
 * The list is generated, not fixed, and stops when there is nothing left that an answer would change:
 * - which work matters most, only while no solution is chosen and the ranking is unclear (nothing recommended, no strong match, or a near tie);
 * - a confirmation per candidate solution, only while its evidence is weaker than a strong match;
 * - which system the client uses, per integration a chosen solution needs, only while that system is unknown.
 * Answered questions stay in the list so going back shows them; `openQuestions` filters them.
 */
export function discoveryQuestions(facts: ClientFacts, answers: Answers, comps: QComponent[]): Asked[] {
  const out: Asked[] = [];
  const name = facts.name || 'your client';
  const recommended = recommendedOf(facts, answers);
  const unclear = !recommended.length || recommended[0].score < 5 || (recommended[1] && recommended[0].score - recommended[1].score <= 1);
  if (!comps.length && (answers.effort || unclear)) out.push({ q: { ...effortQuestion(facts), lead: '' }, why: 'Decides which solution we recommend' });
  const candidates = comps.length ? comps.map(c => c.templateId) : recommended.slice(0, 2).map(m => m.template.id);
  const scored = rank({ ...facts, extra: [] });
  for (const id of candidates) {
    const q = confirmation(id, facts);
    if (!q) continue;
    const m = scored.find(x => x.template.id === id);
    if (answers[q.id] || !m || m.score < 5) out.push({ q, templateId: id, why: 'Confirms the need before you scope it' });
  }
  for (const c of comps) {
    for (const q of systemQuestions(c.templateId, c.caps, name)) {
      const integration = q.id.slice(('system-' + c.templateId + '-').length);
      if (answers[q.id] || !c.systems?.[integration]) out.push({ q, templateId: c.templateId, integration, why: 'Decides feasibility, and whether a custom connector is needed' });
    }
  }
  return out;
}

/** The questions still worth asking: not answered, not skipped, and not already known from the scope. */
export function openQuestions(facts: ClientFacts, answers: Answers = {}, comps: QComponent[], skipped: string[] = []) {
  return discoveryQuestions(facts, answers, comps).filter(x => !answers[x.q.id] && !skipped.includes(x.q.id) && !(x.integration && comps.find(c => c.templateId === x.templateId)?.systems?.[x.integration]));
}
