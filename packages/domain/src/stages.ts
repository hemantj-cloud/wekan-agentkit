import { components, firstStep, legacyPhase, liveRelease, phaseDone, phases, phaseSteps, priceSet, type Phase, type Project, type Workspace } from './model';

/** The six stages of a project, as tabs in the project bar. Each sits on a route segment and its pages. */
export type StageId = 'idea' | 'scope' | 'price' | 'pitch' | 'build' | 'run';
export const navStages: { id: StageId; label: string; phase: Phase; steps: string[] }[] = [
  { id: 'idea', label: 'Idea', phase: 'idea', steps: ['idea'] },
  { id: 'scope', label: 'Scope', phase: 'discover', steps: ['scope'] },
  { id: 'price', label: 'Price', phase: 'sell', steps: ['economics'] },
  { id: 'pitch', label: 'Pitch', phase: 'sell', steps: ['proposal'] },
  { id: 'build', label: 'Build', phase: 'deliver', steps: ['build'] },
  { id: 'run', label: 'Run', phase: 'live', steps: ['overview', 'activity', 'versions', 'settings'] },
];
export const stageIds = navStages.map(s => s.id);
export const stageName: Record<StageId, string> = Object.fromEntries(navStages.map(s => [s.id, s.label])) as Record<StageId, string>;

/** The stage a page belongs to. */
export function stageOfRoute(phase: string, step?: string): StageId {
  const l = legacyPhase(phase, step);
  const ph = l?.phase ?? (phases.includes(phase as Phase) ? phase as Phase : 'idea');
  const st = l?.step ?? step ?? firstStep(ph);
  return navStages.find(s => s.phase === ph && s.steps.includes(st))?.id ?? navStages.find(s => s.phase === ph)!.id;
}

/** Where a stage tab opens. */
export const stageRoute = (id: StageId) => { const s = navStages.find(x => x.id === id)!; return s.phase + '/' + s.steps[0]; };

/**
 * Each stage: reached (its tab is in full colour) and done (it shows ✓). A stage is reached when the one before it is done.
 * A stage once reached stays reached when later edits make an earlier one stale, so the agency can still read it.
 */
export function stageStatus(state: Workspace, p: Project): Record<StageId, { reached: boolean; done: boolean }> {
  const d = phaseDone(state, p);
  const works = components(state, p);
  const done: Record<StageId, boolean> = { idea: d.idea, scope: d.discover, price: priceSet(state, p), pitch: d.sell, build: d.deliver, run: false };
  const ever: Record<StageId, boolean> = {
    idea: true, scope: Boolean(p.designed), price: Boolean(p.proposals?.length), pitch: Boolean(p.proposals?.length),
    build: Boolean(p.agreement), run: works.some(w => Boolean(liveRelease(w))),
  };
  const out = {} as Record<StageId, { reached: boolean; done: boolean }>;
  navStages.forEach((s, i) => {
    const prev = i > 0 ? navStages[i - 1].id : undefined;
    out[s.id] = { reached: !prev || done[prev] || ever[s.id] || done[s.id], done: done[s.id] };
  });
  return out;
}

/** A stored `phase/step` route that still names a current page, mapped forward when it is an old one. */
export function routeOf(path?: string): { phase: Phase; step: string } | undefined {
  if (!path) return undefined;
  const [phase, step] = path.replace(/^\/+/, '').split(/[/?#]/);
  const l = legacyPhase(phase, step);
  if (l) return { phase: l.phase, step: l.step };
  if (!phases.includes(phase as Phase)) return undefined;
  const ph = phase as Phase;
  return { phase: ph, step: phaseSteps[ph].some(s => s.id === step) ? step : firstStep(ph) };
}

/** Where a project reopens: the last page the agency was on, or the idea. */
export function resumeRoute(p: Project) {
  const r = routeOf(p.lastRoute);
  return r ? r.phase + '/' + r.step : 'idea/idea';
}

/** Remembers the page the agency is on. Only the position; it never changes any status. */
export function rememberRoute(p: Project, phase: Phase, step: string, at = new Date().toISOString()) {
  p.lastRoute = phase + '/' + step;
  p.lastVisit = at;
  p.phase = phase;
  p.step = step;
}

/** The project the agency was on most recently, for the workspace root. */
export function lastProject(state: Workspace) {
  return (state.projects ?? []).filter(p => !p.archived && p.lastVisit).sort((a, b) => b.lastVisit!.localeCompare(a.lastVisit!))[0];
}
