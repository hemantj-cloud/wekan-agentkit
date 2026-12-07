import { defaultCapabilities, enabledCapabilities, suggestedCapabilities, requiredIntegrations, templateById, type Template } from './catalogue';
import { discover, rank, hostOf, kindOf, type SiteRead } from './discovery';
import { defaultEstimate, type Builder, type Estimate, type ModelId } from './pricing';
import type { DemoClient } from './conversation';
import { answerEvidence, valueOverrides, type Answers } from './intake';
import type { Trace } from './conversation';
import { exercised, runScenarios, suiteContext } from './suite';

export type AgencyFocus = 'web' | 'marketing' | 'ecommerce' | 'software' | 'automation';
export type Developers = 'yes' | 'some' | 'no';
export type Agency = { focus?: AgencyFocus; developers?: Developers };

export type ClientFile = { name: string; size: number; type: string; text?: string };
export type Client = { id: string; name: string; website: string; told: string[]; note: string; site?: SiteRead; createdAt: string; origin?: 'imported'; answers?: Answers; files?: ClientFile[];
  /** Extra context links the agency added. Stored as given; never fetched. */
  links?: string[] };

export type Connection = 'none' | 'sandbox' | 'unavailable';
export type Config = {
  capabilities: string[];
  assistantName: string;
  contact: string;
  approval: boolean;
  dataAccess: boolean;
  connections: Record<string, Connection>;
};
export type Stage = 'earnings' | 'build' | 'test' | 'preview' | 'deploy' | 'verify' | 'maintain';
export type Env = 'development' | 'staging' | 'production';
export type TestResult = { id: string; group: string; name: string; expected: string; actual: string; passed: boolean; critical: boolean; why: string; fix?: string; trace?: Trace };
export type Check = { name: string; passed: boolean; actual: string };
export type TestRun = { fingerprint: string; at: string; results: TestResult[] };
export type ReleaseStatus = 'deploying' | 'failed' | 'live' | 'superseded';
export type Release = { version: number; fingerprint: string; config: Config; model: ModelId; status: ReleaseStatus; step: number; failedStep?: number; startedAt: string; finishedAt?: string; env?: Env; verification?: { at: string; results: Check[] } };
export type UsageRecord = { period: string; units: number; errors: number; availability: number };
export type Incident = { id: string; title: string; detail: string; integration?: string; opened: string; reconnected?: boolean; resolved?: string };
export type LogEntry = { at: string; text: string };
export type Work = {
  id: string; clientId: string; templateId: string; createdAt: string; updatedAt: string; stage: Stage;
  config: Config; estimate: Estimate; tests?: TestRun; releases: Release[];
  usage?: UsageRecord[]; incidents?: Incident[]; log?: LogEntry[]; progress?: Progress;
  /** Fingerprint of the configuration last experienced in the pre-deployment preview. */
  previewed?: string;
  /** The agency’s own wording of the problem, when they refined it. */
  problem?: string;
};
export type DraftStage = 'client' | 'reading' | 'questions' | 'extra' | 'opportunities' | 'preview' | 'economics' | 'save';
export type Section = 'problem' | 'how' | 'try' | 'understand' | 'ask';
export type Progress = { viewed: Section[]; done: Section[]; opened?: string[]; interactions?: number };
export type Draft = {
  stage: DraftStage; client: Client; templateId: string; startedAt: string; updatedAt: string;
  /** Index of the intake question on screen. */
  qStep: number;
  estimates: Record<string, Estimate>; caps: Record<string, string[]>; progress: Record<string, Progress>;
  /** Time measured while the tab was visible and in use. */
  activeMs: number; firstValueMs?: number; economicsSeen?: boolean;
  /** The agency’s refined problem statement per template. */
  problems?: Record<string, string>;
  /** The opportunities assembling transition has played. */
  assembled?: boolean;
};
export type Account = { method: 'google'; name: string; email?: string; owner?: string; at: string };
export type Expense = { id: string; clientId: string; workId?: string; label: string; amount: number; kind: 'one-time' | 'monthly'; at: string };
export type Workspace = { version: 1; name: string; agency: Agency; clients: Client[]; work: Work[]; draft?: Draft;
  /** A client being added from the workspace, using the onboarding journey without registration. */
  intake?: Draft; ready?: boolean; account?: Account; expenses?: Expense[] };

