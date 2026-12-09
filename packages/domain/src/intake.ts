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

/** The onboarding options, each pointing at the kit templates it is evidence for. */
export const effortOptions: (Option & { kinds?: Kind[] })[] = [
  { id: 'lookups', label: 'Looking up records in our own systems', boost: { 'database-connector': 5, 'api-connector': 2 } },
  { id: 'reports', label: 'Pulling reports and totals together', boost: { 'database-connector': 4 } },
  { id: 'rekeying', label: 'Copying details between systems', boost: { 'api-connector': 4, 'operations-desk': 2 } },
  { id: 'changes', label: 'Making changes that need someone’s sign-off', boost: { 'approved-actions': 5 } },
  { id: 'customers', label: 'Answering customer, order and stock questions', boost: { 'operations-desk': 5 }, kinds: ['supplier', 'organization', 'general', 'professional'] },
  { id: 'quotes', label: 'Building quotes and getting discounts approved', boost: { 'quote-desk': 5 }, kinds: ['supplier', 'professional', 'organization', 'general', 'saas'] },
  { id: 'servicing', label: 'Policy changes, certificates and renewals', boost: { 'servicing-desk': 5, 'carrier-pack': 2 }, kinds: ['insurance'] },
  { id: 'carriers', label: 'Logging into carrier portals', boost: { 'carrier-pack': 5, 'servicing-desk': 1 }, kinds: ['insurance'] },
  { id: 'intake', label: 'Turning new enquiries into matters and fee proposals', boost: { 'legal-intake': 5 }, kinds: ['legal'] },
  { id: 'assistant', label: 'Getting our product into ChatGPT and Claude', boost: { 'saas-app': 5, 'saas-readonly': 3 }, kinds: ['saas'] },
];

export const priors: Record<Kind, string[]> = {
  insurance: ['servicing', 'carriers', 'lookups', 'changes'],
  legal: ['intake', 'lookups', 'reports', 'rekeying'],
  saas: ['assistant', 'lookups', 'quotes', 'reports'],
  supplier: ['customers', 'quotes', 'lookups', 'changes'],
  professional: ['quotes', 'lookups', 'reports', 'changes'],
  organization: ['lookups', 'changes', 'reports', 'rekeying'],
  general: ['lookups', 'customers', 'reports', 'changes'],
};

const confirm3 = (id: string, yes: string, partly: string, no: string) => [
  { id: 'yes', label: yes, boost: { [id]: 4 } },
  { id: 'partly', label: partly, boost: { [id]: 2 } },
  { id: 'no', label: no, boost: { [id]: -4 } }, notSure];

