import { compatible, customConnectorHours, defaultCapabilities, enabledCapabilities, framingFor, knownSystems, ruleText, rulesFor, ruleValues, suggestedCapabilities, requiredIntegrations, templateById, type Integration, type Template } from './catalogue';
import { discover, evidenceOverlaps, findingsFor, rank, hostOf, kindLabel, kindOf, type Kind, type SiteFinding, type SiteRead } from './discovery';
import { defaultEstimate, economics, type Builder, type Estimate, type ModelId } from './pricing';
import type { DemoClient } from './conversation';
import { sandboxChecks } from './sandbox';
import { answerEvidence, openQuestions, splitAnswer, valueOverrides, wantsPossibilities, type Answers } from './intake';
import type { Trace } from './conversation';
import { exercised, runScenarios, suiteContext } from './suite';
import type { IdeaCopy, Point } from './landing';

export type AgencyFocus = 'web' | 'marketing' | 'ecommerce' | 'software' | 'automation';
export type Developers = 'yes' | 'some' | 'no';
export type Agency = { focus?: AgencyFocus; developers?: Developers };

export const intakeLimits = { files: 10, links: 5, fileBytes: 5_000_000, characters: 200_000, section: 8000 } as const;
export type ClientFile = { name: string; size: number; type: string; text?: string };
export type Client = { id: string; name: string; website: string; told: string[]; note: string; site?: SiteRead; createdAt: string; origin?: 'imported'; answers?: Answers; files?: ClientFile[];
  /** The fixed, fictional, labelled sample business (Path B, Q-V4). Defined on the server, never saved as a client. */
  sample?: boolean;
  /** Extra context links the agency added. Older links may have no saved page text. */
  links?: string[];
  linkPages?: { url: string; text: string }[];
  /** Findings as the agency corrected them. When set, they replace what the read found. */
  findings?: SiteFinding[];
  contextFindings?: SiteFinding[];
  /** The agency changed the name inferred from the website. */
  nameEdited?: boolean;
  /** What we understand about the client, written from the findings (`key` is `findingsKey` of the findings they came from). */
  points?: { key: string; items: Point[]; by: 'ai' | 'rules' };
  /** Each idea's landing copy, written for this client; `key` is the findings key it was written from. */
  ideas?: Record<string, { key: string; copy: IdeaCopy; by: 'ai' | 'rules' }> };

/** none: not set up; requested: the agency asked the client for access and is waiting; sandbox: connected (simulated); unavailable: the client has no such system. */
export type Connection = 'none' | 'requested' | 'sandbox' | 'unavailable';
export type Config = {
  capabilities: string[];
  assistantName: string;
  contact: string;
  approval: boolean;
  dataAccess: boolean;
  connections: Record<string, Connection>;
  /** Business rule values; absent rules use the template defaults. */
  rules?: Record<string, number>;
  /** The client's system for each integration, as named by the agency. */
  systems?: Record<string, string>;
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
  /** The project this solution is a component of. */
  projectId?: string;
  /** Set by “Update solution”: a new draft version is being prepared while the live one keeps running. */
  updating?: { at: string; from: number };
  /** The last build of this configuration: a deterministic assembly and validation, never a claim that code shipped. */
  build?: BuildRun;
  /** Custom connectors someone has recorded as built, by integration: by the agency's developer or with implementation assistance. */
  customBuilt?: Record<string, 'developer' | 'assistance'>;
  /** Who approved the tested build for deployment, and when. */
  reviewNote?: string;
};
export type BuildStep = { id: string; name: string; status: 'done' | 'failed' | 'blocked'; detail: string; fix?: 'setup' | 'scope' | 'custom' };
export type DeliveryPath = 'automated' | 'assisted' | 'custom';
export type BuildRun = { fingerprint: string; at: string; ok: boolean; path: DeliveryPath; steps: BuildStep[] };
/** A playground's saved state, tied to the configuration it was produced with. */
export type Sandbox = { key: string; data: unknown };
/** v34's onboarding: client → reading → extra (understanding) → opportunities → save. Stored v18 stages map forward (`legacyStages`). */
export type DraftStage = 'client' | 'reading' | 'extra' | 'opportunities' | 'save';
export type Section = 'problem' | 'how' | 'try' | 'understand' | 'ask';
export type Progress = { viewed: Section[]; done: Section[]; opened?: string[]; interactions?: number };
export type Draft = {
  /** Separate from corrected website findings so replacing a document removes its old summary. */
  contextFindings?: SiteFinding[];
  stage: DraftStage; client: Client; templateId: string; startedAt: string; updatedAt: string;
  /** Index of the intake question on screen. */
  qStep: number;
  estimates: Record<string, Estimate>; caps: Record<string, string[]>; progress: Record<string, Progress>;
  /** Capabilities switched on by accepting an AI suggestion, per template (shown as such while on). */
  aiCaps?: Record<string, string[]>;
  /** Time measured while the tab was visible and in use. */
  activeMs: number; firstValueMs?: number; economicsSeen?: boolean;
  /** The agency’s refined problem statement per template. */
  problems?: Record<string, string>;
  /** The opportunities assembling transition has played. */
  assembled?: boolean;
  /** Opportunities chosen to keep. The one on screen is `templateId`. */
  selected?: string[];
  /** Playground work per opportunity, so switching and coming back keeps it. */
  playground?: Record<string, Sandbox>;
  /** The playground's first successful sandbox run, measured from the start of onboarding. */
  firstRunMs?: number;
};

/** The route segments a project page lives under. The six stages the agency sees (`navStages` in stages.ts) sit on these. */
export type Phase = 'idea' | 'discover' | 'sell' | 'deliver' | 'live';
export type Requirement = { id: string; text: string; kind: 'requirement' | 'constraint'; source: 'agency' | 'answer' | 'note' | 'file'; sourceName?: string; confirmed: boolean;
  /** The model wrote this sentence (an accepted suggestion). Shown wherever the sentence is. */
  by?: 'ai' };
export type Agreement = { at: string; scope: string; components: { templateId: string; name: string; capabilities: string[] }[]; setup: number; monthly: number; carried?: boolean;
  /** The proposal version the client approved. Absent for records carried from before proposals. */
  proposal?: number };