export const stages: Stage[] = ['earnings', 'build', 'test', 'preview', 'deploy', 'verify', 'maintain'];
export const stageLabel: Record<Stage, string> = { earnings: 'Economics', build: 'Build', test: 'Test', preview: 'Preview', deploy: 'Deploy', verify: 'Verify', maintain: 'Maintain' };
export const envs: Env[] = ['development', 'staging', 'production'];
export const envLabel: Record<Env, string> = { development: 'Development', staging: 'Staging', production: 'Production' };
export const envOf = (r: Release): Env => r.env ?? 'production';
/** Earlier builds stored an “explore” stage; it now opens Economics. */
export const stageOf = (w: Work): Stage => stages.includes(w.stage) ? w.stage : 'earnings';
export const deploySteps = ['Package the configuration', 'Provision hosting', 'Apply connections and secrets', 'Post-deployment health check'];

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

export const blankClient = (): Client => ({ id: '', name: '', website: '', told: [], note: '', createdAt: now() });
export const blankDraft = (): Draft => ({ stage: 'client', client: blankClient(), templateId: '', startedAt: now(), updatedAt: now(), qStep: 0, estimates: {}, caps: {}, progress: {}, activeMs: 0 });

export const draftStages: DraftStage[] = ['client', 'reading', 'questions', 'extra', 'opportunities', 'preview', 'economics', 'save'];
/** Fills any missing fields of a stored draft with blank defaults. */
export function normalizeDraft(d: Partial<Draft>): Draft {
  const out: Draft = { ...blankDraft(), ...d, client: { ...blankClient(), ...d.client } };
  if (!draftStages.includes(out.stage)) out.stage = 'client';
  return out;
}
export const emptyWorkspace = (): Workspace => ({ version: 1, name: 'My agency', agency: {}, clients: [], work: [] });

export const builderFor = (agency: Agency): Builder => agency.developers === 'no' ? 'implementation' : agency.developers === 'some' ? 'consultation' : 'team';

export function defaultConfig(t: Template, client?: Client): Config {
  return {
    capabilities: client ? capabilitiesFor(t, client) : defaultCapabilities(t), assistantName: client?.name ? client.name + ' assistant' : 'Assistant',
    contact: '', approval: true, dataAccess: false, connections: {},
  };
}

export function clientFacts(c: Client) {
  return { name: c.name, website: c.website, site: c.site, told: c.told, note: c.note, files: c.files, extra: answerEvidence(c, c.answers) };
}
export const baseFacts = (c: Client) => ({ ...clientFacts(c), extra: [] });

/** Starting estimate for a client, using value assumptions their answers imply. */
export function estimateFor(t: Template, c: Client, agency: Agency): Estimate {
  const e = defaultEstimate(t, builderFor(agency));
  return { ...e, value: { ...e.value, ...valueOverrides(c.answers, t.id) } };
}
export const matchesFor = (c: Client) => discover(clientFacts(c));
export const clientKind = (c: Client) => kindOf(clientFacts(c));
/** Starting capabilities for a client: the defaults plus extensions suggested for their kind of business. */
export const capabilitiesFor = (t: Template, c: Client) => suggestedCapabilities(t, clientKind(c));

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The same client is the same website (host) and the same name, case-insensitive. Branches on one website are separate clients (D15). */
export function findClient(state: Pick<Workspace, 'clients'>, input: { name: string; website: string }) {
  const host = hostOf(input.website);
  return state.clients.find(c => hostOf(c.website) === host && sameName(c.name, input.name));
}

/** Other clients on the same website with a different name (e.g. another branch), for a non-blocking hint. */
export function sameSiteClients(state: Pick<Workspace, 'clients'>, input: { name: string; website: string }) {
  const host = hostOf(input.website);
  return host ? state.clients.filter(c => hostOf(c.website) === host && !sameName(c.name, input.name)) : [];
}

/** Adds a client or updates the one with the same website and name. Never creates a duplicate; never renames another client. */
export function upsertClient(state: Workspace, input: Client) {
  const existing = state.clients.find(c => c.id && c.id === input.id) ?? findClient(state, input);
  const client: Client = { ...existing, ...input, id: existing?.id || input.id || id(), name: input.name.trim(), website: input.website.trim(), createdAt: existing?.createdAt ?? input.createdAt ?? now() };
  state.clients = existing ? state.clients.map(c => c.id === existing.id ? client : c) : [...state.clients, client];
  return client;
}

/** One solution per client and template. Repeating the action reopens the existing one. */
export function startWork(state: Workspace, clientId: string, t: Template, estimate?: Estimate) {
  const existing = state.work.find(w => w.clientId === clientId && w.templateId === t.id);
  if (existing) return existing;
  const client = state.clients.find(c => c.id === clientId);
  const work: Work = {
    id: id(), clientId, templateId: t.id, createdAt: now(), updatedAt: now(), stage: 'earnings',
    config: defaultConfig(t, client), estimate: estimate ?? defaultEstimate(t, builderFor(state.agency)), releases: [],
  };
  state.work = [...state.work, work];
  return work;
}

