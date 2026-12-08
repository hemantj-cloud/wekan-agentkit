import { enabledCapabilities, framingFor, templateById } from './catalogue';
import { briefMarkdown, estimateRows } from './brief';
import {
  agreementFor, components, createProject, latestProposal, log, projectName, projectTotals, recordChange, scopeFingerprint,
  type AssetId, type Decision, type Project, type Proposal, type Workspace,
} from './model';

const now = () => new Date().toISOString();
const hash = (v: unknown) => { const s = JSON.stringify(v); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const assetLabel: Record<AssetId, string> = { video: 'Walkthrough video', demo: 'Interactive experience', brief: 'Solution brief', estimate: 'Estimate' };
export const assetIds: AssetId[] = ['video', 'demo', 'brief', 'estimate'];
export const defaultValidDays = (state: Workspace, p: Project) => p.validDays ?? state.settings?.validDays ?? 30;

export function defaultIntro(state: Workspace, p: Project) {
  const client = state.clients.find(c => c.id === p.clientId);
  const works = components(state, p);
  const lead = works[0] && templateById(works[0].templateId);
  const outcome = lead ? framingFor(lead, works[0].config.capabilities).outcome : '';
  return `${client?.name ?? 'Your team'}: ${p.problem?.trim() || (lead ? framingFor(lead, works[0].config.capabilities).problem : '')} We propose ${p.name}. ${outcome}`.replace(/\s+/g, ' ').trim();
}

/** What each sales asset is generated from. When a revision changes only some inputs, only those assets change. */
export function assetKeys(state: Workspace, p: Project, intro: string, validDays: number): Record<AssetId, string> {
  const client = state.clients.find(c => c.id === p.clientId);
  const works = components(state, p);
  const configs = works.map(w => [w.templateId, [...w.config.capabilities].sort(), w.config.approval, w.config.rules ?? {}]);
  const est = estimateRows(state, p);
  return {
    video: hash([configs.map(c => c.slice(0, 2)), works.map(w => p.playground?.[w.templateId]?.key ?? '')]),
    demo: hash([configs, client?.name, client?.website]),
    brief: hash([scopeFingerprint(state, p), est.setup, est.monthly, intro, validDays, p.problem, p.process, p.requirements]),
    estimate: hash([est.rows.map(r => [r.name, Math.round(r.setup), Math.round(r.monthly)]), validDays]),
  };
}

export const changedAssets = (a?: Record<AssetId, string>, b?: Record<AssetId, string>) => assetIds.filter(id => !a || !b || a[id] !== b[id]);

/** The proposal the project would produce now, without saving it. */
export function draftProposal(state: Workspace, p: Project, basis?: number): Omit<Proposal, 'version'> {
  const works = components(state, p);
  const intro = p.intro ?? defaultIntro(state, p);
  const validDays = defaultValidDays(state, p);
  const totals = projectTotals(state, p);
  const est = estimateRows(state, p);
  return {
    at: now(), scope: scopeFingerprint(state, p), setup: totals.setup, monthly: totals.monthly, validDays, intro,
    items: works.map(w => { const t = templateById(w.templateId)!; const r = est.rows.find(x => x.id === w.id)!; return { workId: w.id, templateId: w.templateId, name: framingFor(t, w.config.capabilities).name, capabilities: enabledCapabilities(t, w.config.capabilities).map(c => c.id), setup: r.setup, monthly: r.monthly }; }),
    brief: briefMarkdown(state, p, { intro, validDays }),
    keys: assetKeys(state, p, intro, validDays),
    ...(basis ? { basis } : {}),
  };
}

/**
 * Generates the next proposal version. A draft nobody has seen is updated in place; once a version has been shared it is
 * kept unchanged and the revision becomes a new version. Generating twice with nothing changed does nothing.
 */
export function generateProposal(state: Workspace, p: Project, basis?: number): Proposal {
  const latest = latestProposal(p);
  const next = draftProposal(state, p, basis);
  if (latest && !latest.sharedAt) {
    const same = changedAssets(latest.keys, next.keys).length === 0 && latest.scope === next.scope;
    if (same) return latest;
    const version = latest.version;
    next.brief = briefMarkdown(state, p, { intro: next.intro, version, validDays: next.validDays });
    Object.assign(latest, next, { version });
    return latest;
  }
  if (latest && changedAssets(latest.keys, next.keys).length === 0 && latest.scope === next.scope) return latest;
  const version = (latest?.version ?? 0) + 1;
  const made: Proposal = { ...next, version, brief: briefMarkdown(state, p, { intro: next.intro, version, validDays: next.validDays }) };
  p.proposals = [...(p.proposals ?? []), made];
  return made;
}

export function shareProposal(p: Project) {
  const x = latestProposal(p);
  if (!x || x.sharedAt) return x;
  x.sharedAt = now();
  x.decision = { status: 'awaiting', at: x.sharedAt };
  return x;
}

/** Records the client's response against the version they saw. Approval records the agreement that Production deploys check. */
export function recordDecision(state: Workspace, p: Project, status: Exclude<Decision, 'partial'>, details: { note?: string; evidence?: string; followUp?: string } = {}) {
  const x = latestProposal(p);
  if (!x?.sharedAt) return;
  x.decision = { status, at: now(), ...clean(details) };
  if (status === 'approved') p.agreement = { ...agreementFor(state, p), proposal: x.version };
  else if (p.agreement?.proposal === x.version) delete p.agreement;
  p.updatedAt = now();
}

const clean = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v?.trim()).map(([k, v]) => [k, v!.trim()]));