export type Decision = 'awaiting' | 'changes' | 'approved' | 'partial' | 'declined' | 'postponed';
export type AssetId = 'video' | 'demo' | 'brief' | 'estimate';
export type ProposalItem = { workId: string; templateId: string; name: string; capabilities: string[]; setup: number; monthly: number };
/** One version of what the client is asked to approve. Every version is kept; the four sales assets are generated from it. */
export type Proposal = {
  version: number; at: string; scope: string; items: ProposalItem[]; setup: number; monthly: number; validDays: number;
  /** The client-facing opening paragraph, written or edited by the agency. */
  intro: string;
  /** The solution brief exactly as generated for this version. */
  brief: string;
  /** What each asset was generated from, so a revision regenerates only the assets whose inputs changed. */
  keys: Record<AssetId, string>;
  sharedAt?: string;
  decision?: { status: Decision; at: string; note?: string; evidence?: string; followUp?: string; approvedItems?: string[] };
  /** Set when this version records a partial approval of an earlier one. */
  basis?: number;
};
export type ChangeEntry = { id: string; at: string; workId: string; text: string; before: Config; undone?: boolean };
/** A body of work for one client: one or more compatible templates, taken from discovery to operation. */
export type Project = {
  id: string; clientId: string; name: string; createdAt: string; updatedAt: string;
  componentIds: string[];
  phase: Phase; step?: string; component?: string;
  /** A1: the client details were confirmed for this project. */
  clientConfirmed?: string;
  /** A2: questions the agency chose to leave for later; they carry forward as open assumptions. */
  skipped?: string[];
  /** A3 is confirmed by `problemConfirmed`; A4 by `solutionsConfirmed`; A5 by `designed`. */
  problem?: string; problemConfirmed?: string;
  solutionsConfirmed?: string;
  proposals?: Proposal[];
  /** The client-facing introduction being drafted for the next proposal version. */
  intro?: string;
  /** The opening paragraph the model wrote, as accepted. `intro` is labelled while it still equals this. */
  aiIntro?: string;
  /** Capabilities switched on by accepting an AI suggestion (shown as such while on). */
  aiCaps?: string[];
  validDays?: number;
  archived?: string;
  handover?: { to: string; at: string; note?: string };
  process?: string; requirements?: Requirement[]; answers?: Answers;
  designed?: { at: string; scope: string };
  agreement?: Agreement;
  playground?: Record<string, Sandbox>;
  changes?: ChangeEntry[];
  /** The client's requested changes being described, and the revisions already applied (see revision.ts). */
  revision?: import('./revision').RevisionDraft;
  revisions?: import('./revision').RevisionRecord[];
  /** After Confirm changes: the affected sections the agency reviews, in order, before the revised proposal is shared. */
  revisionReview?: RevisionReview;
  origin?: 'onboarding' | 'workspace' | 'template' | 'earlier';
  /** The agency finalized the idea: its own decision, nothing the client said. Scope and price are built from it. */
  starting?: { confirmed?: string };
  /** The last project page the agency was on (`phase/step`) and when, so the project and the workspace root reopen there. */
  lastRoute?: string; lastVisit?: string;
  /** When the welcome card after the first save was dismissed (shown once per project). */
  welcomed?: string;
  /** The client page shows prices (off by default). */
  sharePrices?: boolean;
};
export type Account = { method: 'google'; name: string; email?: string; owner?: string; at: string };
export type Expense = { id: string; clientId: string; workId?: string; projectId?: string; label: string; amount: number; kind: 'one-time' | 'monthly'; at: string };
/** Agency settings. Commercial defaults seed new estimates and proposals. The team list stays empty until members and roles exist (Q-V6). */
export type Settings = {
  website?: string; brandColor?: string; logoText?: string;
  rate?: number; setupMargin?: number; monthlyMargin?: number; validDays?: number;
  notify?: { approvals: boolean; failures: boolean; incidents: boolean; weekly: boolean };
  team?: { id: string; name: string; email: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[];
};
export type Workspace = { version: 1; name: string; agency: Agency; clients: Client[]; work: Work[]; projects?: Project[]; draft?: Draft; settings?: Settings;
  /** A client being added from the workspace, using the onboarding journey without registration. */
  intake?: Draft; ready?: boolean; account?: Account; expenses?: Expense[] };

export const stages: Stage[] = ['earnings', 'build', 'test', 'preview', 'deploy', 'verify', 'maintain'];
export const stageLabel: Record<Stage, string> = { earnings: 'Economics', build: 'Build', test: 'Test', preview: 'Review', deploy: 'Deploy', verify: 'Verify', maintain: 'Manage' };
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

/** v34's onboarding stages (M35). */
export const draftStages: DraftStage[] = ['client', 'reading', 'extra', 'opportunities', 'save'];
export const v34DraftStages = draftStages;
/** Where v18 stages land in v34's onboarding: stored drafts are mapped forward on read. */
export const legacyStages: Record<string, DraftStage> = { questions: 'opportunities', opportunity: 'opportunities', demo: 'opportunities', try: 'opportunities', preview: 'opportunities', earnings: 'save', economics: 'save' };
/**
 * Fills any missing fields of a stored draft with blank defaults, maps v18 stages forward and keeps only the one onboarding answer (`effort`);
 * the confirmations are asked later, in Discovery.
 */
export function normalizeDraft(d: Partial<Omit<Draft, 'stage'>> & { stage?: string; estimate?: Estimate }): Draft {
  const out = { ...blankDraft(), ...d, client: { ...blankClient(), ...d.client } } as Draft;
  out.stage = legacyStages[out.stage] ?? out.stage;
  if (!v34DraftStages.includes(out.stage)) out.stage = 'client';
  if (d.estimate && d.templateId && !out.estimates[d.templateId]) out.estimates = { ...out.estimates, [d.templateId]: d.estimate };
  delete (out as { estimate?: Estimate }).estimate;
  const effort = out.client.answers?.effort;
  if (out.client.answers && Object.keys(out.client.answers).some(k => k !== 'effort')) out.client = { ...out.client, answers: effort ? { effort } : undefined };
  return out;
}
export const normalizeDraftV34 = normalizeDraft;
export const emptyWorkspace = (): Workspace => ({ version: 1, name: 'My agency', agency: {}, clients: [], work: [], projects: [] });

export const builderFor = (agency: Agency): Builder => agency.developers === 'no' ? 'implementation' : agency.developers === 'some' ? 'consultation' : 'team';

export function defaultConfig(t: Template, client?: Client): Config {
  return {
    capabilities: client ? capabilitiesFor(t, client) : defaultCapabilities(t), assistantName: client?.name ? client.name + ' assistant' : 'Assistant',
    contact: '', approval: true, dataAccess: false, connections: {},
  };
}

export function clientDocuments(c: Client) {
  return [...(c.files ?? []), ...(c.linkPages ?? []).filter(p => c.links?.includes(p.url)).map(p => ({ name: p.url, text: p.text }))];
}

/** Only sources with readable text participate in the intake summary. */
export function intakeSources(c: Client) {
  return [
    { source: 'Your notes', text: c.note },
    ...clientDocuments(c).map(f => ({ source: f.name.slice(0, 100), text: f.text ?? '' })),
  ].filter(s => s.text.trim());
}

/** Direct excerpts remain available when a private AI call is unavailable or ungrounded. */
export function intakeExcerpts(c: Client): SiteFinding[] {
  return intakeSources(c).slice(0, 5).map(({ source, text }) => {
    const line = text.trim().split(/\n|(?<=[.!?])\s/, 1)[0].trim();
    const quote = line.slice(0, 220);
    return { source, by: source === 'Your notes' ? 'manual' : 'excerpt', icon: 'note', text: quote + (line.length > quote.length ? '…' : ''), quote };
  });
}

/** Keep corrections first, then new evidence, and leave all original findings available in the editor. */
export function intakeSummary(base: SiteFinding[], added: SiteFinding[]) {
  const corrected = (f: SiteFinding) => f.source.startsWith('Edited by you') || f.source.startsWith('Corrected by you');
  return [...base.filter(corrected), ...added, ...base.filter(f => !corrected(f))];
}

/** Match a retry against the previous automatic set, preserving agency edits and omissions. */
export function withRetry(c: Client, site: SiteRead): Client {
  if (site.summary !== 'ai' || !c.findings) return { ...c, site };
  const original = findingsFor(baseFacts(c));
  const removed = original.filter(f => !c.findings!.some(g => g.text === f.text && g.title === f.title && g.by === f.by));
  const manual = c.findings.filter(f => !original.some(g => g.text === f.text && g.title === f.title && g.by === f.by));
  const fresh = site.findings?.filter(f => !removed.some(g => evidenceOverlaps(g.quote ?? g.text, f.quote ?? f.text))) ?? [];
  return { ...c, site, findings: [...manual, ...fresh].slice(0, 6) };
}

export function clientFacts(c: Client) {
  return { name: c.name, website: c.website, site: c.site, told: c.told, note: c.note, files: clientDocuments(c), extra: answerEvidence(c, c.answers) };
}
export const baseFacts = (c: Client) => ({ ...clientFacts(c), extra: [] });

/** Starting estimate for a client, using value assumptions their answers imply. */
export function estimateFor(t: Template, c: Client, agency: Agency, settings?: Settings): Estimate {
  const e = defaultEstimate(t);
  const targets = settings?.setupMargin !== undefined || settings?.monthlyMargin !== undefined ? { setup: settings?.setupMargin ?? 50, monthly: settings?.monthlyMargin ?? 60 } : undefined;
  return { ...e, ...(settings?.rate ? { rate: settings.rate } : {}), ...(targets ? { targets } : {}), value: { ...e.value, ...valueOverrides(c.answers, t.id) } };
}
export const matchesFor = (c: Client) => discover(clientFacts(c));
export const clientKind = (c: Client) => kindOf(clientFacts(c));
/** Starting capabilities for a client: the defaults plus extensions suggested for their kind of business. */
export const capabilitiesFor = (t: Template, c: Client) => suggestedCapabilities(t, clientKind(c));

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The same client is the same website (host) and the same name, case-insensitive. Branches on one website are separate
 * clients (D15). Deliberate difference from v34, which matches by website alone (v34 plan §3b).
 */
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
    config: defaultConfig(t, client), estimate: estimate ?? defaultEstimate(t), releases: [],
  };
  state.work = [...state.work, work];
  return work;
}

