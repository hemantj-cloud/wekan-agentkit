import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CircleAlert, MoreHorizontal } from 'lucide-react';
import {
  accessReady, baseFacts, components, discardUpdate, discoveryQuestions, implementationLocked, latestProposal, legacyPhase, liveRelease, nameOf, navStages, perComponent, phaseSteps, phases,
  recordChange, rememberRoute, resumeRoute, reviewLabel, reviewOf, reviewPhase, runningInProduction, stageFor, stageName, stageOfRoute, stageStatus, syncEffort, templateById,
  type Client, type Config, type MutationDTO, type Phase, type Project, type ReviewStep, type StageId, type Template, type Work, type Workspace,
} from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { NotFoundPage } from '../workspace/parts';
import { Discover } from '../../v34/Discover';
import { Sell } from '../../v34/Sell';
import { Deliver } from '../../v34/Deliver';
import { Live } from '../../v34/Live';
import { ProjectIdea } from '../../v34/ProjectIdea';
import { Dialog, Menu, PrimarySlot, useMedia, type MenuItem } from '../../v34/ui';
import { deleteProject as deleteProjectApi } from '../../api/projects';

export type Nav = { c?: string; focus?: string };
export type Edit = (fn: (s: Workspace) => void) => void;
export type Change = (fn: (w: Work) => void) => void;
export const now = () => new Date().toISOString();
/** Everything a project page needs. `w` is the solution on screen; `works` are all of the project's solutions (one for new projects). */
export type P = {
  state: Workspace; p: Project; client: Client; works: Work[]; w?: Work; t?: Template; phase: Phase; step: string; query: URLSearchParams;
  href: (phase: Phase, step?: string, nav?: Nav) => string; go: (phase: Phase, step?: string, nav?: Nav) => void;
  /** Sends a server action and takes the workspace it returns. Errors are shown in the project's banner and rethrown. */
  act: <T extends MutationDTO>(run: () => Promise<T>) => Promise<T>;
  questions: ReturnType<typeof discoveryQuestions>;
  /** v34's edit functions: the change shows at once and is sent to the server, which validates it (`POST /api/projects/:id/sync`). */
  edit: Edit; editP: (fn: (p: Project, s: Workspace) => void) => void; editClient: (patch: Partial<Client>) => void; changeWork: (id: string) => Change;
  /** Applies a configuration change, records it in the project's change log and returns its description. */
  changeScope: (id: string, describe: (before: Config, after: Work) => string, fn: (w: Work) => void) => string;
  /** An app path (v34 `link`). */
  link: (path?: string) => string;
  mode: string;
  /** Sends pending edits now (before a server action that reads them). */
  flush: () => Promise<void>;
};
/** A page that works on one solution. */
export type PW = P & { w: Work; t: Template };

/** Step pages, filled in by the stage milestones (Discovery M36, Proposal M37, Implementation M38, Operations M39). */
export const stepPages: Partial<Record<Phase, Record<string, ComponentType<P>>>> = {};

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
/** A query string with bare flags (`?welcome`, not `?welcome=`). */
const qs = (q: URLSearchParams) => q.toString() ? '?' + q.toString().replace(/=(&|$)/g, '$1') : '';
const runTabs: Record<string, string> = { overview: 'Overview', activity: 'Activity', versions: 'Versions', settings: 'Settings' };

/** Until Build is one checklist, its page shows the delivery step the solution is at. */
function deliverySub(w: Work, t: Template) {
  if (!accessReady(t, w) && !liveRelease(w)) return 'setup';
  const s = stageFor(w);
  return s === 'test' ? 'test' : s === 'preview' ? 'review' : s === 'deploy' ? 'deploy' : s === 'verify' || s === 'maintain' ? 'verify' : 'build';
}
/** Until Run's tabs are rebuilt, each opens the page that held its content. */
const liveSub: Record<string, string> = { overview: 'overview', activity: 'monitoring', versions: 'versions', settings: 'configuration' };

