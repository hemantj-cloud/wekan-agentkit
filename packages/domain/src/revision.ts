import { enabledCapabilities, framingFor, requiredIntegrations, ruleText, ruleValues, rulesFor, templateById, type Capability, type Integration, type Rule, type Template } from './catalogue';
import {
  approved, components, decisionOf, isCustomSystem, latestProposal, liveRelease, proposalCurrent, recordChange, scopeFingerprint, syncEffort,
  reviewPhase, type AssetId, type Project, type ReviewStep, type Requirement, type Work, type Workspace,
} from './model';
import { economics, helpOf, usd, withHelp } from './pricing';
import { changedAssets, defaultIntro, draftProposal, generateProposal } from './proposal';
import { acceptanceCriteria, assessRequirement } from './scope';

/**
 * A client asked for changes to a shared proposal. The agency describes them; this module matches the description against
 * the solution's real capabilities, business rules, integrations and prices (a word match, never a language model), asks only
 * what it can't settle, and applies the result to a copy of the workspace so the scope, economics and proposal change together.
 */

export type RevisionFile = { name: string; size: number; type: string };
export type Area = 'capabilities' | 'rules' | 'systems' | 'approval' | 'pricing' | 'volume' | 'delivery' | 'assistance' | 'proposal' | 'deliverables';
export type RevisionAnswer = string | string[] | number | { setup: number; monthly: number };
export type RevisionDraft = {
  startedAt: string;
  /** The shared version the client asked to change. */
  fromVersion: number;
  stage: 'capture' | 'clarify' | 'review';
  request: string; links: string[]; files: RevisionFile[]; extra: string;
  answers: Record<string, RevisionAnswer>;
  /** Areas added by accepting an AI suggestion. */
  aiAreas?: Area[];
  /** Areas the agency added by hand because the request didn't mention them. */
  areas?: Area[];
};
export type RevisionRecord = { at: string; fromVersion: number; toVersion: number; request: string; changes: string[]; unsupported: string[] };

export const areaLabel: Record<Area, string> = {
  capabilities: 'What it does', rules: 'Business rules', systems: 'Connected systems', approval: 'Human approval', pricing: 'Prices',
  volume: 'Expected usage', delivery: 'Go-live date', assistance: 'Implementation help', proposal: 'Proposal wording', deliverables: 'Additional deliverable',
};

export type Finding = { area: Area; text: string; clause: string };
export type Unsupported = { clause: string; reason: string; recorded: boolean };
type Opt = { value: string; label: string; detail?: string; matched?: 'add' | 'remove' };
export type RevisionQuestion =
  | { id: string; area: Area; kind: 'caps'; label: string; help?: string; options: Opt[]; value: string[] }
  | { id: string; area: Area; kind: 'number'; label: string; help?: string; value: number; min: number; max: number; unit?: string; prefix?: string }
  | { id: string; area: Area; kind: 'prices'; label: string; help?: string; value: { setup: number; monthly: number } }
  | { id: string; area: Area; kind: 'single'; label: string; help?: string; options: Opt[]; value: string }
  | { id: string; area: Area; kind: 'multi'; label: string; help?: string; options: Opt[]; value: string[] }
  | { id: string; area: Area; kind: 'text'; label: string; help?: string; value: string; placeholder?: string }
  | { id: string; area: Area; kind: 'date'; label: string; help?: string; value: string }
  | { id: string; area: Area; kind: 'files'; label: string; help?: string };

const now = () => new Date().toISOString();
const stop = new Set(['with', 'that', 'this', 'from', 'they', 'their', 'there', 'when', 'what', 'which', 'must', 'should', 'only', 'every', 'each', 'into', 'about', 'have', 'will', 'than', 'more', 'less', 'after', 'before', 'within',
  'client', 'customer', 'customers', 'people', 'answers', 'answer', 'want', 'wants', 'would', 'like', 'also', 'please', 'need', 'needs', 'could', 'some', 'them', 'make', 'sure', 'add', 'remove',
  'the', 'and', 'for', 'you', 'our', 'are', 'not', 'can', 'all', 'any', 'use', 'new', 'now', 'its', 'has', 'was', 'but', 'too', 'get', 'put', 'set', 'one', 'two', 'may', 'own', 'way', 'who', 'why', 'how', 'out', 'off', 'via', 'per', 'let', 'see', 'yes', 'just', 'it']);
/** Meaningful words, crudely stemmed so “updating”, “updated” and “update” meet. */
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(x => x.length > 2 && !stop.has(x)).map(x => x.replace(/(ies|es|s)$/, '').replace(/(ing|ed)$/, '').replace(/e$/, '')));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter(x => b.has(x)).length;