/** The templates a draft keeps: the ones selected, or the one on screen when nothing is selected. */
export const keptTemplates = (d: Draft) => [...new Set([...(d.selected ?? []), ...(d.selected?.length ? [] : [d.templateId])])].filter(id => templateById(id));

/** Splits templates into projects: ones facing the same people share a project; the rest stay separate. */
export function groupCompatible(ids: string[]) {
  const groups: string[][] = [];
  for (const id of ids) {
    const t = templateById(id)!;
    const group = groups.find(g => compatible(templateById(g[0])!, t));
    if (group) group.push(id); else groups.push([id]);
  }
  return groups;
}

/** The labelled sample business behind “Try a sample client” (Path B). Its data is a demonstration and never becomes a real client record. */
export const isSampleDraft = (d: Draft) => Boolean(d.client.sample);

/** Saves a finished draft: the client, and one project per kept opportunity, with the playground work carried over. Returns the path to open next. */
export function saveDraft(state: Workspace, d: Draft, origin: Project['origin'] = 'onboarding') {
  const client = upsertClient(state, { ...d.client, contextFindings: d.contextFindings, id: '' });
  const kept = keptTemplates(d);
  if (!kept.length) return 'clients/' + client.id;
  // One solution per project: each kept opportunity becomes its own project for the client, the one on screen first. Scopes, economics and proposals never merge.
  const groups = kept.map(id => [id]).sort((a, b) => Number(b.includes(d.templateId)) - Number(a.includes(d.templateId)));
  const existed = new Set((state.projects ?? []).map(p => p.id));
  const made = groups.map(ids => {
    const p = createProject(state, client.id, ids, origin, id => ({ caps: d.caps[id], estimate: d.estimates[id], problem: d.problems?.[id], progress: d.progress[id] }));
    for (const id of ids) if (d.playground?.[id]) p.playground = { ...p.playground, [id]: d.playground[id] };
    // Capabilities the agency added from an AI suggestion stay marked in the project while they are on.
    const aiCaps = ids.flatMap(id => (d.aiCaps?.[id] ?? []).filter(c => d.caps[id]?.includes(c)));
    if (aiCaps.length) p.aiCaps = [...new Set([...(p.aiCaps ?? []), ...aiCaps])];
    const lead = ids.find(id => d.problems?.[id]);
    if (lead && !p.problem) p.problem = d.problems![lead];
    if (!existed.has(p.id)) { p.phase = 'idea'; p.step = 'idea'; }
    return p;
  });
  // A new project opens on the idea that was just kept; one that already existed reopens where it was left (`resumeRoute`).
  return existed.has(made[0].id) ? 'projects/' + made[0].id + '?resumed' : 'projects/' + made[0].id + '/idea/idea?welcome';
}

type Seed = { caps?: string[]; estimate?: Estimate; problem?: string; progress?: Progress };