/** Saves a finished draft: the client, and the chosen solution with everything configured on the way. Returns the path to open next. */
export function saveDraft(state: Workspace, d: Draft) {
  const client = upsertClient(state, { ...d.client, id: '' });
  const t = templateById(d.templateId);
  if (!t) return 'clients/' + client.id;
  const work = startWork(state, client.id, t, d.estimates[t.id] ?? estimateFor(t, d.client, state.agency));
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
  const work = startWork(state, clientId, t, chosen.estimate ?? estimateFor(t, client, state.agency));
  work.config.capabilities = chosen.capabilities ?? capabilitiesFor(t, client);
  if (chosen.progress) work.progress = chosen.progress;
  if (chosen.problem?.trim()) work.problem = chosen.problem.trim();
  work.stage = 'build';
  return { work, created: true };
}

export function removeWork(state: Workspace, workId: string) {
  const w = state.work.find(item => item.id === workId);
  if (!w || liveRelease(w)) return false;
  state.work = state.work.filter(item => item.id !== workId);
  return true;
}

export function fingerprint(w: Work) {
  const c = w.config;
  const t = templateById(w.templateId);
  const caps = t ? enabledCapabilities(t, c.capabilities).map(x => x.id).sort() : [...c.capabilities].sort();
  const needed = t ? requiredIntegrations(t, c.capabilities).map(i => [i.id, c.connections[i.id] ?? 'none']) : [];
  return JSON.stringify([w.templateId, caps, c.assistantName.trim(), c.contact.trim().toLowerCase(), c.approval, c.dataAccess, needed, w.estimate.model]);
}

const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export function runTests(w: Work, t: Template): TestResult[] {
  const c = w.config;
  const caps = enabledCapabilities(t, c.capabilities);
  const conn = (needs?: string) => needs ? c.connections[needs] ?? 'none' : 'sandbox';
  const integrationName = (needs?: string) => t.integrations.find(i => i.id === needs)?.name ?? '';
  const results: TestResult[] = [];
  const ctx = suiteContext(t, c.capabilities, c.assistantName, c.approval);
  const seen = exercised(ctx);
  const scenarios = runScenarios(ctx);
  const journey = scenarios.find(x => x.id === 'scenario-journey')!;
  results.push({ id: journey.id, group: 'Functional', name: journey.name, expected: journey.expected, actual: journey.actual, passed: journey.passed, critical: true, trace: journey.trace, why: 'This is the conversation the client’s customers will have.', fix: journey.passed ? undefined : 'Run tests again' });
  caps.forEach(cap => {
    const state = conn(cap.needs);
    results.push({
      id: 'journey-' + cap.id, group: 'Functional', name: cap.name, expected: cap.test, critical: true, trace: seen.get(cap.id),
      passed: state === 'sandbox',
      actual: state === 'sandbox' ? (seen.has(cap.id) ? 'Ran in the sample conversation and behaved as expected.' : 'Configured; not reached by the guided conversation.')
        : state === 'unavailable' ? integrationName(cap.needs) + ' isn’t available for this client, so this step can’t run.'
        : 'Waiting for a sandbox connection to ' + integrationName(cap.needs) + '.',
      why: 'Customers will hit this step in normal use.',
      fix: state === 'none' ? 'Connect ' + integrationName(cap.needs) : state === 'unavailable' ? 'Remove ' + cap.name + ' or pick another system' : undefined,
    });
  });
  for (const x of scenarios.filter(x => x.id !== 'scenario-journey')) results.push({ id: x.id, group: 'Edge cases', name: x.name, expected: x.expected, actual: x.actual, passed: x.passed, critical: true, trace: x.trace, why: 'Real customers send unclear messages, change their minds and hit outages.' });
  for (const i of requiredIntegrations(t, c.capabilities)) {
    const state = conn(i.id);
    results.push({
      id: 'integration-' + i.id, group: 'Integrations', name: i.name, expected: 'Connected in the sandbox with only this access: ' + i.scope.toLowerCase() + '.', critical: true,
      passed: state === 'sandbox',
      actual: state === 'sandbox' ? 'Sandbox connection responded with the expected scope.' : state === 'unavailable' ? 'Marked as not available for this client.' : 'Not connected yet.',
      why: 'Every capability that depends on this system will fail without it.',
      fix: state === 'sandbox' ? undefined : 'Connect ' + i.name,
    });
  }
  results.push({
    id: 'permissions', group: 'Permissions', name: 'Client approved data access', critical: true,
    expected: 'The client has approved the access listed for each connection.', passed: c.dataAccess,
    actual: c.dataAccess ? 'Approval recorded by your agency.' : 'No approval recorded.',
    why: 'Connecting client systems without written approval puts the relationship and their data at risk.', fix: c.dataAccess ? undefined : 'Record client approval',
  });
  results.push({
    id: 'failure', group: 'Permissions', name: 'Escalation when something goes wrong', critical: true,
    expected: 'Errors and requests the assistant can’t handle reach a named person.', passed: validEmail(c.contact),
    actual: validEmail(c.contact) ? 'A simulated failure was routed to ' + c.contact.trim() + '.' : 'No valid escalation email.',
    why: 'Without an owner, failures go unnoticed until the client complains.', fix: validEmail(c.contact) ? undefined : 'Add an escalation email',
  });
  if (caps.some(x => x.consequential)) {
    results.push({
      id: 'approval', group: 'Permissions', name: 'Approval before consequential actions', critical: true,
      expected: 'Bookings, sends, record changes and executed actions wait for a person to confirm.', passed: c.approval,
      actual: c.approval ? 'An unconfirmed action was held until approved.' : 'Actions run without confirmation.',
      why: 'An unconfirmed action can book, send or change something the client can’t undo.', fix: c.approval ? undefined : 'Turn approval back on',
    });
  }
  return results;
}