const removal = /\b(remove|drop|without|no longer|don[’']?t need|do not need|stop|exclude|turn off|disable|take out|leave out|not include)\b/i;
const approvalWords = /\b(approv\w*|human (check|review)|sign[- ]?off|confirm\w* (first|before)|review(ed)? before|check(ed)? before|manual(ly)? (check|review))\b/i;
const noApproval = /\b(without (an? )?(approval|confirmation|review)|automatic(ally)?|no (approval|confirmation|review)|skip (the )?(approval|review))\b/i;
const priceWords = /\b(price|pricing|cost|cheaper|expensive|discount|budget|fee|fees|lower|reduce|setup|monthly|retainer|afford)\b/i;
const monthlyWords = /\b(month|monthly|\/mo|per mo|recurring|running|retainer|subscription)\b/i;
const volumeWords = /\b(volume|traffic|scale|more (users|enquiries|inquiries|requests|conversations|orders|customers|staff|patients))\b|\d[\d,]*\s*(?:\w+\s){0,2}(?:per|a|each|every)\s*(?:month|week|day)\b/i;
const deliveryWords = /\b(deadline|go[- ]?live|launch|timeline|sooner|urgent|asap|by (the )?(end of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|before (christmas|diwali|the holidays|year[- ]end)|in \d+ weeks?)\b/i;
/** Something extra the agency hands over (a report, training, documentation). It joins the scope of work and is priced. */
const deliverableWords = /\b(deliverables?|reports?|dashboards?|training|documentation|handover|runbook|user guide|workshop)\b/i;
const proposalWords = /\b(brief|wording|proposal|presentation|intro(duction)?|summary|deck)\b/i;
const helpWords = /\b(help|assist\w*|developer\w*|engineer\w*|implementation|consult\w*|build it for|do it for)\b/i;
const documentWords = /\b(attach\w*|document\w*|spec\w*|spreadsheet|sheet|pdf|file|brand guide|guidelines)\b/i;
const systemVerb = /\b(?:use|uses|using|with|to|into|from|in|via|connect(?:ed)? to|integrat\w* with|sync\w* with|switch(?:ed|ing)? to|move(?:d)? to|moving to)\s+([A-Z][\w.&+-]*(?:\s[A-Z][\w.&+-]*)?)/;

/** The named products in an integration's examples ("HubSpot, Salesforce, Pipedrive"), without generic phrases like "an HRIS". */
export const systemNames = (i: Integration) => i.examples.split(/,\s*|\s+or\s+|[()]/).map(e => e.trim()).filter(e => /^[A-Z]/.test(e) && e.length > 2 && !/^(Email|ERP)$/.test(e));

function clausesOf(d: Pick<RevisionDraft, 'request' | 'extra'>) {
  return [d.request, d.extra].join('\n').split(/[\n.;!?]+|,\s+(?=(?:and\s+)?(?:also|plus|add|remove|drop|change|make|lower|raise|increase|reduce|switch|use|connect)\b)/i)
    .map(s => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(s => s.length > 3);
}
const money = (s: string) => [...s.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?\b|\b(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:usd|dollars)\b/gi)].map(m => Number((m[1] ?? m[3]).replace(/,/g, '')) * (m[2] || m[4] ? 1000 : 1)).filter(n => Number.isFinite(n) && n > 0);
function perMonth(s: string) {
  const m = s.match(/(\d[\d,]*)\s*(?:\w+\s){0,2}(?:per|a|each|every)\s*(month|week|day)\b/i);
  if (!m) return undefined;
  const n = Number(m[1].replace(/,/g, ''));
  return Math.round(n * (m[2].toLowerCase() === 'week' ? 4.33 : m[2].toLowerCase() === 'day' ? 30 : 1));
}
function ruleNumber(s: string, r: Rule) {
  const re = r.unit === '$' ? /\$\s?(\d[\d,]*)/ : r.unit === '%' ? /(\d+(?:\.\d+)?)\s*(?:%|percent)/i : r.unit === 'months' ? /(\d+)\s*months?/i : /(\d+)\s*days?/i;
  const m = s.match(re);
  return m ? Number(m[1].replace(/,/g, '')) : undefined;
}

/** The best non-core capability a clause names, by its name or by at least two meaningful shared words. */
function capabilityIn(clause: string, t: Template): Capability | undefined {
  const want = words(clause);
  const lower = clause.toLowerCase();
  const scored = t.capabilities.filter(c => !c.core).map(c => ({ c, score: (lower.includes(c.name.toLowerCase()) ? 5 : 0) + overlap(want, words(c.name + ' ' + c.detail)) }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].score >= 2 ? scored[0].c : undefined;
}

type Ctx = { state: Workspace; p: Project; works: { w: Work; t: Template }[]; multi: boolean };
const ctxOf = (state: Workspace, p: Project): Ctx => {
  const works = components(state, p).map(w => ({ w, t: templateById(w.templateId)! }));
  return { state, p, works, multi: works.length > 1 };
};
const nameOf = (x: { w: Work; t: Template }) => framingFor(x.t, x.w.config.capabilities).name;

/**
 * Reads the request and returns what it found, the questions still worth asking and what this solution can't do.
 * Questions whose answers are already established in the project are not asked.
 */
export function analyseRevision(state: Workspace, p: Project, d: RevisionDraft) {
  const c = ctxOf(state, p);
  const found: Finding[] = [];
  const unsupported: Unsupported[] = [];
  const settled: string[] = [];
  const capPlan = new Map<string, 'add' | 'remove'>();
  const ruleHits = new Map<string, number | undefined>();
  const systemHits = new Map<string, string>();
  const approvalHits = new Map<string, boolean>();
  const areas = new Set<Area>(d.areas ?? []);
  const prices: { amount: number; monthly: boolean }[] = [];
  let volume: number | undefined;
  let deliveryText = '';
  const askedHelp = new Set<'consultation' | 'implementation'>();
  for (const clause of clausesOf(d)) {
    let matched = false;
    for (const x of c.works) {
      const cap = capabilityIn(clause, x.t);
      if (cap) {
        const on = enabledCapabilities(x.t, x.w.config.capabilities).some(y => y.id === cap.id);
        const rm = removal.test(clause);
        matched = true;
        if (rm && on) { capPlan.set(x.w.id + ':' + cap.id, 'remove'); found.push({ area: 'capabilities', text: 'Remove ' + cap.name, clause }); }
        else if (!rm && !on) { capPlan.set(x.w.id + ':' + cap.id, 'add'); found.push({ area: 'capabilities', text: 'Add ' + cap.name, clause }); }
        else settled.push(on ? `${cap.name} is already included.` : `${cap.name} isn’t included now.`);
      }
      for (const r of rulesFor(x.t, x.w.config.capabilities)) {
        if (overlap(words(clause), words(r.label + ' ' + r.detail)) < 1) continue;
        const v = ruleNumber(clause, r);
        if (v === undefined && !/\b(threshold|limit|rule|discount|inactive|expir\w*|flag)\b/i.test(clause)) continue;
        matched = true;
        const current = ruleValues(x.t, x.w.config.capabilities, x.w.config.rules)[r.id];
        if (v !== undefined && v === current) { settled.push(`${r.label} is already ${ruleText(r, current)}.`); continue; }
        ruleHits.set(x.w.id + ':' + r.id, v);
        found.push({ area: 'rules', text: v !== undefined ? `${r.label} ${ruleText(r, v)}` : `Change: ${r.label.toLowerCase()}`, clause });
      }
      const named = (clause.charAt(0).toLowerCase() + clause.slice(1)).match(systemVerb)?.[1]?.trim();
      const required = requiredIntegrations(x.t, x.w.config.capabilities);
      const claimed = new Set<string>();
      // Supported systems are recognised by name anywhere in the clause, for every integration the template offers. Already
      // required integrations win a name both could use. One that isn't required yet brings the capability that needs it.
      for (const i of [...required, ...x.t.integrations.filter(y => !required.includes(y))]) {
        const hit = systemNames(i).filter(n => !claimed.has(n.toLowerCase()) && new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(clause)).sort((a, b) => b.length - a.length)[0];
        const isOn = required.includes(i);
        if (!hit) {
          if (!isOn) continue;
          const mentions = overlap(words(clause), words(i.name + ' ' + i.scope)) > 0;
          if (!mentions || !named || /^(the|a|an|our|their|it)$/i.test(named)) continue;
        }
        const system = hit ?? named!;
        if (removal.test(clause)) continue;
        claimed.add(system.toLowerCase());
        matched = true;
        if (!isOn) {
          const cap = x.t.capabilities.find(y => !y.core && y.needs === i.id);
          if (!cap) continue;
          capPlan.set(x.w.id + ':' + cap.id, 'add');
          found.push({ area: 'capabilities', text: 'Add ' + cap.name, clause });
        }
        if ((x.w.config.systems?.[i.id] ?? '').toLowerCase() === system.toLowerCase()) { settled.push(`${i.name} already uses ${system}.`); continue; }
        systemHits.set(x.w.id + ':' + i.id, system);
        found.push({ area: 'systems', text: `${i.name}: ${system}${isCustomSystem(i, system) ? ' (needs a custom connector)' : ''}`, clause });
      }
      if (approvalWords.test(clause) || noApproval.test(clause)) {
        const want = !noApproval.test(clause);
        matched = true;
        if (x.w.config.approval === want) settled.push(want ? 'A person already confirms before it acts.' : 'It already acts without a confirmation step.');
        else { approvalHits.set(x.w.id, want); found.push({ area: 'approval', text: want ? 'A person confirms before it acts' : 'Acts without a confirmation step', clause }); }
      }
    }
    if (priceWords.test(clause)) {
      matched = true; areas.add('pricing');
      const amounts = money(clause);
      for (const a of amounts) prices.push({ amount: a, monthly: monthlyWords.test(clause) });
      found.push({ area: 'pricing', text: amounts.length ? `Price: ${amounts.map(a => usd(a)).join(', ')}${monthlyWords.test(clause) ? ' a month' : ''}` : 'Prices to review', clause });
    }
    if (volumeWords.test(clause)) { matched = true; areas.add('volume'); volume = perMonth(clause) ?? volume; found.push({ area: 'volume', text: volume ? `About ${volume.toLocaleString('en-US')} a month` : 'Expected usage changes', clause }); }
    if (deliveryWords.test(clause)) { matched = true; areas.add('delivery'); deliveryText = clause; found.push({ area: 'delivery', text: 'Go-live timing', clause }); }
    const deliverable = deliverableWords.test(clause) && !removal.test(clause) && !matched;
    if (deliverable) { matched = true; areas.add('deliverables'); areas.add('pricing'); found.push({ area: 'deliverables', text: clause.replace(/^(please\s+)?(also\s+)?(add|include)\s+/i, '').replace(/\s+as an? (additional |extra )?deliverable$/i, '').replace(/^./, m => m.toUpperCase()), clause }); }
    else if (proposalWords.test(clause)) { matched = true; areas.add('proposal'); found.push({ area: 'proposal', text: 'Proposal wording', clause }); }
    if (helpWords.test(clause)) {
      matched = true; areas.add('assistance');
      // What the client asked for by name is selected; the agency can untick it. Nothing is selected on a general mention.
      if (/\bdeveloper consultation\b|\bconsult(ing|ation)? (from|with) (your|a|an)\b/i.test(clause)) askedHelp.add('consultation');
      if (/\bimplementation (assistance|help|support)\b|\b(engineers?|developers?) (to )?build\b|\bbuild it for\b|\bdo it for\b|\byour engineers\b/i.test(clause)) askedHelp.add('implementation');
      found.push({ area: 'assistance', text: askedHelp.size ? 'Implementation help: ' + [...askedHelp].map(h => h === 'consultation' ? 'Developer Consultation' : 'implementation assistance').join(', ') : 'Implementation help', clause });
    }
    if (matched) continue;
    if (words(clause).size < 2) { unsupported.push({ clause, reason: 'Too general to act on. Say what should change, for example what it should do, a price or a date.', recorded: false }); continue; }
    const a = assessRequirement(clause, c.works.map(x => x.w));
    if (a.status === 'other') unsupported.push({ clause, reason: `${a.label.replace(/ Add it as a solution, or treat this as custom work\.$/, '')}. A project holds one solution, so this would be a separate project.`, recorded: false });
    else if (a.status === 'custom') unsupported.push({ clause, reason: 'Not something this solution supports. It’s recorded as a custom requirement with the quote pending; nothing builds or prices it automatically.', recorded: true });
    else if (a.status === 'config') { areas.add('rules'); found.push({ area: 'rules', text: 'A configuration rule, recorded as a constraint and checked by the tests', clause }); }
    else if (a.status === 'covered') settled.push(`“${clause}”: ${a.label}`);
    else if (a.status === 'extension' && a.capability) { capPlan.set(a.capability.workId + ':' + a.capability.id, 'add'); found.push({ area: 'capabilities', text: 'Add ' + a.capability.name, clause }); }
  }
  if (capPlan.size) areas.add('capabilities');
  if (ruleHits.size) areas.add('rules');
  if (systemHits.size) areas.add('systems');
  if (approvalHits.size) areas.add('approval');
  const grew = [...capPlan.values()].includes('add') || [...systemHits].some(([k, v]) => { const [wid, iid] = k.split(':'); const x = c.works.find(y => y.w.id === wid); const i = x?.t.integrations.find(y => y.id === iid); return Boolean(i && isCustomSystem(i, v)); });
  if (grew) areas.add('assistance');

  const questions: RevisionQuestion[] = [];
  const label = (x: { w: Work; t: Template }, s: string) => c.multi ? `${s} · ${nameOf(x)}` : s;
  if (areas.has('capabilities')) {
    const options: Opt[] = [];
    const value: string[] = [];
    for (const x of c.works) for (const cap of x.t.capabilities.filter(y => !y.core)) {
      const key = x.w.id + ':' + cap.id;
      const plan = capPlan.get(key);
      options.push({ value: key, label: (c.multi ? nameOf(x) + ' · ' : '') + cap.name, detail: cap.detail, matched: plan });
      const on = x.w.config.capabilities.includes(cap.id);
      if (plan === 'add' || (on && plan !== 'remove')) value.push(key);
    }
    questions.push({ id: 'caps', area: 'capabilities', kind: 'caps', label: 'What should it do?', help: capPlan.size ? 'Changes matched in the request are marked. Untick anything the client didn’t mean.' : 'Tick what the client wants included.', options, value });
  }
  for (const x of c.works) {
    const values = ruleValues(x.t, x.w.config.capabilities, x.w.config.rules);
    for (const r of rulesFor(x.t, x.w.config.capabilities)) {
      const key = x.w.id + ':' + r.id;
      if (!ruleHits.has(key) && !(areas.has('rules') && !ruleHits.size)) continue;
      questions.push({ id: 'rule:' + key, area: 'rules', kind: 'number', label: label(x, r.label), help: r.detail + ` Now ${ruleText(r, values[r.id])}.`, value: ruleHits.get(key) ?? values[r.id], min: r.min, max: r.max, unit: r.unit === '$' ? undefined : r.unit, prefix: r.unit === '$' ? '$' : undefined });
    }
    for (const i of x.t.integrations) {
      const key = x.w.id + ':' + i.id;
      const isOn = requiredIntegrations(x.t, x.w.config.capabilities).includes(i);
      if (!systemHits.has(key) && !(isOn && areas.has('systems') && !systemHits.size)) continue;
      questions.push({ id: 'system:' + key, area: 'systems', kind: 'text', label: label(x, `Which system for ${i.name.toLowerCase()}?`), help: `Supported: ${i.examples}. Anything else needs a custom connector (estimated, labelled).`, value: systemHits.get(key) ?? x.w.config.systems?.[i.id] ?? '', placeholder: i.examples.split(/,\s*/)[0] });
    }
    if (approvalHits.has(x.w.id) || (areas.has('approval') && !approvalHits.size)) {
      const want = approvalHits.get(x.w.id) ?? x.w.config.approval;
      questions.push({ id: 'approval:' + x.w.id, area: 'approval', kind: 'single', label: label(x, 'Before it books, sends or changes a record'), options: [{ value: 'yes', label: 'A person confirms first' }, { value: 'no', label: 'It acts on its own' }], value: want ? 'yes' : 'no' });
    }
    const r = economics(x.t, x.w.config.capabilities, x.w.estimate);
    if (areas.has('pricing')) {
      const once = prices.find(y => !y.monthly)?.amount, monthly = prices.find(y => y.monthly)?.amount;
      questions.push({ id: 'price:' + x.w.id, area: 'pricing', kind: 'prices', label: label(x, 'Prices to propose'), help: `Now ${usd(r.setupPrice)} setup and ${usd(r.monthlyPrice)}/month. Your costs are ${usd(r.oneTimeCost)} once and ${usd(r.monthlyCost)}/month.`, value: { setup: c.multi ? r.setupPrice : once ?? r.setupPrice, monthly: c.multi ? r.monthlyPrice : monthly ?? r.monthlyPrice } });
    }
    if (areas.has('volume')) questions.push({ id: 'volume:' + x.w.id, area: 'volume', kind: 'number', label: label(x, `${x.t.usage.unit.charAt(0).toUpperCase() + x.t.usage.unit.slice(1)} a month`), help: `Now ${Math.round(x.w.estimate.volume).toLocaleString('en-US')}. Usage drives hosting and model costs.`, value: volume ?? x.w.estimate.volume, min: 0, max: 10_000_000 });
    if (areas.has('assistance')) {
      const h = helpOf(x.w.estimate);
      questions.push({ id: 'help:' + x.w.id, area: 'assistance', kind: 'multi', label: label(x, 'Do you want help building the change?'), help: 'Optional and never preselected. Rates are illustrative until WeKan AI Studios publishes them.', options: [{ value: 'consultation', label: 'Developer Consultation', detail: 'A specialist guides your developers.' }, { value: 'implementation', label: 'Implementation assistance', detail: 'Engineers build most of it.' }], value: [...new Set([...(h.consultation ? ['consultation'] : []), ...(h.implementation ? ['implementation'] : []), ...askedHelp])] });
    }
  }
  if (areas.has('delivery')) questions.push({ id: 'delivery', area: 'delivery', kind: 'date', label: 'When does the client want it live?', help: deliveryText ? `From the request: “${deliveryText}”. Recorded as a delivery constraint; it doesn’t change the price.` : 'Recorded as a delivery constraint; it doesn’t change the price.', value: '' });
  if (areas.has('proposal')) questions.push({ id: 'intro', area: 'proposal', kind: 'text', label: 'Opening paragraph of the proposal', help: 'Shown at the top of the solution brief.', value: p.intro ?? defaultIntro(state, p) });
  if (documentWords.test(d.request + ' ' + d.extra) && !d.files.length) questions.push({ id: 'files', area: 'proposal', kind: 'files', label: 'Attach the document the client mentioned', help: 'Kept as a reference by name and size. Nothing is uploaded or read.' });
  return { found, questions, unsupported, settled: [...new Set(settled)], areas: [...areas] };
}

export type DiffArea = 'Solution' | 'Requirements' | 'Scope' | 'Implementation' | 'Economics' | 'Proposal';
export type DiffRow = { area: DiffArea; items: { text: string; before?: string; after?: string }[] };

const answer = <T extends RevisionAnswer>(d: RevisionDraft, q: RevisionQuestion | undefined): T | undefined => q ? (d.answers[q.id] ?? ('value' in q ? q.value : undefined)) as T | undefined : undefined;

/**
 * What the revision would change, computed on a copy of the workspace. Nothing here touches `state`.
 * `next` is the copy with the configuration, scope, requirements and prices changed, ready for `applyRevision`.
 */
export function planRevision(state: Workspace, p: Project, d: RevisionDraft) {
  const a = analyseRevision(state, p, d);
  const next = structuredClone(state);
  const np = next.projects!.find(y => y.id === p.id)!;
  const before = ctxOf(state, p);
  const after = ctxOf(next, np);
  const q = (id: string) => a.questions.find(x => x.id === id);
  const rows: DiffRow[] = [];
  const add = (area: DiffArea, text: string, b?: string, af?: string) => { let r = rows.find(x => x.area === area); if (!r) rows.push(r = { area, items: [] }); r.items.push({ text, before: b, after: af }); };
  const summary: string[] = [];
  /** What kind of change this is (the classification the downstream review follows). */
  const kinds = new Set<ChangeKind>();
  let solutionTouched = false;
  const reprice: { workId: string; name: string; suggested: { setup: number; monthly: number }; current: { setup: number; monthly: number } }[] = [];

  for (const x of after.works) {
    const old = before.works.find(y => y.w.id === x.w.id)!;
    const cfgBefore = structuredClone(old.w.config);
    const lines: string[] = [];
    const caps = answer<string[]>(d, q('caps'));
    if (caps) {
      const mine = caps.filter(k => k.startsWith(x.w.id + ':')).map(k => k.slice(x.w.id.length + 1));
      const core = x.t.capabilities.filter(y => y.core).map(y => y.id);
      const nextCaps = [...new Set([...core, ...mine])];
      const was = enabledCapabilities(x.t, x.w.config.capabilities).map(y => y.id);
      for (const id of nextCaps.filter(y => !was.includes(y))) { const cap = x.t.capabilities.find(y => y.id === id)!; add('Solution', 'Adds ' + cap.name); lines.push('Added ' + cap.name); kinds.add(cap.needs && !requiredIntegrations(old.t, cfgBefore.capabilities).some(i => i.id === cap.needs) ? kindOf(x.t.integrations.find(i => i.id === cap.needs)) : 'New functionality'); }
      for (const id of was.filter(y => !nextCaps.includes(y))) { const n = x.t.capabilities.find(y => y.id === id)!.name; add('Solution', 'Removes ' + n); lines.push('Removed ' + n); kinds.add('Modified functionality'); }
      x.w.config.capabilities = nextCaps;
      const nameBefore = nameOf(old), nameAfter = nameOf(x);
      if (nameBefore !== nameAfter) add('Solution', 'Presented as', nameBefore, nameAfter);
    }
    const values = ruleValues(x.t, cfgBefore.capabilities, cfgBefore.rules);
    for (const r of rulesFor(x.t, x.w.config.capabilities)) {
      const v = answer<number>(d, q('rule:' + x.w.id + ':' + r.id));
      if (typeof v !== 'number' || !Number.isFinite(v) || v === values[r.id]) continue;
      const clamped = Math.min(r.max, Math.max(r.min, v));
      x.w.config.rules = { ...x.w.config.rules, [r.id]: clamped };
      add('Solution', r.label, ruleText(r, values[r.id]), ruleText(r, clamped)); lines.push(`${r.label} ${ruleText(r, clamped)}`); kinds.add('Modified functionality');
    }
    for (const i of requiredIntegrations(x.t, x.w.config.capabilities)) {
      const v = answer<string>(d, q('system:' + x.w.id + ':' + i.id))?.trim();
      const was = x.w.config.systems?.[i.id] ?? '';
      if (!v || v.toLowerCase() === was.toLowerCase()) continue;
      x.w.config.systems = { ...x.w.config.systems, [i.id]: v };
      x.w.config.connections = { ...x.w.config.connections, [i.id]: 'none' };
      add('Requirements', `${i.name} uses ${v}${isCustomSystem(i, v) ? ', which needs a custom connector' : ''}`, was || 'Not named', v);
      add('Requirements', `Access to ${v} is requested again in Setup & access`);
      lines.push(`${i.name}: ${v}`);
      kinds.add(kindOf(i)); solutionTouched = true;
    }
    const newly = requiredIntegrations(x.t, x.w.config.capabilities).filter(i => !requiredIntegrations(old.t, cfgBefore.capabilities).some(y => y.id === i.id));
    for (const i of newly) { add('Requirements', `New access needed: ${i.name.toLowerCase()} (${i.examples})`); kinds.add(kindOf(i)); }
    const gone = requiredIntegrations(old.t, cfgBefore.capabilities).filter(i => !requiredIntegrations(x.t, x.w.config.capabilities).some(y => y.id === i.id));
    for (const i of gone) add('Requirements', `No longer needs ${i.name.toLowerCase()}`);
    const appr = answer<string>(d, q('approval:' + x.w.id));
    if (appr && (appr === 'yes') !== x.w.config.approval) { x.w.config.approval = appr === 'yes'; add('Solution', 'Human approval', cfgBefore.approval ? 'A person confirms first' : 'Acts on its own', x.w.config.approval ? 'A person confirms first' : 'Acts on its own'); lines.push(x.w.config.approval ? 'A person confirms first' : 'Acts without confirmation'); kinds.add('Modified functionality'); }
    syncEffort(x.w);

    const vol = answer<number>(d, q('volume:' + x.w.id));
    if (typeof vol === 'number' && Number.isFinite(vol) && vol !== x.w.estimate.volume) { add('Economics', `${x.t.usage.unit} a month`, Math.round(x.w.estimate.volume).toLocaleString('en-US'), Math.round(vol).toLocaleString('en-US')); x.w.estimate = { ...x.w.estimate, volume: Math.max(0, vol) }; }
    const help = answer<string[]>(d, q('help:' + x.w.id));
    if (help) {
      const h = helpOf(x.w.estimate);
      for (const key of ['consultation', 'implementation'] as const) if (help.includes(key) !== h[key]) { x.w.estimate = withHelp(x.w.estimate, key, help.includes(key)); add('Implementation', (help.includes(key) ? 'Adds ' : 'Removes ') + (key === 'consultation' ? 'Developer Consultation' : 'implementation assistance')); kinds.add('Implementation assistance'); }
    }
    const price = answer<{ setup: number; monthly: number }>(d, q('price:' + x.w.id));
    const rOld = economics(old.t, cfgBefore.capabilities, old.w.estimate);
    if (price && (Math.round(price.setup) !== Math.round(rOld.setupPrice) || Math.round(price.monthly) !== Math.round(rOld.monthlyPrice))) {
      x.w.estimate = { ...x.w.estimate, setupPrice: Math.max(0, price.setup), monthlyPrice: Math.max(0, price.monthly) };
    } else if (x.w.estimate.setupPrice !== undefined || x.w.estimate.monthlyPrice !== undefined) {
      // The agency set its own prices. When the cost moves, offer the new suggestion; keeping the price is the default.
      const r = economics(x.t, x.w.config.capabilities, { ...x.w.estimate, setupPrice: undefined, monthlyPrice: undefined });
      const current = { setup: rOld.setupPrice, monthly: rOld.monthlyPrice };
      const suggested = { setup: r.suggestedSetup, monthly: r.suggestedMonthly };
      if (Math.round(r.oneTimeCost) !== Math.round(rOld.oneTimeCost) || Math.round(r.monthlyCost) !== Math.round(rOld.monthlyCost)) {
        reprice.push({ workId: x.w.id, name: nameOf(x), current, suggested });
        if (d.answers['reprice:' + x.w.id] === 'suggested') x.w.estimate = { ...x.w.estimate, setupPrice: suggested.setup, monthlyPrice: suggested.monthly };
      }
    }
    const rNew = economics(x.t, x.w.config.capabilities, x.w.estimate);
    if (Math.round(rNew.hours) !== Math.round(rOld.hours)) add('Implementation', 'Build effort' + (after.multi ? ' · ' + nameOf(x) : ''), `${Math.round(rOld.hours)} h`, `${Math.round(rNew.hours)} h`);
    const crit = (w: Work, t: Template) => acceptanceCriteria(t, w).map(y => y.text);
    const was = crit(old.w, old.t), now_ = crit(x.w, x.t);
    for (const line of now_.filter(y => !was.includes(y))) add('Scope', 'New acceptance test: ' + line);
    for (const line of was.filter(y => !now_.includes(y))) add('Scope', 'No longer tested: ' + line);
    if (lines.length) { recordChange(np, x.w, 'Client-requested change: ' + lines.join('; '), cfgBefore); summary.push(...lines); }
    x.w.updatedAt = now();
  }

  const reqs: Requirement[] = [];
  const custom = new Set(a.unsupported.filter(y => y.recorded).map(y => y.clause));
  const mk = (text: string, kind: Requirement['kind']): Requirement => ({ id: crypto.randomUUID(), text, kind, source: 'agency', confirmed: true });
  for (const u of a.unsupported.filter(y => y.recorded)) reqs.push(mk(u.clause, 'requirement'));
  for (const f of a.found.filter(y => y.area === 'rules' && y.text.startsWith('A configuration rule'))) reqs.push(mk(f.clause, 'constraint'));
  for (const f of a.found.filter(y => y.area === 'deliverables')) reqs.push(mk('Deliverable: ' + f.text, 'requirement'));
  const date = answer<string>(d, q('delivery'));
  if (date) reqs.push(mk('Go-live target: ' + date, 'constraint'));
  for (const line of d.extra.split('\n').map(s => s.trim()).filter(Boolean)) if (!reqs.some(r => r.text === line)) reqs.push(mk(line, 'requirement'));
  const known = new Set((np.requirements ?? []).map(r => r.text.toLowerCase()));
  const fresh = reqs.filter(r => !known.has(r.text.toLowerCase()));
  if (fresh.length) { np.requirements = [...(np.requirements ?? []), ...fresh]; for (const r of fresh) { add('Scope', (r.kind === 'constraint' ? 'Constraint: ' : 'Requirement: ') + r.text); kinds.add(r.kind === 'constraint' ? (r.text.startsWith('Go-live target') ? 'Delivery requirement' : 'Modified functionality') : custom.has(r.text) ? 'Custom requirement (quote pending)' : 'Additional deliverable'); } summary.push(...fresh.map(r => r.text)); }
  const intro = answer<string>(d, q('intro'))?.trim();
  if (intro && intro !== (p.intro ?? defaultIntro(state, p))) { np.intro = intro; add('Proposal', 'New opening paragraph'); summary.push('Proposal wording updated'); }
  for (const f of d.files) add('Proposal', `Reference kept: ${f.name}`);

  const totals = (s: Workspace, pr: Project) => components(s, pr).reduce((acc, w) => { const r = economics(templateById(w.templateId)!, w.config.capabilities, w.estimate); return { setup: acc.setup + r.setupPrice, monthly: acc.monthly + r.monthlyPrice, once: acc.once + r.oneTimeCost, cost: acc.cost + r.monthlyCost }; }, { setup: 0, monthly: 0, once: 0, cost: 0 });
  const tb = totals(state, p), ta = totals(next, np);
  if (Math.round(tb.setup) !== Math.round(ta.setup)) add('Economics', 'One-time setup', usd(tb.setup), usd(ta.setup));
  if (Math.round(tb.monthly) !== Math.round(ta.monthly)) add('Economics', 'Monthly price', usd(tb.monthly) + '/mo', usd(ta.monthly) + '/mo');
  if (Math.round(tb.once) !== Math.round(ta.once)) add('Economics', 'Your one-time cost', usd(tb.once), usd(ta.once));
  if (Math.round(tb.cost) !== Math.round(ta.cost)) add('Economics', 'Your monthly cost', usd(tb.cost) + '/mo', usd(ta.cost) + '/mo');

  const latest = latestProposal(p);
  const draft = draftProposal(next, np);
  const assets: AssetId[] = latest ? changedAssets(latest.keys, draft.keys) : ['video', 'demo', 'brief', 'estimate'];
  const changed = rows.some(r => r.area !== 'Proposal' || r.items.some(i => !i.text.startsWith('Reference kept'))) || assets.length > 0;
  const nextVersion = latest?.sharedAt ? latest.version + 1 : latest?.version ?? 1;
  if (changed) add('Proposal', assets.length ? `Version ${nextVersion} regenerates: ${assets.map(id => assetName[id]).join(', ')}` : `Version ${nextVersion}, with the same four resources`);
  if (changed && !kinds.size) kinds.add('Commercial-only revision');
  /** Requested changes → Solution → Scope → Economics → Proposal. A commercial-only revision reviews economics and the proposal. */
  const solution = solutionTouched || rows.some(r => r.area === 'Solution');
  const scope = solution || rows.some(r => r.area === 'Scope' || r.area === 'Requirements');
  const steps: ReviewStep[] = [...(solution ? ['solutions' as const] : []), ...(scope ? ['scope' as const] : []), 'economics', 'proposal'];
  return { analysis: a, next, project: np, rows, assets, changed, nextVersion, summary, reprice, before: tb, after: ta, kinds: [...kinds], steps };
}

export type ChangeKind = 'New functionality' | 'Modified functionality' | 'New software integration' | 'New data source' | 'Additional deliverable' | 'Implementation assistance' | 'Delivery requirement' | 'Custom requirement (quote pending)' | 'Commercial-only revision';
const dataSources = new Set(['docs', 'database', 'storage', 'data', 'pricebook', 'catalog']);
const kindOf = (i?: Integration): ChangeKind => i && dataSources.has(i.id) ? 'New data source' : 'New software integration';

export const assetName: Record<AssetId, string> = { video: 'walkthrough video', demo: 'interactive experience', brief: 'solution brief', estimate: 'cost estimate' };

/**
 * Applies a revision atomically: everything is changed on a copy and checked, and only a copy that passes is returned for the
 * caller to commit. On any failure it throws and `state` is untouched. The result is a new, unshared proposal version that
 * waits for the client's approval; nothing proceeds to implementation until then.
 */
export function applyRevision(state: Workspace, projectId: string, opts: { fail?: boolean } = {}) {
  const p = state.projects?.find(y => y.id === projectId);
  const d = p?.revision;
  if (!p || !d) throw new Error('There is no revision in progress for this project.');
  const plan = planRevision(state, p, d);
  if (!plan.changed) throw new Error('Nothing in the revision changes the solution, scope, prices or proposal yet.');
  const { next, project: np } = plan;
  const at = now();
  // The solution, scope and requirements change together. Nothing is re-confirmed for the agency: each affected section waits
  // for its review, in order, and the proposal is regenerated from Economics once they are confirmed.
  delete np.agreement;
  if (opts.fail) throw new Error('The revision couldn’t be applied.');
  if (!plan.steps.includes('scope') && np.designed?.scope !== scopeFingerprint(next, np)) throw new Error('The revision changed the scope without asking for its review, so nothing was changed.');
  np.revisionReview = { at, version: plan.nextVersion, steps: plan.steps, kinds: plan.kinds };
  np.revisions = [...(np.revisions ?? []), { at, fromVersion: d.fromVersion, toVersion: plan.nextVersion, request: d.request, changes: plan.summary, unsupported: plan.analysis.unsupported.map(u => u.clause) }];
  delete np.revision;
  const first = plan.steps[0];
  np.phase = reviewPhase(first); np.step = first;
  np.updatedAt = at;
  return { next, version: plan.nextVersion, step: first, phase: reviewPhase(first) };
}

/** Starts (or resumes) describing the changes a client asked for on the latest shared version. */
export function startRevision(p: Project): RevisionDraft {
  if (p.revision) return p.revision;
  const v = [...(p.proposals ?? [])].reverse().find(y => y.sharedAt);
  return p.revision = { startedAt: now(), fromVersion: v?.version ?? latestProposal(p)?.version ?? 1, stage: 'capture', request: '', links: [], files: [], extra: '', answers: {} };
}

/** The client asked for changes, or a revision made from them still waits for approval: implementation stays closed. */
/** The requested-changes page is open while a draft exists or the last shared version asked for changes. Never during initial Discovery. */
export const revisionOpen = (p: Project) => Boolean(p.revision) || decisionOf([...(p.proposals ?? [])].reverse().find(y => y.sharedAt)) === 'changes';

export function implementationLocked(state: Workspace, p: Project) {
  if (approved(state, p)) return false;
  if (components(state, p).some(w => liveRelease(w))) return false;
  const shared = [...(p.proposals ?? [])].reverse().find(y => y.sharedAt);
  return Boolean(p.revision) || decisionOf(shared) === 'changes' || Boolean(p.revisions?.length);
}

/** Permanently removes one project and its solutions. The client and every other project stay. Refused once anything is live. */
export function deleteProject(state: Workspace, projectId: string) {
  const p = state.projects?.find(y => y.id === projectId);
  if (!p) return false;
  const works = state.work.filter(w => p.componentIds.includes(w.id) || w.projectId === p.id);
  if (works.some(w => liveRelease(w))) return false;
  const ids = new Set(works.map(w => w.id));
  state.work = state.work.filter(w => !ids.has(w.id));
  state.projects = (state.projects ?? []).filter(y => y.id !== projectId);
  state.expenses = (state.expenses ?? []).filter(e => e.projectId !== projectId && !(e.workId && ids.has(e.workId)));
  return true;
}