/** A project for a client and zero or more templates. A template already in another project for this client opens that project instead of duplicating it. */
export function createProject(state: Workspace, clientId: string, templateIds: string[], origin: Project['origin'] = 'workspace', seed: (id: string) => Seed = () => ({})) {
  state.projects ??= [];
  const client = state.clients.find(c => c.id === clientId)!;
  const existing = templateIds.map(id => state.work.find(w => w.clientId === clientId && w.templateId === id)?.projectId).find(Boolean);
  const found = existing ? state.projects.find(p => p.id === existing) : undefined;
  const p: Project = found ?? { id: id(), clientId, name: '', createdAt: now(), updatedAt: now(), componentIds: [], phase: 'idea', step: 'idea', origin };
  if (!found) state.projects.push(p);
  for (const tid of templateIds) {
    const t = templateById(tid);
    if (!t) continue;
    const s = seed(tid);
    const work = startWork(state, clientId, t, s.estimate ?? estimateFor(t, client, state.agency, state.settings));
    if (work.projectId && work.projectId !== p.id) continue;
    if (!work.projectId) {
      if (s.caps) work.config.capabilities = s.caps;
      if (s.problem) work.problem = s.problem;
      if (s.progress) work.progress = s.progress;
      work.stage = 'build';
      work.projectId = p.id;
    }
    if (!p.componentIds.includes(work.id)) p.componentIds.push(work.id);
  }
  p.name = projectName(state, p);
  p.updatedAt = now();
  return p;
}

/** Adds a template to an existing project. A template already in another project for this client isn't moved. */
export function addComponent(state: Workspace, p: Project, templateId: string) {
  const t = templateById(templateId);
  const client = state.clients.find(c => c.id === p.clientId);
  if (!t || !client) return undefined;
  const w = startWork(state, p.clientId, t, estimateFor(t, client, state.agency, state.settings));
  if (w.projectId && w.projectId !== p.id) return undefined;
  if (!w.projectId) { w.stage = 'build'; w.projectId = p.id; }
  if (!p.componentIds.includes(w.id)) p.componentIds.push(w.id);
  p.name = projectName(state, p);
  p.updatedAt = now();
  return w;
}

export const components = (state: Workspace, p: Project) => p.componentIds.map(id => state.work.find(w => w.id === id)).filter((w): w is Work => Boolean(w && templateById(w.templateId)));
export const projectOf = (state: Workspace, w: Work) => state.projects?.find(p => p.componentIds.includes(w.id));

/** A project's name: its components' names, reframed by their extensions. */
export function projectName(state: Workspace, p: Project) {
  const names = components(state, p).map(w => framingName(w));
  return names.length ? names.join(' + ') : 'New project';
}
/** A solution's name as the client sees it: the template's name, reframed by its extensions (v34's `nameOf` in `Project.tsx`). */
export const nameOf = (w: Work) => { const t = templateById(w.templateId)!; return framingFor(t, w.config.capabilities).name; };
const framingName = (w: Work) => { const t = templateById(w.templateId)!; return enabledCapabilities(t, w.config.capabilities).reduce((n, c) => c.framing?.name ?? n, t.name); };

/** What a client agrees to: each component's template, capabilities, approval, rules and systems. Prices are not part of it. */
export function scopeFingerprint(state: Workspace, p: Project) {
  return JSON.stringify(components(state, p).map(w => {
    const t = templateById(w.templateId)!;
    const c = w.config;
    return [w.templateId, enabledCapabilities(t, c.capabilities).map(x => x.id).sort(), c.approval, ruleValues(t, c.capabilities, c.rules), Object.entries(c.systems ?? {}).sort()];
  }).sort());
}

export const phases: Phase[] = ['idea', 'discover', 'sell', 'deliver', 'live'];
/** The pages under each route segment. Build is one page; Run has four tabs. */
export const phaseSteps: Record<Phase, { id: string; label: string }[]> = {
  idea: [{ id: 'idea', label: 'Idea' }],
  discover: [{ id: 'scope', label: 'Scope' }],
  sell: [{ id: 'economics', label: 'Price' }, { id: 'proposal', label: 'Pitch' }],
  deliver: [{ id: 'build', label: 'Build' }],
  live: [{ id: 'overview', label: 'Overview' }, { id: 'activity', label: 'Activity' }, { id: 'versions', label: 'Versions' }, { id: 'settings', label: 'Settings' }],
};
/** Steps that work on one solution at a time when a project has several. */
export const perComponent = ['scope', 'build', 'overview', 'activity', 'versions', 'settings'];

/** Where a component's delivery stage is shown. Every delivery stage is on the one Build page. */
export function stageAt(s: Stage): { phase: Phase; step: string } {
  if (s === 'earnings') return { phase: 'sell', step: 'economics' };
  if (s === 'maintain') return { phase: 'live', step: 'overview' };
  return { phase: 'deliver', step: 'build' };
}
export const firstStep = (ph: Phase) => phaseSteps[ph][0]?.id ?? '';

/** Where an old location opens: a page, and optionally a panel to open on it (`found`: what we found, `try`: the sandbox, `changed`: Something changed) or an anchor. */
export type LegacyTarget = { phase: Phase; step: string; open?: 'found' | 'try' | 'changed'; hash?: string };
const ideaAt: LegacyTarget = { phase: 'idea', step: 'idea' };
const manageMap: Record<string, string> = { overview: 'overview', health: 'overview', usage: 'versions', tools: 'settings', releases: 'versions', logs: 'activity', config: 'settings', billing: 'versions' };
const liveMap: Record<string, string> = { analytics: 'activity', monitoring: 'activity', configuration: 'settings', access: 'settings', usage: 'versions', history: 'versions' };
const discoverToIdea = ['client', 'questions', 'understanding', 'solutions', 'context', 'problem', 'confirm'];
/**
 * Locations from earlier builds map forward: the eight phases, Design, Manage, the sales kit, v34's Discovery and delivery
 * steps, and v38's idea pages. Old links open without writing any status. Current locations return undefined.
 */
