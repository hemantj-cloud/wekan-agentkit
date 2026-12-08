/**
 * v18 rules the current screens still use, kept under their own names so the v34 names in the other modules stay canonical.
 * Each one is replaced by a v34 rule in a later milestone and deleted then:
 * - the adaptive one-to-three-question intake (`nextQuestion`, `questionAt`, `answerAt`, `feedback`): M35 (v34 asks one
 *   question in onboarding, `effortQuestion`, and the rest in Discovery, `discoveryQuestions`);
 * - `saveDraftToWork`, `startBuilding`: M33/M35 (v34's `saveDraft` and `createProject` make one project per solution);
 * - `demoClientForV18`: M35 (v34's insurance desk answers with enquiry, options and policy widgets, which the v18 chat
 *   can't draw; M35 ports v34's widgets);
 * - `workStageFor`, `workNextStep`, `workStageLabel`, `priority`: M33/M38 (v34's `stageFor` and `nextStep` need a recorded
 *   Build, which the v18 solution screens never record; `projectNext` replaces them per project).
 */
import { templateById, type Template } from './catalogue';
import type { DemoClient } from './conversation';
import { kindOf, rank, type ClientFacts, type Match } from './discovery';
import { answerEvidence, audience, confirmations, effortOptions, priors, type Answers, type Option, type Question } from './intake';
import {
  capabilitiesFor, demoClientFor, deployable, estimateFor, fingerprint, health, latestRelease, liveRelease, previewed, stageOf, stages, startWork, upsertClient, verified,
  type Client, type Draft, type Progress, type Stage, type Work, type Workspace,
} from './model';
import type { Estimate } from './pricing';

/* ---------- Intake: one to three questions, one at a time (v18 onboarding, until M35) ---------- */

const unsure: Option = { id: 'unsure', label: 'Not sure', hint: 'We’ll keep options open', unsure: true };

