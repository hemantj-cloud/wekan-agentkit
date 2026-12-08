import { enabledCapabilities, framingFor, requiredIntegrations, ruleText, ruleValues, rulesFor, templateById, templates, type Capability, type Template } from './catalogue';
import { clientKind, components, customConnectors, deliveryPath, type Project, type Work, type Workspace } from './model';
import { economics, published, withHelp, type Estimate } from './pricing';

/** What “done” means for one solution: each line is checked by a named test before deployment. */
export function acceptanceCriteria(t: Template, w: Work) {
  const c = w.config;
  const caps = enabledCapabilities(t, c.capabilities);
  const v = ruleValues(t, c.capabilities, c.rules);
  return [
    ...caps.map(x => ({ id: 'cap-' + x.id, text: x.test, source: x.name })),
    ...rulesFor(t, c.capabilities).map(r => ({ id: 'rule-' + r.id, text: `${r.label} ${ruleText(r, v[r.id])} is enforced on sample data.`, source: 'Business rule' })),
    ...(caps.some(x => x.consequential) && c.approval ? [{ id: 'approval', text: 'Bookings, sends and record changes wait for a person to confirm.', source: 'Approval' }] : []),
    { id: 'escalation', text: 'Errors and requests it can’t handle reach a named person.', source: 'Escalation' },
  ];
}

/** What people at the client still do. */
export function humanResponsibilities(t: Template, w: Work, clientName: string) {
  const caps = enabledCapabilities(t, w.config.capabilities);
  const out: string[] = [];
  const consequential = caps.filter(x => x.consequential);
  if (consequential.length && w.config.approval) out.push(`Someone at ${clientName} confirms before it ${consequential.map(x => x.name.toLowerCase()).join(', ')}.`);
  out.push(`A named person at ${clientName} receives escalations and handoffs.`);
  out.push(...t.prerequisites.map(p => p.replace(/^A /, 'Provide a ').replace(/^An /, 'Provide an ')));
  return out;
}

export type Feasibility = { status: 'covered' | 'extension' | 'other' | 'config' | 'custom'; label: string; capability?: { workId: string; id: string; name: string }; templateId?: string };

const stop = new Set(['with', 'that', 'this', 'from', 'they', 'their', 'there', 'when', 'what', 'which', 'must', 'should', 'only', 'every', 'each', 'into', 'about', 'have', 'will', 'than', 'more', 'less', 'after', 'before', 'within', 'client', 'customer', 'customers', 'people', 'answers', 'answer']);
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(x => x.length > 3 && !stop.has(x)).map(x => x.replace(/(ies|es|s)$/, '')));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter(x => b.has(x)).length;
const constraintWords = /\b(only|never|must not|mustn’t|cannot|can’t|restricted|visible|hidden|private|stay[s]? in|read[- ]only|before|within)\b/i;

/**
 * Where a requirement the agency wrote stands against the templates. A word match, never a promise: the scope says
 * “likely covered” and the test plan confirms it. Anything with no match is custom work, with the quote left pending.
 */
export function assessRequirement(text: string, works: Work[]): Feasibility {
  const want = words(text);
  type Hit = { w?: Work; t: Template; cap: Capability; score: number; on: boolean };
  const hits: Hit[] = [];
  for (const t of templates) {
    const w = works.find(x => x.templateId === t.id);
    for (const cap of t.capabilities) {
      const score = overlap(want, words(cap.name + ' ' + cap.detail + ' ' + cap.test));
      if (score) hits.push({ w, t, cap, score, on: Boolean(w && enabledCapabilities(t, w.config.capabilities).some(c => c.id === cap.id)) });
    }
  }
  hits.sort((a, b) => b.score - a.score || Number(b.on) - Number(a.on) || Number(Boolean(b.w)) - Number(Boolean(a.w)));
  const best = hits.find(h => h.score >= 2);
  if (best?.on) return { status: 'covered', label: `Likely covered by ${best.cap.name}. The tests confirm it.`, capability: { workId: best.w!.id, id: best.cap.id, name: best.cap.name } };
  if (best?.w) return { status: 'extension', label: `Supported extension: ${best.cap.name} (+${best.cap.hours} h build).`, capability: { workId: best.w.id, id: best.cap.id, name: best.cap.name } };
  if (constraintWords.test(text)) return { status: 'config', label: 'A configuration rule. It’s set up in Implementation and checked by the tests.' };
  if (best) return { status: 'other', label: `Closest match is in ${best.t.name} (${best.cap.name}). Add it as a solution, or treat this as custom work.`, templateId: best.t.id };
  return { status: 'custom', label: 'Custom engineering. A developer or WeKan AI Studios implementation assistance builds it. Quote pending.' };
}