export function legacyPhase(phase: string, step?: string): LegacyTarget | undefined {
  if (phase === 'idea') {
    if (step === 'discovery') return { ...ideaAt, open: 'found' };
    if (step === 'prototype') return { ...ideaAt, open: 'try' };
    if (step === 'why') return { ...ideaAt, hash: 'how-it-works' };
    return step && step !== 'idea' ? ideaAt : undefined;
  }
  if (phase === 'design') return step === 'preview' || step === 'confirm' ? ideaAt : { phase: 'discover', step: 'scope' };
  if (['build', 'test', 'review', 'deploy', 'verify'].includes(phase)) return { phase: 'deliver', step: 'build' };
  if (phase === 'manage') return { phase: 'live', step: manageMap[step ?? ''] ?? 'overview' };
  if (phase === 'discover' && step && discoverToIdea.includes(step)) return ideaAt;
  if (phase === 'discover' && (step === 'architecture' || step === 'integrations')) return { phase: 'discover', step: 'scope' };
  if (phase === 'sell' && step && ['kit', 'agree', 'approval'].includes(step)) return { phase: 'sell', step: 'proposal' };
  if (phase === 'sell' && step === 'revision') return { phase: 'sell', step: 'proposal', open: 'changed' };
  if (phase === 'deliver' && step && ['setup', 'test', 'review', 'deploy', 'verify', 'preview'].includes(step)) return { phase: 'deliver', step: 'build' };
  if (phase === 'deliver' && step === 'earnings') return { phase: 'sell', step: 'economics' };
  if (phase === 'deliver' && step === 'maintain') return { phase: 'live', step: 'overview' };
  if (phase === 'live' && step && liveMap[step]) return { phase: 'live', step: liveMap[step] };
  return undefined;
}

export const runningInProduction = (w: Work) => verified(liveRelease(w));

/** The project's prices now, summed over its solutions. */
export function projectTotals(state: Workspace, p: Project) {
  const rows = components(state, p).map(w => economics(templateById(w.templateId)!, w.config.capabilities, w.estimate));
  return { setup: rows.reduce((s, r) => s + r.setupPrice, 0), monthly: rows.reduce((s, r) => s + r.monthlyPrice, 0) };
}
export const latestProposal = (p: Project) => p.proposals?.at(-1);
export const decisionOf = (x?: Proposal): Decision => x?.decision?.status ?? 'awaiting';
/** A proposal still describes the project: the same scope and the same prices. */
export function proposalCurrent(state: Workspace, p: Project, x = latestProposal(p)) {
  if (!x) return false;
  const t = projectTotals(state, p);
  return x.scope === scopeFingerprint(state, p) && Math.round(x.setup) === Math.round(t.setup) && Math.round(x.monthly) === Math.round(t.monthly);
}
/** The recorded approval no longer matches: the scope or the prices changed after the client approved. */
export function agreementStale(state: Workspace, p: Project) {
  if (!p.agreement) return false;
  const t = projectTotals(state, p);
  return p.agreement.scope !== scopeFingerprint(state, p) || Math.round(p.agreement.setup) !== Math.round(t.setup) || Math.round(p.agreement.monthly) !== Math.round(t.monthly);
}
export const approved = (state: Workspace, p: Project) => Boolean(p.agreement) && !agreementStale(state, p);

/** Access is ready when every needed system is connected or deliberately unavailable, and the client approved data access. */
export function accessReady(t: Template, w: Work) {
  const c = w.config;
  return c.dataAccess && requiredIntegrations(t, c.capabilities).every(i => c.connections[i.id] === 'sandbox' || c.connections[i.id] === 'unavailable');
}

/**
 * The agency finalized the idea. Projects from before the six stages count as finalized once their solution was chosen or
 * their scope confirmed.
 */
export const ideaFinal = (p: Project) => Boolean(p.starting?.confirmed || p.solutionsConfirmed || p.designed);

/** Records the agency's decision to go on with this idea (its own decision only). Older confirmations are filled in so earlier rules hold. */
export function finalizeIdea(p: Project, at = now()) {
  p.starting = { ...p.starting, confirmed: p.starting?.confirmed ?? at };
  p.clientConfirmed ??= at; p.problemConfirmed ??= at; p.solutionsConfirmed ??= at;
  p.updatedAt = at;
}

/** Which stages are complete. Scope and the pitch go stale when the scope or prices change after they were set. */
export function phaseDone(state: Workspace, p: Project): Record<Phase, boolean> {
  const works = components(state, p);
  return {
    idea: works.length > 0 && ideaFinal(p),
    discover: works.length > 0 && p.designed?.scope === scopeFingerprint(state, p),
    sell: works.length > 0 && approved(state, p),
    deliver: works.length > 0 && works.every(runningInProduction),
    live: false,
  };
}

/** The price is set: a proposal version holds the current scope and prices (or the client already agreed to them). */
export const priceSet = (state: Workspace, p: Project) => components(state, p).length > 0 && (Boolean(latestProposal(p)) && proposalCurrent(state, p) || approved(state, p));

/** Whether a page's work is complete, for the project navigation. */
export function stepDone(state: Workspace, p: Project, phase: Phase, step: string): boolean {
  const done = phaseDone(state, p);
  if (phase === 'idea') return done.idea;
  if (phase === 'discover') return done.discover;
  if (phase === 'sell') return step === 'economics' ? priceSet(state, p) : done.sell;
  if (phase === 'deliver') return done.deliver;
  return false;
}

export type ReviewStep = 'solutions' | 'scope' | 'economics' | 'proposal';
/** `priced` is when the agency generated the proposal from Economics during this review. */
export type RevisionReview = { at: string; version: number; steps: ReviewStep[]; kinds: string[]; priced?: string };
export const reviewLabel: Record<ReviewStep, string> = { solutions: 'Solution', scope: 'Scope', economics: 'Economics', proposal: 'Proposal' };
const reviewNext: Record<ReviewStep, string> = { solutions: 'Review the revised solution', scope: 'Confirm the revised scope', economics: 'Review the revised economics', proposal: 'Share the revised proposal' };
export const reviewPhase = (s: ReviewStep): Phase => s === 'solutions' || s === 'scope' ? 'discover' : 'sell';

/**
 * Where the agency is in reviewing a confirmed revision. Steps complete in order only: a step done out of turn doesn't count.
 * The solution and scope must be confirmed again after the revision; economics once the proposal is regenerated from them.
 */
export function reviewOf(state: Workspace, p: Project) {
  const r = p.revisionReview;
  if (!r) return undefined;
  const x = latestProposal(p);
  const raw: Record<ReviewStep, boolean> = {
    solutions: Boolean(p.solutionsConfirmed && p.solutionsConfirmed >= r.at),
    scope: Boolean(p.designed && p.designed.at >= r.at && p.designed.scope === scopeFingerprint(state, p)),
    economics: Boolean(r.priced && x && proposalCurrent(state, p, x)),
    proposal: Boolean(x?.sharedAt && x.sharedAt >= r.at && proposalCurrent(state, p, x)),
  };
  let ok = true;
  const steps = r.steps.map(id => { ok = ok && raw[id]; return { id, done: ok }; });
  const next = steps.find(y => !y.done)?.id;
  return { ...r, steps, next, label: next ? reviewNext[next] : undefined };
}
/** The earlier review step still open when the agency acts on `step`, if any. */
export function reviewBlocks(state: Workspace, p: Project, step: ReviewStep) {
  const rv = reviewOf(state, p);
  if (!rv?.next || !rv.steps.some(y => y.id === step)) return undefined;
  const order = rv.steps.map(y => y.id);
  return order.indexOf(rv.next) < order.indexOf(step) ? rv.next : undefined;
}