export const confirmations: Record<string, (name: string, kind?: Kind) => Omit<Question, 'id' | 'lead'>> = {
  'database-connector': name => ({ prompt: `How do ${name}’s staff get answers from their own database today?`, em: 'their own database', custom: true, options: [
    { id: 'ask', label: 'They ask someone who can write queries', boost: { 'database-connector': 4 } },
    { id: 'export', label: 'They export spreadsheets', boost: { 'database-connector': 3 } },
    { id: 'self', label: 'A reporting tool already answers it', boost: { 'database-connector': -3 } }, notSure] }),
  'api-connector': name => ({ prompt: `Does the system ${name}’s staff work in most have an API?`, em: 'have an API', custom: true,
    options: confirm3('api-connector', 'Yes, documented (OpenAPI or Postman)', 'Yes, but undocumented', 'No API') }),
  'approved-actions': name => ({ prompt: `When ${name}’s staff change a record, who has to approve it?`, em: 'approve it', custom: true, options: [
    { id: 'manager', label: 'A manager above some amount', boost: { 'approved-actions': 4 } },
    { id: 'informal', label: 'Someone, over email or chat', boost: { 'approved-actions': 3 } },
    { id: 'none', label: 'Nobody; changes aren’t sensitive', boost: { 'approved-actions': -3 } }, notSure] }),
  'saas-app': name => ({ prompt: `Does ${name}’s product have a public API with OAuth?`, em: 'API with OAuth', custom: false,
    options: confirm3('saas-app', 'Yes, both', 'An API, no OAuth yet', 'Neither') }),
  'saas-readonly': name => ({ prompt: `Has a paying customer of ${name} asked to use the product from ChatGPT or Claude?`, em: 'a paying customer', custom: true,
    options: confirm3('saas-readonly', 'Yes, a named customer', 'Some interest, no one named', 'No') }),
  'servicing-desk': name => ({ prompt: `How many servicing requests (changes, certificates, ID cards) does ${name}’s team handle a week?`, em: 'servicing requests', custom: false, options: [
    { id: 'many', label: 'More than 100', boost: { 'servicing-desk': 4 }, value: { template: 'servicing-desk', key: 'requests', value: 1800 } },
    { id: 'some', label: '20 to 100', boost: { 'servicing-desk': 3 }, value: { template: 'servicing-desk', key: 'requests', value: 600 } },
    { id: 'few', label: 'Fewer than 20', boost: { 'servicing-desk': -3 }, value: { template: 'servicing-desk', key: 'requests', value: 60 } }, notSure] }),
  'carrier-pack': name => ({ prompt: `How many carriers does ${name} place business with?`, em: 'carriers', custom: false, options: [
    { id: 'many', label: 'Five or more', boost: { 'carrier-pack': 4 } },
    { id: 'few', label: 'Two to four', boost: { 'carrier-pack': 2 } },
    { id: 'one', label: 'One', boost: { 'carrier-pack': -4 } }, notSure] }),
  'operations-desk': name => ({ prompt: `Where do ${name}’s customer, order and stock answers live?`, em: 'customer, order and stock answers', custom: true, options: [
    { id: 'split', label: 'Split between a CRM and an ERP', boost: { 'operations-desk': 4 } },
    { id: 'sheets', label: 'Across systems and spreadsheets', boost: { 'operations-desk': 3 } },
    { id: 'one', label: 'One system answers it', boost: { 'operations-desk': -3 } }, notSure] }),
  'quote-desk': name => ({ prompt: `How does ${name}’s sales team put quotes together today?`, em: 'put quotes together', custom: true, options: [
    { id: 'manual', label: 'By hand from price lists, discounts approved over email', boost: { 'quote-desk': 4 } },
    { id: 'tool', label: 'In a quoting tool that’s slow to use', boost: { 'quote-desk': 2 } },
    { id: 'rare', label: 'Quotes are rare', boost: { 'quote-desk': -4 } }, notSure] }),
  'legal-intake': name => ({ prompt: `How many new-client enquiries does ${name} receive a month?`, em: 'new-client enquiries', custom: false, options: [
    { id: 'many', label: 'More than 100', boost: { 'legal-intake': 4 }, value: { template: 'legal-intake', key: 'requests', value: 400 } },
    { id: 'some', label: '20 to 100', boost: { 'legal-intake': 3 }, value: { template: 'legal-intake', key: 'requests', value: 150 } },
    { id: 'few', label: 'Fewer than 20', boost: { 'legal-intake': -3 }, value: { template: 'legal-intake', key: 'requests', value: 15 } }, notSure] }),
};

/** Stored drafts may carry an older `audience` answer, so it still counts as evidence. */
export const audience: Omit<Question, 'id' | 'lead'> = { prompt: '', custom: false, options: [
  { id: 'customers', label: 'Their customers', hint: 'Through the assistants they already use', boost: { 'saas-app': 2, 'saas-readonly': 1 } },
  { id: 'team', label: 'Their team', hint: 'Look-ups, changes, approvals', boost: { 'database-connector': 2, 'operations-desk': 2 } },
  { id: 'leaders', label: 'The owner or managers', hint: 'Reports and totals', boost: { 'database-connector': 3 } },
  notSure] };

export const answerLabel = (q: Question, value: string) => splitAnswer(value).map(v => v.startsWith('custom:') ? v.slice(7) : q.options.find(o => o.id === v)?.label ?? v).join(', ');

/** The one onboarding question: where the client's team loses time, with options for this kind of business. */
export function effortQuestion(facts: ClientFacts): Question {
  const name = facts.name || 'your client';
  const ranked = rank({ ...facts, extra: [] });
  const kind = kindOf(facts);
  const score = (o: Option) => Object.keys(o.boost ?? {}).reduce((s, t) => s + (ranked.find(m => m.template.id === t)?.score ?? 0), 0);
  const options = effortOptions
    .filter(o => !o.kinds || o.kinds.includes(kind) || Object.keys(o.boost ?? {}).some(t => (ranked.find(m => m.template.id === t)?.score ?? 0) >= 4))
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