/** What two or more solutions in one project share, and where they could clash. */
export function overlaps(works: Work[]) {
  const by = new Map<string, string[]>();
  const tools = new Map<string, string[]>();
  for (const w of works) {
    const t = templateById(w.templateId)!;
    const name = framingFor(t, w.config.capabilities).name;
    for (const i of requiredIntegrations(t, w.config.capabilities)) by.set(i.name, [...(by.get(i.name) ?? []), name]);
    for (const c of enabledCapabilities(t, w.config.capabilities)) tools.set(c.name, [...(tools.get(c.name) ?? []), name]);
  }
  return {
    shared: [...by].filter(([, n]) => n.length > 1).map(([integration, names]) => ({ integration, names })),
    duplicated: [...tools].filter(([, n]) => n.length > 1).map(([capability, names]) => ({ capability, names })),
  };
}

export type Extra = { id: string; workId: string; kind: 'capability' | 'consultation' | 'implementation' | 'plan'; label: string; why: string; apply: (w: Work) => void; on: boolean;
  /** Change in your one-time and monthly cost, and in the suggested prices. */
  cost: { once: number; monthly: number }; price: { once: number; monthly: number } };

/**
 * Optional additions relevant to this project: extensions that fit the client or reuse a system already being connected,
 * expert help where the build needs it, and a hosting upgrade only when usage is close to the free limit. Never preselected.
 */
export function extrasFor(state: Workspace, p: Project): Extra[] {
  const client = state.clients.find(c => c.id === p.clientId);
  const out: Extra[] = [];
  const kind = client ? clientKind(client) : undefined;
  for (const w of components(state, p)) {
    const t = templateById(w.templateId)!;
    const base = economics(t, w.config.capabilities, w.estimate);
    const delta = (caps: string[], e: Estimate) => { const r = economics(t, caps, e); return { cost: { once: r.oneTimeCost - base.oneTimeCost, monthly: r.monthlyCost - base.monthlyCost }, price: { once: r.suggestedSetup - base.suggestedSetup, monthly: r.suggestedMonthly - base.suggestedMonthly } }; };
    const connected = new Set(requiredIntegrations(t, w.config.capabilities).map(i => i.id));
    const off = t.capabilities.filter(c => !c.core && !w.config.capabilities.includes(c.id));
    const relevant = off.map(c => ({ c, why: kind && c.suggest?.includes(kind) ? `Often added for businesses like ${client!.name}.` : c.needs && connected.has(c.needs) ? `Uses ${t.integrations.find(i => i.id === c.needs)?.name.toLowerCase()} you’re already connecting.` : '' })).filter(x => x.why).slice(0, 2);
    for (const { c, why } of relevant) out.push({ id: 'cap-' + w.id + '-' + c.id, workId: w.id, kind: 'capability', label: c.name, why, on: false, apply: x => { x.config.capabilities = [...new Set([...x.config.capabilities, c.id])]; }, ...delta([...w.config.capabilities, c.id], w.estimate) });
    const path = deliveryPath(t, w);
    const developers = state.agency.developers;
    const help = (key: 'consultation' | 'implementation') => w.estimate.help ? Boolean(w.estimate.help[key]) : w.estimate.builder === key;
    if (developers !== 'no' || path === 'custom') out.push({ id: 'consult-' + w.id, workId: w.id, kind: 'consultation', label: 'Developer Consultation', on: help('consultation'),
      why: path === 'custom' ? 'A specialist reviews the custom connector before your team builds it.' : 'A specialist reviews the plan and answers your developers during the build.', apply: x => { x.estimate = withHelp(x.estimate, 'consultation', true); }, ...delta(w.config.capabilities, withHelp(w.estimate, 'consultation', true)) });
    out.push({ id: 'impl-' + w.id, workId: w.id, kind: 'implementation', label: 'Implementation assistance', on: help('implementation'),
      why: path === 'custom' ? 'Engineers build the custom connector and most of the solution.' : developers === 'no' ? 'You don’t have developers: engineers build and connect it.' : 'Engineers build and connect most of it while you own the client.', apply: x => { x.estimate = withHelp(x.estimate, 'implementation', true); }, ...delta(w.config.capabilities, withHelp(w.estimate, 'implementation', true)) });
    if (w.estimate.plan === 'free' && base.requests > published.plans.free.included * 0.8) out.push({ id: 'plan-' + w.id, workId: w.id, kind: 'plan', label: 'Pro hosting', on: false, why: 'Usage is close to the Free plan’s limit, where requests are refused.', apply: x => { x.estimate = { ...x.estimate, plan: 'pro' }; }, ...delta(w.config.capabilities, { ...w.estimate, plan: 'pro' }) });
  }
  return out;
}

/** What a weak recommendation rests on and what it would take, said plainly. */
export function weakFit(t: Template, clientName: string) {
  return {
    assumption: `Assumes ${clientName} has this problem: ${t.problem.charAt(0).toLowerCase() + t.problem.slice(1)}`,
    limits: t.limitations.slice(0, 2),
    customization: t.prerequisites.slice(0, 2),
  };
}