/**
 * Where the work waits, and the action there in the agency's words. `waiting` is set when nothing moves until the client
 * replies (Home groups those under "Waiting on clients").
 */
export function projectNext(state: Workspace, p: Project): { phase: Phase; step: string; label: string; waiting?: boolean } {
  const done = phaseDone(state, p);
  const works = components(state, p);
  const client = state.clients.find(c => c.id === p.clientId);
  const name = client?.name ?? 'the client';
  const attention = works.find(w => ['attention', 'usage'].includes(health(w).state) || (liveRelease(w) && !verified(liveRelease(w))));
  if (attention) return { phase: 'live', step: 'overview', label: nextStep(attention) };
  if (works.length && works.every(runningInProduction)) {
    const drafting = works.find(w => w.updating || fingerprint(w) !== liveRelease(w)?.fingerprint);
    if (!drafting) return { phase: 'live', step: 'overview', label: 'Running smoothly' };
    if (!done.discover) return { phase: 'discover', step: 'scope', label: 'Set the updated scope' };
  }
  if (!works.length) return { phase: 'idea', step: 'idea', label: 'Choose an idea' };
  if (!done.idea) return { phase: 'idea', step: 'idea', label: 'Finalize the idea' };
  if (!done.discover) return { phase: 'discover', step: 'scope', label: p.designed ? 'Set the changed scope' : 'Set the scope' };
  if (!done.sell) {
    if (!priceSet(state, p)) return { phase: 'sell', step: 'economics', label: latestProposal(p) ? 'Update the price' : 'Set the price' };
    return latestProposal(p)?.sharedAt ? { phase: 'sell', step: 'proposal', label: 'Waiting on ' + name, waiting: true } : { phase: 'sell', step: 'proposal', label: 'Pitch it to ' + name };
  }
  const pending = works.find(w => !runningInProduction(w) || w.updating || fingerprint(w) !== liveRelease(w)?.fingerprint) ?? works[0];
  const t = templateById(pending.templateId)!;
  if ((!runningInProduction(pending) || pending.updating) && !accessReady(t, pending) && !liveRelease(pending)) {
    const asked = Object.values(pending.config.connections).includes('requested');
    return { phase: 'deliver', step: 'build', label: asked ? 'Waiting on ' + name + ' for access' : 'Get access from ' + name, waiting: asked || undefined };
  }
  return { ...stageAt(stageFor(pending)), label: nextStep(pending) };
}

/** The delivery stage a component is at. */
export function stageFor(w: Work): Stage {
  const h = health(w).state;
  if (h !== 'none') return verified(liveRelease(w)) || h !== 'ok' ? (w.updating || fingerprint(w) !== liveRelease(w)?.fingerprint ? deliveryStage(w) : 'maintain') : 'verify';
  const l = latestRelease(w);
  if (l && (l.status === 'failed' || l.status === 'deploying')) return 'deploy';
  return deliveryStage(w);
}
const deliveryStage = (w: Work): Stage => {
  if (!built(w)) return 'build';
  if (!deployable(w)) return 'test';
  if (!previewed(w)) return 'preview';
  const s = stageOf(w);
  return s === 'verify' && liveRelease(w)?.fingerprint === fingerprint(w) ? 'verify' : 'deploy';
};

/* ---------- Build ---------- */

/** How a component gets built: straight from the template, with supported extensions and rules, or with custom engineering. */
export function deliveryPath(t: Template, w: Work): DeliveryPath {
  if (customConnectors(t, w.config).length) return 'custom';
  const defaults = defaultCapabilities(t);
  const extended = enabledCapabilities(t, w.config.capabilities).some(c => !c.core && !defaults.includes(c.id));
  const rulesChanged = Object.keys(w.config.rules ?? {}).length > 0;
  return extended || rulesChanged ? 'assisted' : 'automated';
}
export const pathLabel: Record<DeliveryPath, string> = { automated: 'Automated template configuration', assisted: 'Configured with supported extensions', custom: 'Includes custom engineering' };

/** Assembles and validates the configuration. Deterministic: every step reports what it actually checked, and nothing is published. */
export function runBuild(w: Work, t: Template, client: Client): BuildRun {
  const c = w.config;
  const caps = enabledCapabilities(t, c.capabilities);
  const layers = layersFor(t, client, c.capabilities);
  const steps: BuildStep[] = [];
  steps.push({ id: 'engine', name: 'Core engine', status: 'done', detail: t.name + ': ' + layers.core.map(x => x.name).join(', ') });
  steps.push({ id: 'pack', name: 'Industry pack', status: 'done', detail: layers.pack.extensions.length ? layers.pack.label + ': ' + layers.pack.extensions.map(x => x.name).join(', ') : 'No industry extensions; the core applies as is' });
  const rules = rulesFor(t, c.capabilities);
  const v = ruleValues(t, c.capabilities, c.rules);
  steps.push(c.assistantName.trim()
    ? { id: 'config', name: client.name + '’s configuration', status: 'done', detail: [c.assistantName.trim(), ...layers.own.map(x => x.name), ...rules.map(r => r.label + ' ' + ruleText(r, v[r.id]))].join(' · ') }
    : { id: 'config', name: client.name + '’s configuration', status: 'failed', detail: 'The assistant has no name.', fix: 'setup' });
  for (const i of requiredIntegrations(t, c.capabilities)) {
    const state = c.connections[i.id] ?? 'none';
    const users = caps.filter(x => x.needs === i.id).map(x => x.name).join(', ');
    const system = c.systems?.[i.id];
    if (state === 'unavailable') steps.push({ id: 'conn-' + i.id, name: i.name, status: 'failed', detail: `${client.name} has no ${i.name.toLowerCase()}, but ${users} needs one.`, fix: 'scope' });
    else if (isCustomSystem(i, system) && !w.customBuilt?.[i.id]) steps.push({ id: 'conn-' + i.id, name: i.name + ' · ' + system, status: 'failed', detail: `There’s no documented connector for ${system}. Someone has to build it against its API.`, fix: 'custom' });
    else if (state !== 'sandbox') steps.push({ id: 'conn-' + i.id, name: i.name, status: 'blocked', detail: state === 'requested' ? `Waiting for ${client.name} to grant access.` : 'Not connected yet.', fix: 'setup' });
    else steps.push({ id: 'conn-' + i.id, name: i.name + (system && system !== 'none' ? ' · ' + system : ''), status: 'done', detail: (w.customBuilt?.[i.id] ? 'Custom connector recorded as built · ' : '') + 'Connected to a sandbox with: ' + i.scope.toLowerCase() });
  }
  const ok = steps.every(s => s.status === 'done');
  const tools = caps.filter(x => x.tool).length, resources = requiredIntegrations(t, c.capabilities).length;
  steps.push({ id: 'assemble', name: 'MCP server', status: ok ? 'done' : 'blocked', detail: ok ? `${tools} tools and ${resources} resources assembled, each with its declared access` : 'Waits for the steps above.' });
  return { fingerprint: fingerprint(w), at: now(), ok, path: deliveryPath(t, w), steps };
}
export const currentBuild = (w: Work) => w.build && w.build.fingerprint === fingerprint(w) ? w.build : undefined;
export const built = (w: Work) => Boolean(currentBuild(w)?.ok);
export function recordBuild(w: Work, t: Template, client: Client) {
  w.build = runBuild(w, t, client);
  const failed = w.build.steps.filter(s => s.status !== 'done' && s.id !== 'assemble');
  log(w, w.build.ok ? 'Built the configuration: every step passed.' : 'Build stopped: ' + failed.map(s => s.name).join(', ') + '.');
  return w.build;
}