function build(id: string, facts: ClientFacts, prior: Answers): Question | undefined {
  const name = facts.name || 'your client';
  const ranked = rank({ ...facts, extra: answerEvidence(facts, prior) });
  if (id === 'effort') {
    const kind = kindOf(facts);
    const score = (o: Option) => Object.keys(o.boost ?? {}).reduce((s, t) => s + (ranked.find(m => m.template.id === t)?.score ?? 0), 0);
    const options = effortOptions
      .filter(o => !o.kinds || o.kinds.includes(kind) || ranked.find(m => m.template.id === 'shopify')!.score >= 4)
      .sort((a, b) => score(b) - score(a) || (priors[kind].indexOf(a.id) + 1 || 9) - (priors[kind].indexOf(b.id) + 1 || 9))
      .slice(0, 5)
      .map(({ kinds: _k, ...o }) => o);
    const lead = facts.site?.status === 'read' ? `We’ve got a good understanding of ${name}. A few quick answers will help us find the right opportunities.` : `We couldn’t read ${name}’s website, so a few quick answers will help us find the right opportunities.`;
    return { id, lead, prompt: `Where do you think ${name}’s team spends the most unnecessary manual effort?`, options: [...options, unsure], custom: true };
  }
  if (id === 'audience') return { id, ...audience, options: [...audience.options.filter(o => !o.unsure), unsure], lead: 'No problem. This narrows it down just as well.', prompt: `Who would use an AI assistant at ${name} day to day?` };
  const template = id.startsWith('confirm-') ? id.slice(8) : '';
  const make = confirmations[template];
  if (!make) return undefined;
  const why = ranked.find(m => m.template.id === template)?.reasons.find(r => r.source === 'site');
  const lead = why ? `We noticed ${name} ${why.label.charAt(0).toLowerCase() + why.label.slice(1)}. One quick check.` : `One quick check before we show you what fits ${name}.`;
  // The v18 flow is single-answer: one option per question, `Not sure` included.
  const q = make(name, kindOf(facts));
  return { id, lead, ...q, multi: undefined, options: [...q.options.filter(o => !o.unsure), unsure] };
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

/* ---------- Saving and starting solutions (v18 work records, until M33/M35) ---------- */

/** Saves a finished v18 onboarding draft as one solution for the client, opened at Build. Returns the path to open next. */
export function saveDraftToWork(state: Workspace, d: Draft) {
  const client = upsertClient(state, { ...d.client, id: '' });
  const t = templateById(d.templateId);
  if (!t) return 'clients/' + client.id;
  const work = startWork(state, client.id, t, d.estimates[t.id] ?? estimateFor(t, d.client, state.agency, state.settings));
  work.config.capabilities = d.caps[t.id] ?? capabilitiesFor(t, d.client);
  if (d.progress[t.id]) work.progress = d.progress[t.id];
  if (d.problems?.[t.id]) work.problem = d.problems[t.id];
  work.stage = 'build';
  return 'solutions/' + work.id + '/build?welcome';
}

/**
 * Starts a solution for a client and opens it at Build, carrying what the founder chose on the opportunity page.
 * Reopens the existing one for the same client and template unchanged. Connections and approvals start empty: nothing is pre-filled.
 */
export function startBuilding(state: Workspace, clientId: string, t: Template, chosen: { estimate?: Estimate; capabilities?: string[]; progress?: Progress; problem?: string } = {}) {
  const existing = state.work.find(w => w.clientId === clientId && w.templateId === t.id);
  if (existing) return { work: existing, created: false };
  const client = state.clients.find(c => c.id === clientId);
  if (!client) return undefined;
  const work = startWork(state, clientId, t, chosen.estimate ?? estimateFor(t, client, state.agency, state.settings));
  work.config.capabilities = chosen.capabilities ?? capabilitiesFor(t, client);
  if (chosen.progress) work.progress = chosen.progress;
  if (chosen.problem?.trim()) work.problem = chosen.problem.trim();
  work.stage = 'build';
  return { work, created: true };
}

/* ---------- The seven-stage solution stepper (v18 screens, until M33/M38) ---------- */

/** v18's names for the stepper. v34's `stageLabel` says Review and Manage, which belong to its four-stage project. */
export const workStageLabel: Record<Stage, string> = { earnings: 'Economics', build: 'Build', test: 'Test', preview: 'Preview', deploy: 'Deploy', verify: 'Verify', maintain: 'Maintain' };

/** The stage a v18 solution link should open. */
export const workStageFor = (w: Work): Stage => {
  const h = health(w).state;
  if (h !== 'none') return verified(liveRelease(w)) || h !== 'ok' ? 'maintain' : 'verify';
  const l = latestRelease(w);
  if (l && (l.status === 'failed' || l.status === 'deploying')) return 'deploy';
  const s = stageOf(w);
  return s === 'maintain' || s === 'verify' ? 'deploy' : s;
};

/** The next action for a v18 solution, in words. */
export function workNextStep(w: Work) {
  const h = health(w);
  if (h.state === 'attention') return 'Resolve the open incident';
  if (h.state === 'usage') return 'Review pricing for higher usage';
  const live = liveRelease(w);
  if (h.state === 'ok' && !verified(live)) return 'Verify the deployment';
  if (h.state === 'ok') return fingerprint(w) !== live?.fingerprint ? 'Deploy your draft changes' : 'Running smoothly';
  const latest = latestRelease(w);
  if (latest?.status === 'failed' || latest?.status === 'deploying') return 'Resume the deployment';
  if (deployable(w)) return previewed(w) ? 'Deploy the solution' : 'Preview the solution';
  if (w.tests) return 'Fix failing tests';
  if (stageOf(w) === 'build' || stageOf(w) === 'test') return 'Finish configuration and run tests';
  return 'Confirm pricing and start building';
}

/** Ordering for Home: incidents first, then usage, failed deploys, and work furthest from live. 9 means running smoothly. */
export const priority = (w: Work) => {
  const h = health(w).state;
  if (h === 'attention') return 0;
  if (h === 'usage') return 1;
  const l = latestRelease(w);
  if (l && (l.status === 'failed' || l.status === 'deploying')) return 2;
  if (h === 'ok') return verified(liveRelease(w)) ? 9 : 3;
  // Not deployed: 4 ≤ priority < 5, closer to live first. (The prototype's 4 + (7 − index) reached 9 and above, which hid build/economics work from Home.)
  return 4 + (stages.length - 1 - stages.indexOf(stageOf(w))) / stages.length;
};

/* ---------- The sales demo on the v18 screens (until M35) ---------- */

/**
 * The demo client for the v18 chat. v34 recognises insurers and runs its insurance desk for them, whose structured enquiry,
 * cover options and policy cards the v18 chat has no widgets for; until M35 ports those widgets, insurers get the general
 * scripts, as they did in v18.
 */
export const demoClientForV18 = (c: Client): DemoClient => {
  const d = demoClientFor(c);
  return d.kind === 'insurance' ? { ...d, kind: 'general' } : d;
};