/**
 * The client approved part of the proposal. Solutions they didn't approve move to their own project, so nothing is lost;
 * optional capabilities they didn't approve are switched off. The approved part becomes a new version, approved, and the baseline.
 */
export function applyPartialApproval(state: Workspace, p: Project, keep: { workIds: string[]; capabilities: Record<string, string[]> }, details: { note?: string; evidence?: string } = {}) {
  const x = latestProposal(p);
  if (!x?.sharedAt || !keep.workIds.length) return undefined;
  x.decision = { status: 'partial', at: now(), approvedItems: keep.workIds, ...clean(details) };
  const works = components(state, p);
  for (const w of works.filter(w => !keep.workIds.includes(w.id))) {
    const np: Project = { id: crypto.randomUUID(), clientId: p.clientId, name: '', createdAt: now(), updatedAt: now(), componentIds: [w.id], phase: 'sell', step: 'economics', origin: 'workspace',
      clientConfirmed: p.clientConfirmed, problemConfirmed: p.problemConfirmed, solutionsConfirmed: now(), problem: p.problem, playground: p.playground?.[w.templateId] ? { [w.templateId]: p.playground[w.templateId] } : undefined };
    w.projectId = np.id;
    p.componentIds = p.componentIds.filter(id => id !== w.id);
    np.name = projectName(state, np);
    np.designed = { at: now(), scope: scopeFingerprint(state, np) };
    state.projects = [...(state.projects ?? []), np];
    log(w, `Not approved in proposal v${x.version}; moved to its own project.`);
  }
  for (const w of components(state, p)) {
    const t = templateById(w.templateId)!;
    const wanted = keep.capabilities[w.id];
    if (!wanted) continue;
    const before = structuredClone(w.config);
    const removed = enabledCapabilities(t, w.config.capabilities).filter(c => !c.core && !wanted.includes(c.id));
    if (!removed.length) continue;
    w.config.capabilities = w.config.capabilities.filter(id => !removed.some(c => c.id === id));
    recordChange(p, w, 'Not approved by the client: ' + removed.map(c => c.name).join(', '), before);
  }
  p.name = projectName(state, p);
  p.designed = { at: now(), scope: scopeFingerprint(state, p) };
  const v = generateProposal(state, p, x.version);
  v.sharedAt = now();
  v.decision = { status: 'approved', at: now(), note: `The part of v${x.version} the client approved.`, ...clean(details) };
  p.agreement = { ...agreementFor(state, p), proposal: v.version };
  p.updatedAt = now();
  return v;
}

export const decisionLabel: Record<Decision, string> = { awaiting: 'Awaiting response', changes: 'Changes requested', approved: 'Approved', partial: 'Approved in part', declined: 'Declined', postponed: 'Postponed' };