/** The industry layer between the core engine and the client's own configuration. */
export function layersFor(t: Template, client: Client, caps: string[]) {
  const kind = clientKind(client);
  const core = t.capabilities.filter(c => c.core);
  const pack = t.capabilities.filter(c => !c.core && c.suggest?.includes(kind));
  const own = enabledCapabilities(t, caps).filter(c => !c.core && !pack.some(x => x.id === c.id));
  return { kind, core, pack: { label: kindLabel[kind as Kind], extensions: pack }, own };
}

/** A system the client named that the catalogue has no documented connector for. */
export const isCustomSystem = (i: Integration, name?: string) => Boolean(name && name !== 'none' && !knownSystems(i).some(s => s.toLowerCase() === name.toLowerCase()));
export function customConnectors(t: Template, c: Config) {
  return requiredIntegrations(t, c.capabilities).filter(i => isCustomSystem(i, c.systems?.[i.id]));
}
/** Keeps estimated build hours in step with custom connectors. */
export function syncEffort(w: Work) {
  const t = templateById(w.templateId);
  if (!t) return;
  w.estimate = { ...w.estimate, extraHours: customConnectors(t, w.config).length * customConnectorHours };
}

/** Records a configuration change with what it replaced, so it can be undone. */
export function recordChange(p: Project, w: Work, text: string, before: Config) {
  p.changes = [...(p.changes ?? []), { id: id(), at: now(), workId: w.id, text, before }].slice(-30);
  p.updatedAt = now();
}

/** Applies answers to Discover's system questions: named systems, “none” makes the connection unavailable. */
export function applySystemAnswer(w: Work, integrationId: string, value: string) {
  const picks = splitAnswer(value).filter(v => v !== 'unsure');
  const named = picks.filter(v => v !== 'none').map(v => v.startsWith('custom:') ? v.slice(7) : v);
  w.config.systems = { ...w.config.systems };
  if (picks.includes('none')) { w.config.systems[integrationId] = 'none'; w.config.connections[integrationId] = 'unavailable'; }
  else if (named.length) { w.config.systems[integrationId] = named[0]; if (w.config.connections[integrationId] === 'unavailable') w.config.connections[integrationId] = 'sandbox'; }
  else delete w.config.systems[integrationId];
  syncEffort(w);
}

/** Every work record belongs to a project. Records from before projects get one each, at the phase their progress implies. */
export function normalizeWorkspace(state: Workspace) {
  state.projects ??= [];
  for (const p of state.projects) {
    const l = legacyPhase(p.phase, p.step);
    if (l) { p.phase = l.phase; p.step = l.step; }
    else if (!phases.includes(p.phase)) { p.phase = 'idea'; p.step = 'idea'; }
    else if (p.step && !phaseSteps[p.phase].some(s => s.id === p.step)) p.step = firstStep(p.phase);
  }
  for (const w of state.work) {
    if (w.projectId && state.projects.some(p => p.id === w.projectId && p.componentIds.includes(w.id))) continue;
    const t = templateById(w.templateId);
    if (!t) continue;
    const live = w.releases.some(r => r.status === 'live');
    const p: Project = { id: 'p-' + w.id, clientId: w.clientId, name: '', createdAt: w.createdAt, updatedAt: w.updatedAt, componentIds: [w.id], phase: 'sell', step: 'economics', origin: 'earlier', problem: w.problem };
    w.projectId = p.id;
    state.projects.push(p);
    p.name = projectName(state, p);
    const scope = scopeFingerprint(state, p);
    p.clientConfirmed = p.problemConfirmed = p.solutionsConfirmed = w.createdAt;
    p.designed = { at: w.createdAt, scope };
    if (stageOf(w) !== 'earnings' || live) {
      p.agreement = agreementFor(state, p, true);
      const at = live && runningInProduction(w) ? { phase: 'live' as Phase, step: 'overview' } : stageAt(stageFor(w));
      p.phase = at.phase; p.step = at.step;
    }
  }
  for (const p of state.projects) {
    // Projects from before the four-stage lifecycle had already passed the steps that now come first.
    if (p.problemConfirmed && !p.clientConfirmed) p.clientConfirmed = p.problemConfirmed;
    if (p.designed && !p.solutionsConfirmed) p.solutionsConfirmed = p.designed.at;
  }
  return state;
}

/** The agreement as it stands now: scope plus the prices shown in Sell. */
export function agreementFor(state: Workspace, p: Project, carried = false): Agreement {
  const works = components(state, p);
  const prices = works.map(w => economics(templateById(w.templateId)!, w.config.capabilities, w.estimate));
  return {
    at: now(), scope: scopeFingerprint(state, p), carried: carried || undefined,
    components: works.map(w => ({ templateId: w.templateId, name: framingName(w), capabilities: enabledCapabilities(templateById(w.templateId)!, w.config.capabilities).map(c => c.id) })),
    setup: prices.reduce((s, x) => s + x.setupPrice, 0), monthly: prices.reduce((s, x) => s + x.monthlyPrice, 0),
  };
}