/** ChatGPT apps are reviewed by OpenAI after deployment; that can't be tested locally. */
export const needsAppReview = (t: Template, caps: string[]) => t.id === 'shopify' || caps.includes('chatgpt');

export const blocking = (results: TestResult[]) => results.filter(r => r.critical && !r.passed);
export const currentTests = (w: Work) => w.tests && w.tests.fingerprint === fingerprint(w) ? w.tests : undefined;
export const deployable = (w: Work) => { const tests = currentTests(w); return Boolean(tests && blocking(tests.results).length === 0); };
/** The release running in an environment. Billing, health and maintenance use Production only. */
export const liveRelease = (w: Work, env: Env = 'production') => [...w.releases].reverse().find(r => r.status === 'live' && envOf(r) === env);
export const latestRelease = (w: Work, env?: Env) => [...w.releases].reverse().find(r => !env || envOf(r) === env);
export const verified = (r?: Release) => Boolean(r?.verification && r.verification.results.every(x => x.passed));
export const previewed = (w: Work) => w.previewed === fingerprint(w);

export function recordTests(w: Work, t: Template) {
  w.tests = { fingerprint: fingerprint(w), at: now(), results: runTests(w, t) };
  log(w, 'Ran tests: ' + (blocking(w.tests.results).length ? blocking(w.tests.results).length + ' blocking issue(s).' : 'ready to deploy.'));
}

export function log(w: Work, text: string) {
  w.log = [...(w.log ?? []), { at: now(), text }].slice(-40);
  w.updatedAt = now();
}

/** Starts a deployment, or resumes the failed or interrupted one for the same configuration. Returns undefined when nothing should start. */
export function beginDeploy(w: Work, env: Env = 'production') {
  if (!deployable(w)) return undefined;
  const fp = fingerprint(w);
  const latest = latestRelease(w, env);
  if (latest && latest.fingerprint === fp && latest.status === 'live') return undefined;
  if (latest && latest.fingerprint === fp && (latest.status === 'failed' || latest.status === 'deploying')) {
    latest.status = 'deploying';
    latest.step = latest.failedStep ?? latest.step;
    delete latest.failedStep;
    log(w, 'Resumed deployment of version ' + latest.version + ' at “' + deploySteps[latest.step] + '”.');
    return latest;
  }
  if (latest && (latest.status === 'deploying' || latest.status === 'failed')) latest.status = 'superseded';
  const version = Math.max(0, ...w.releases.map(r => r.version)) + 1;
  const release: Release = { version, fingerprint: fp, config: structuredClone(w.config), model: w.estimate.model, status: 'deploying', step: 0, startedAt: now(), env };
  w.releases = [...w.releases, release];
  log(w, 'Started deploying version ' + version + ' to ' + envLabel[env] + '.');
  return release;
}

export function advanceDeploy(w: Work, version: number, fail: boolean) {
  const release = w.releases.find(r => r.version === version);
  if (!release || release.status !== 'deploying') return;
  if (fail) {
    release.status = 'failed';
    release.failedStep = release.step;
    log(w, 'Version ' + version + ' failed at “' + deploySteps[release.step] + '”. Configuration kept.');
    return;
  }
  release.step += 1;
  if (release.step >= deploySteps.length) {
    for (const r of w.releases) if (r.status === 'live' && r.version !== version && envOf(r) === envOf(release)) r.status = 'superseded';
    release.status = 'live';
    release.finishedAt = now();
    w.stage = 'verify';
    log(w, 'Version ' + version + ' passed its health check and is live on ' + envLabel[envOf(release)] + ' in simulation.');
  }
}