/** `/projects/:id/:phase/:step`: the project in its six stages. The bare project path reopens the last page visited. */
export function ProjectRoute() {
  const { id = '', phase, step } = useParams();
  const [query] = useSearchParams();
  const { data } = useWorkspace();
  const state = data!.state;
  const p = state.projects?.find(x => x.id === id);
  const client = p && state.clients.find(c => c.id === p.clientId);
  if (!p || !client) return <NotFoundPage title="Project not found" back="/projects" backLabel="All projects"/>;
  if (!phase) { const q = new URLSearchParams(query); q.delete('resumed'); return <Navigate to={`/projects/${p.id}/${resumeRoute(p)}` + qs(q)} replace/>; }
  const old = legacyPhase(phase, step);
  if (old) {
    const q = new URLSearchParams(query);
    if (old.open) q.set('panel', old.open);
    return <Navigate to={`/projects/${p.id}/${old.phase}/${old.step}` + qs(q) + (old.hash ? '#' + old.hash : '')} replace/>;
  }
  return <ProjectView key={p.id} state={state} p={p} client={client} works={components(state, p)} phase={phase} step={step} query={query}/>;
}

function ProjectView({ state, p, client, works, phase, step, query }: { state: Workspace; p: Project; client: Client; works: Work[]; phase?: string; step?: string; query: URLSearchParams }) {
  const navigate = useNavigate();
  const { accept, edit: editWs, flush, syncError } = useWorkspace();
  const [error, setError] = useState('');
  const review = reviewOf(state, p);
  const lockedImpl = implementationLocked(state, p);
  let ph: Phase = (phases as string[]).includes(phase ?? '') ? phase as Phase : 'idea';
  if (ph === 'deliver' && lockedImpl) { ph = 'sell'; step = 'proposal'; }
  const ids = phaseSteps[ph].map(s => s.id);
  let st = step && ids.includes(step) ? step : ids[0];
  if (!works.length && ph !== 'idea') { ph = 'idea'; st = 'idea'; }
  const stage = stageOfRoute(ph, st);
  const comps = works.map(w => ({ templateId: w.templateId, caps: w.config.capabilities, systems: w.config.systems }));
  const answers = { ...client.answers, ...p.answers };
  const questions = discoveryQuestions(baseFacts(client), answers, comps);
  const w = works.find(x => x.id === (query.get('c') ?? p.component)) ?? works[0];
  const t = w && templateById(w.templateId);

  const href = (to: Phase, toStep?: string, nav: Nav = {}) => {
    const q: string[] = [];
    const c = nav.c ?? (works.length > 1 && toStep && perComponent.includes(toStep) ? w?.id : undefined);
    if (c && works.length > 1) q.push('c=' + encodeURIComponent(c));
    if (nav.focus) q.push('focus=' + encodeURIComponent(nav.focus));
    return `/projects/${p.id}/${to}` + (toStep ? '/' + toStep : '') + (q.length ? '?' + q.join('&') : '');
  };
  const go = (to: Phase, toStep?: string, nav?: Nav) => { flush(); navigate(href(to, toStep, nav)); window.scrollTo({ top: 0 }); };
  const link = (path = '') => '/' + path.replace(/^\//, '');
  const edit: Edit = fn => editWs(p.id, fn);
  const editP: P['editP'] = fn => edit(s => { const x = s.projects?.find(y => y.id === p.id); if (x) { fn(x, s); x.updatedAt = now(); } });
  const editClient: P['editClient'] = patch => edit(s => { const c = s.clients.find(y => y.id === client.id); if (c) Object.assign(c, patch); });
  const changeWork = (id: string): Change => fn => edit(s => { const x = s.work.find(y => y.id === id); if (x) { fn(x); x.updatedAt = now(); } });
  const changeScope: P['changeScope'] = (id, describe, fn) => {
    // Computed on the current state first, so the description is returned synchronously as in v34.
    const cur = state.work.find(y => y.id === id);
    if (!cur) return '';
    const probe = structuredClone(cur);
    const before = structuredClone(cur.config);
    fn(probe); syncEffort(probe);
    const text = describe(before, probe);
    edit(s => {
      const x = s.work.find(y => y.id === id);
      const pr = s.projects?.find(y => y.id === p.id);
      if (!x || !pr) return;
      const b = structuredClone(x.config);
      fn(x); syncEffort(x); x.updatedAt = now();
      recordChange(pr, x, text, b);
    });
    return text;
  };
  const act: P['act'] = async run => {
    try { const dto = await run(); accept(dto); setError(''); return dto; }
    catch (e) { setError((e as Error).message); throw e; }
  };

  // Remembers where the agency is, so the project and the workspace root reopen there. Only the position; gates are the server's.
  // Every opening counts as a visit (the root opens the project visited last), so the first run always records it.
  const visited = useRef(false);
  useEffect(() => {
    if (visited.current && p.lastRoute === ph + '/' + st && (!w || p.component === w.id)) return;
    visited.current = true;
    edit(sx => { const x = sx.projects?.find(y => y.id === p.id); if (x) { rememberRoute(x, ph, st); if (w) x.component = w.id; } });
  }, [ph, st, w?.id]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [ph, st]);
  const phone = useMedia('(max-width: 767px)');
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const ctx: P = { state, p, client, works, w, t, phase: ph, step: st, query, href, go, act, questions, edit, editP, editClient, changeWork, changeScope, link, mode: 'workspace', flush };
  const keep = new URLSearchParams(query);
  if (!(works.length > 1 && perComponent.includes(st))) keep.delete('c');
  const canonical = `/projects/${p.id}/${ph}/${st}` + qs(keep);
  const showSwitch = works.length > 1 && perComponent.includes(st);
  const stages = stageStatus(state, p);
  const Page = stepPages[ph]?.[st] ?? StepPending;
  const latest = latestProposal(p);
  /** Until Pitch is rebuilt, its page shows the client's reply once the version is shared, and Something changed opens the revision. */
  const sellSub = st === 'proposal' ? (query.get('panel') === 'changed' || p.revision ? 'revision' : latest?.sharedAt && !p.agreement ? 'approval' : 'proposal') : st;
  const tabTo = (x: typeof navStages[number]) => href(x.phase, x.steps[0]);
  const blocked = (id: StageId) => !works.length && id !== 'idea';
  const menu: MenuItem[] = [
    { label: 'Something changed', onSelect: () => navigate(href('sell', 'proposal') + (href('sell', 'proposal').includes('?') ? '&' : '?') + 'panel=changed') },
    p.archived ? { label: 'Resume project', onSelect: () => editP(x => { delete x.archived; }) } : { label: 'Pause project', detail: 'Nothing is deleted', onSelect: () => editP(x => { x.archived = now(); }) },
    { label: 'Delete project', danger: true, onSelect: () => setConfirmDelete(true) },
  ];
  const remove = () => flush().then(() => act(() => deleteProjectApi(p.id))).then(() => navigate('/projects', { replace: true })).catch(() => setConfirmDelete(false));

  if (phase !== ph || step !== st) return <Navigate to={canonical} replace/>;
  return <PrimarySlot.Provider value={slot}><div className={'project p27 pv39 stage-' + stage} style={t ? { ['--hue' as string]: t.hue } : undefined}>
    <header className="pbar">
      <div className="pbar-start">
        <Link className="pbar-back" to="/projects"><ArrowLeft size={15} aria-hidden="true"/> Projects</Link>
        <p className="pbar-title"><strong>{client.name}</strong>{works.length > 0 && w && <span>{nameOf(w)}</span>}</p>
      </div>
      {phone ? <label className="pbar-select"><span>Stage:</span>
          <select value={stage} onChange={e => { const x = navStages.find(y => y.id === e.target.value)!; navigate(tabTo(x)); }}>
            {navStages.map(x => <option key={x.id} value={x.id} disabled={blocked(x.id)}>{x.label}{stages[x.id].done ? ' ✓' : ''}</option>)}
          </select></label>
        : <nav className="pbar-tabs" aria-label="Project stages"><ol>
          {navStages.map(x => { const s = stages[x.id]; const active = x.id === stage;
            const cls = (active ? 'on' : '') + (s.done ? ' done' : '') + (!s.reached ? ' later' : '');
            return <li key={x.id} className={cls}>
              {blocked(x.id) ? <span aria-disabled="true">{x.label}</span>
                : <Link to={tabTo(x)} aria-current={active ? 'page' : undefined}>{x.label}{s.done && <Check size={13} className="pbar-done" aria-hidden="true"/>}</Link>}
            </li>; })}
        </ol></nav>}
      <div className="pbar-end">
        <Menu label="More project actions" items={menu} className="pbar-more"><MoreHorizontal size={18} aria-hidden="true"/></Menu>
        <div className="pbar-primary" ref={setSlot}/>
      </div>
    </header>
    {(error || syncError) && <p className="banner" role="alert">{error || syncError + ' Your last change wasn’t saved; the page shows what is stored.'}</p>}
    {p.archived && <p className="notice pv39-paused"><CircleAlert size={15} aria-hidden="true"/> Paused on {fmtDate(p.archived)}. Nothing was deleted. <button type="button" className="btn-link sm" onClick={() => editP(x => { delete x.archived; })}>Resume project</button></p>}
    {stage === 'run' && <nav className="pv39-subtabs" aria-label="Run"><ul>{navStages.at(-1)!.steps.map(id => <li key={id}><Link to={href('live', id)} aria-current={id === st ? 'page' : undefined}>{runTabs[id]}</Link></li>)}</ul></nav>}
    <div className="phase-main">
      {w?.updating && ph !== 'live' && <p className="notice draft-note"><CircleAlert size={15}/> You’re preparing a new version. Live v{w.updating.from} keeps serving {client.name} until the new one is deployed and verified.
        <button type="button" className="btn-link sm" onClick={() => { const id = w.id; changeWork(id)(x => { discardUpdate(x); }); go('live', 'overview'); }}>Discard the update</button></p>}
      {review?.next && (ph === 'discover' || ph === 'sell') && sellSub !== 'revision' && <RevisionTrail steps={review.steps} kinds={review.kinds} version={review.version} at={review.steps.some(y => y.id === st) ? st as ReviewStep : undefined} href={s => href(reviewPhase(s), s)}/>}
      {showSwitch && <div className="comp-switch" role="tablist" aria-label="Solution">
        {works.map(x => { const xt = templateById(x.templateId)!; return <Link key={x.id} role="tab" aria-selected={x.id === w?.id} to={href(ph, st, { c: x.id })}><span className="swatch" style={{ background: xt.hue }} aria-hidden="true"/>{nameOf(x)}{runningInProduction(x) && <small>live</small>}</Link>; })}
      </div>}
      {ph === 'idea' ? (w && t && !query.has('compare') ? <ProjectIdea key={'idea' + w.id} {...ctx} w={w} t={t}/> : <Discover key="idea" {...ctx} step="solutions" questions={questions}/>)
        : ph === 'discover' ? <Discover key={st + w?.id} {...ctx} questions={questions}/>
        : ph === 'sell' ? <Sell key={sellSub} {...ctx} step={sellSub}/>
        : ph === 'deliver' && w && t ? <Deliver key={deliverySub(w, t) + w.id} {...ctx} step={deliverySub(w, t)} w={w} t={t}/>
        : ph === 'live' && w && t ? <Live key={st + w.id} {...ctx} step={liveSub[st] ?? st} w={w} t={t} live={Boolean(liveRelease(w))}/>
        : <Page key={st + (perComponent.includes(st) ? w?.id ?? '' : '')} {...ctx}/>}
    </div>
    <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${client.name}’s ${works.length && w ? nameOf(w) : 'project'}?`}>
      <p className="muted">This removes this project, its scope, prices and pitch versions. {client.name} and their other projects stay. It can’t be undone.</p>
      <div className="actions"><button type="button" className="btn-danger" onClick={remove}>Delete this project</button><button type="button" className="btn-ghost" autoFocus onClick={() => setConfirmDelete(false)}>Keep it</button></div>
    </Dialog>
  </div></PrimarySlot.Provider>;
}

/** Every project page opens with an outcome headline, and at most one line beneath it. */
export function Headline({ title, lede, children }: { title: ReactNode; lede?: ReactNode; children?: ReactNode }) {
  return <header className="p27-hl"><div><h1>{title}</h1>{lede && <p className="lede">{lede}</p>}</div>{children}</header>;
}

export function RevisionTrail({ steps, kinds, version, at, href }: { steps: { id: ReviewStep; done: boolean }[]; kinds: string[]; version: number; at: ReviewStep | undefined; href: (s: ReviewStep) => string }) {
  return <nav className="rv31-trail" aria-label={`Reviewing the changes for v${version}`}>
    <p><b>Reviewing requested changes</b><span>{kinds.join(' · ')}</span></p>
    <ol>
      <li className="done"><Check size={13} aria-hidden="true"/><span>Requested changes</span></li>
      {steps.map(s => <li key={s.id} className={(s.done ? 'done' : '') + (s.id === at ? ' here' : '')}>
        {s.done ? <Check size={13} aria-hidden="true"/> : <span className="dot" aria-hidden="true"/>}
        <Link to={href(s.id)} aria-current={s.id === at ? 'step' : undefined}>{s.id === 'proposal' ? `Proposal v${version}` : reviewLabel[s.id]}</Link>{s.done && <span className="sr-only"> (reviewed)</span>}
      </li>)}
    </ol>
  </nav>;
}

/** A page with nothing to show for this project yet. */
function StepPending({ phase, step }: P) {
  return <section>
    <Headline title={stageName[stageOfRoute(phase, step)]}/>
    <p className="muted">Nothing here yet.</p>
  </section>;
}