export function removeWork(state: Workspace, workId: string) {
  const w = state.work.find(item => item.id === workId);
  if (!w || liveRelease(w)) return false;
  state.work = state.work.filter(item => item.id !== workId);
  for (const p of state.projects ?? []) {
    if (!p.componentIds.includes(workId)) continue;
    p.componentIds = p.componentIds.filter(x => x !== workId);
    p.name = projectName(state, p);
  }
  state.projects = (state.projects ?? []).filter(p => p.componentIds.length);
  return true;
}

export function fingerprint(w: Work) {
  const c = w.config;
  const t = templateById(w.templateId);
  const caps = t ? enabledCapabilities(t, c.capabilities).map(x => x.id).sort() : [...c.capabilities].sort();
  const needed = t ? requiredIntegrations(t, c.capabilities).map(i => [i.id, c.connections[i.id] ?? 'none']) : [];
  const defaults = t ? ruleValues(t, c.capabilities) : {};
  const rules = Object.entries(t ? ruleValues(t, c.capabilities, c.rules) : {}).filter(([k, v]) => defaults[k] !== v);
  return JSON.stringify([w.templateId, caps, c.assistantName.trim(), c.contact.trim().toLowerCase(), c.approval, c.dataAccess, needed, w.estimate.model, ...(rules.length ? [rules] : [])]);
}

const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export function runTests(w: Work, t: Template): TestResult[] {
  const c = w.config;
  const caps = enabledCapabilities(t, c.capabilities);
  const conn = (needs?: string) => needs ? c.connections[needs] ?? 'none' : 'sandbox';
  const integrationName = (needs?: string) => t.integrations.find(i => i.id === needs)?.name ?? '';
  const results: TestResult[] = [];
  const ctx = suiteContext(t, c.capabilities, c.assistantName, c.approval, c.rules);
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
  for (const x of sandboxChecks({ t, client: ctx.client, caps: c.capabilities, approval: c.approval, rules: c.rules })) results.push({ ...x, group: 'Business rules', critical: true, why: 'These are the rules the client agreed to; the sandbox runs them on sample data.' });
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
export const needsAppReview = (t: Template, _caps: string[] = []) => t.surface === 'directory';

export const blocking = (results: TestResult[]) => results.filter(r => r.critical && !r.passed);
export const currentTests = (w: Work) => w.tests && w.tests.fingerprint === fingerprint(w) ? w.tests : undefined;
export const deployable = (w: Work) => { const tests = currentTests(w); return Boolean(tests && blocking(tests.results).length === 0); };
/** The release running in an environment. Billing, health and maintenance use Production only. */
export const liveRelease = (w: Work, env: Env = 'production') => [...w.releases].reverse().find(r => r.status === 'live' && envOf(r) === env);
export const latestRelease = (w: Work, env?: Env) => [...w.releases].reverse().find(r => !env || envOf(r) === env);
export const verified = (r?: Release) => Boolean(r?.verification && r.verification.results.every(x => x.passed));
export const previewed = (w: Work) => w.previewed === fingerprint(w);

/**
 * Abandons an update in progress (M39): the draft goes back to the configuration live in Production and the update ends.
 * The live release, its history and the client's agreement are untouched. Returns false when nothing is live.
 */
export function discardUpdate(w: Work) {
  const live = liveRelease(w);
  if (!live) return false;
  w.config = structuredClone(live.config);
  w.estimate = { ...w.estimate, model: live.model };
  delete w.updating;
  log(w, `Discarded the update; the draft is live v${live.version} again.`);
  return true;
}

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
  const journey = runScenarios(suiteContext(t, c.capabilities, c.assistantName, c.approval, c.rules)).find(x => x.id === 'scenario-journey')!;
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
  if (!built(w)) return currentBuild(w) ? 'Fix the build' : 'Build the solution';
  if (deployable(w)) return previewed(w) ? 'Deploy the solution' : 'Review the solution';
  if (currentTests(w)) return 'Fix failing tests';
  return 'Run the tests';
}

export const clientName = (state: Workspace, clientId: string) => state.clients.find(c => c.id === clientId)?.name ?? 'Client';
export const isDraftEmpty = (d?: Draft) => !d || (d.stage === 'client' && !d.client.name.trim() && !d.client.website.trim());
export const capabilityList = (t: Template, ids: string[]) => enabledCapabilities(t, ids);

export function demoClientFor(c: Client): DemoClient {
  return { name: c.name || 'Your client', host: hostOf(c.website), kind: clientKind(c), products: c.site?.products, productSource: c.site?.productSource, themeColor: c.site?.themeColor, url: c.site?.url };
}

/** Every catalogue template ranked for a client; only those with enough evidence count as recommended. */
export function rankedFor(c: Client) {
  const all = rank(clientFacts(c));
  return { all, recommended: all.filter(m => m.score >= 3 || (m.score >= 2 && m.reasons.length > 0)) };
}

/** The options shown for a client: the recommended ones, or the three closest fits when nothing is recommended. Asking to see the possibilities widens the list to five. */
export function optionsFor(c: Client) {
  const { all, recommended } = rankedFor(c);
  const wide = wantsPossibilities(c.answers ?? {});
  const options = recommended.length ? recommended : all.slice(0, 3);
  return { options: wide && options.length < 5 ? all.slice(0, Math.max(5, options.length)) : options, strong: recommended.length > 0, wide };
}

/** How much the evidence supports the leading option, for framing copy only: strong (at least one specific signal),
 *  thin (recommended on weak signals alone, such as a passing mention of documentation) or none. Ranking is unchanged. */
export function evidenceStrength(c: Client): 'strong' | 'thin' | 'none' {
  const top = rankedFor(c).recommended[0];
  if (!top) return 'none';
  return top.score >= 3 ? 'strong' : 'thin';
}

/** A measured duration in words, e.g. “2 minutes 14 seconds”. */
export function formatDuration(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return s + ' second' + (s === 1 ? '' : 's');
  const m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) { const h = Math.floor(m / 60), mm = m % 60; return h + ' hour' + (h === 1 ? '' : 's') + (mm ? ' ' + mm + ' minute' + (mm === 1 ? '' : 's') : ''); }
  return m + ' minute' + (m === 1 ? '' : 's') + (r ? ' ' + r + ' second' + (r === 1 ? '' : 's') : '');
}