/** Checks the deployed configuration itself, not the draft. */
export function verifyRelease(w: Work, t: Template, release: Release) {
  const c = release.config;
  const journey = runScenarios(suiteContext(t, c.capabilities, c.assistantName, c.approval)).find(x => x.id === 'scenario-journey')!;
  const needed = requiredIntegrations(t, c.capabilities);
  const results: Check[] = [
    { name: 'Health check', passed: release.status === 'live', actual: release.status === 'live' ? 'Passed as the last deployment step.' : 'The release isn’t live.' },
    { name: 'Matches the tested configuration', passed: w.tests?.fingerprint === release.fingerprint, actual: w.tests?.fingerprint === release.fingerprint ? 'The deployed configuration is the one that passed its tests.' : 'The deployed configuration differs from the last test run.' },
    { name: 'Customer journey on the deployed version', passed: journey.passed, actual: journey.actual },
    { name: 'Connections', passed: needed.every(i => c.connections[i.id] === 'sandbox'), actual: needed.length ? needed.map(i => i.name + ': ' + (c.connections[i.id] === 'sandbox' ? 'sandbox responding' : 'not connected')).join(' · ') : 'No external connections needed.' },
    { name: 'Escalation route', passed: validEmail(c.contact), actual: validEmail(c.contact) ? 'Failures reach ' + c.contact.trim() + '.' : 'No valid escalation email.' },
  ];
  release.verification = { at: now(), results };
  log(w, 'Verified version ' + release.version + ' on ' + envLabel[envOf(release)] + ': ' + (verified(release) ? 'all checks passed.' : results.filter(x => !x.passed).length + ' check(s) failed.'));
  return release.verification;
}

export function health(w: Work) {
  const live = liveRelease(w);
  if (!live) return { state: 'none' as const, label: 'Not deployed' };
  if ((w.incidents ?? []).some(i => !i.resolved)) return { state: 'attention' as const, label: 'Needs attention' };
  const current = w.usage?.at(-1);
  if (current && current.units > w.estimate.volume * 1.25) return { state: 'usage' as const, label: 'Usage above estimate' };
  return { state: 'ok' as const, label: 'Operational' };
}

export function nextStep(w: Work) {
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

export const clientName = (state: Workspace, clientId: string) => state.clients.find(c => c.id === clientId)?.name ?? 'Client';
export const isDraftEmpty = (d?: Draft) => !d || (d.stage === 'client' && !d.client.name.trim() && !d.client.website.trim());
export const capabilityList = (t: Template, ids: string[]) => enabledCapabilities(t, ids);

export function demoClientFor(c: Client): DemoClient {
  return { name: c.name || 'Your client', host: hostOf(c.website), kind: clientKind(c), products: c.site?.products, productSource: c.site?.productSource };
}

/** All seven templates ranked for a client; only those with enough evidence count as recommended. */
export function rankedFor(c: Client) {
  const all = rank(clientFacts(c));
  return { all, recommended: all.filter(m => m.score >= 3 || (m.score >= 2 && m.reasons.length > 0)) };
}

/** The options shown for a client: the recommended ones, or the three closest fits when nothing is recommended. */
export function optionsFor(c: Client) {
  const { all, recommended } = rankedFor(c);
  return { options: recommended.length ? recommended : all.slice(0, 3), strong: recommended.length > 0 };
}

/** A measured duration in words, e.g. “2 minutes 14 seconds”. */
export function formatDuration(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return s + ' second' + (s === 1 ? '' : 's');
  const m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) { const h = Math.floor(m / 60), mm = m % 60; return h + ' hour' + (h === 1 ? '' : 's') + (mm ? ' ' + mm + ' minute' + (mm === 1 ? '' : 's') : ''); }
  return m + ' minute' + (m === 1 ? '' : 's') + (r ? ' ' + r + ' second' + (r === 1 ? '' : 's') : '');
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
/** The stage a solution link should open. */
export const stageFor = (w: Work): Stage => {
  const h = health(w).state;
  if (h !== 'none') return verified(liveRelease(w)) || h !== 'ok' ? 'maintain' : 'verify';
  const l = latestRelease(w);
  if (l && (l.status === 'failed' || l.status === 'deploying')) return 'deploy';
  const s = stageOf(w);
  return s === 'maintain' || s === 'verify' ? 'deploy' : s;
};
