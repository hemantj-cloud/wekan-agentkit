import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Activity, ArrowLeft, ArrowRight, BadgeDollarSign, Check, CircleAlert, Hammer, PanelLeft, Search, type LucideIcon } from 'lucide-react';
import {
  baseFacts, components, discardUpdate, discoveryQuestions, implementationLocked, legacyPhase, liveRelease, nameOf, openQuestions, perComponent, phaseLabel, phaseOutcome, phaseSteps, phases,
  projectNext, recordChange, reviewLabel, reviewOf, reviewPhase, revisionOpen, runningInProduction, stepDone, syncEffort, templateById,
  type Client, type Config, type MutationDTO, type Phase, type Project, type ReviewStep, type Template, type Work, type Workspace,
} from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { NotFoundPage } from '../workspace/parts';
import { Discover } from '../../v34/Discover';
import { Sell } from '../../v34/Sell';
import { Deliver } from '../../v34/Deliver';
import { Live } from '../../v34/Live';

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

const icon: Record<Phase, LucideIcon> = { discover: Search, sell: BadgeDollarSign, deliver: Hammer, live: Activity };
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Steps that need a chosen solution. */
const needsSolution = (ph: Phase, step: string) => ph !== 'discover' || step === 'scope';

function useMedia(q: string) {
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setOn(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}

/** `/projects/:id/:phase/:step`: the project in its four stages (v34 `Project.tsx`). */
export function ProjectRoute() {
  const { id = '', phase, step } = useParams();
  const [query] = useSearchParams();
  const { data } = useWorkspace();
  const state = data!.state;
  const p = state.projects?.find(x => x.id === id);
  const client = p && state.clients.find(c => c.id === p.clientId);
  if (!p || !client) return <NotFoundPage title="Project not found" back="/projects" backLabel="All projects"/>;
  const old = phase ? legacyPhase(phase, step) : undefined;
  if (old) return <Navigate to={`/projects/${p.id}/${old.phase}/${old.step}` + (query.toString() ? '?' + query : '')} replace/>;
  return <ProjectView key={p.id} state={state} p={p} client={client} works={components(state, p)} phase={phase} step={step} query={query}/>;
}

function ProjectView({ state, p, client, works, phase, step, query }: { state: Workspace; p: Project; client: Client; works: Work[]; phase?: string; step?: string; query: URLSearchParams }) {
  const navigate = useNavigate();
  const { accept, edit: editWs, flush, syncError } = useWorkspace();
  const [error, setError] = useState('');
  const next = projectNext(state, p);
  const review = reviewOf(state, p);
  const lockedImpl = implementationLocked(state, p);
  let asked = (phases as string[]).includes(phase ?? '') ? phase as Phase : p.phase;
  if (asked === 'deliver' && lockedImpl) { asked = 'sell'; step = 'approval'; }
  /** The requested-changes page sits under Client approval and isn't in the stage list. */
  const ids = [...phaseSteps[asked].map(s => s.id), ...(asked === 'sell' && revisionOpen(p) ? ['revision'] : [])];
  const remembered = asked === p.phase && p.step && ids.includes(p.step) ? p.step : undefined;
  let ph = asked;
  let st = step && ids.includes(step) ? step : remembered ?? (next.phase === ph ? next.step : ids[0]);
  if (!works.length && needsSolution(ph, st)) { ph = 'discover'; st = 'solutions'; }
  const comps = works.map(w => ({ templateId: w.templateId, caps: w.config.capabilities, systems: w.config.systems }));
  const answers = { ...client.answers, ...p.answers };
  const questions = discoveryQuestions(baseFacts(client), answers, comps);
  const open = openQuestions(baseFacts(client), answers, comps, p.skipped);
  if (ph === 'discover' && st === 'questions' && !questions.length) st = 'understanding';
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

  // Remembers where the agency is, so the project reopens there. Only the position; gates are the server's.
  useEffect(() => {
    if (p.phase === ph && (p.step ?? '') === st && (!w || p.component === w.id)) return;
    // Sent with the next sync (v34 stores the position with the project); it may name a solution created in the same edit.
    edit(sx => { const x = sx.projects?.find(y => y.id === p.id); if (x) { x.phase = ph; if (ids.includes(st) && st !== 'revision') x.step = st; if (w) x.component = w.id; } });
  }, [ph, st, w?.id]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [ph, st]);
  const drawer = useMedia('(max-width: 1100px)');
  const [hidden, setHidden] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => { setDrawerOpen(false); }, [ph, st, drawer]);
  useEffect(() => {
    if (!drawerOpen) return;
    document.querySelector<HTMLElement>('#project-stages a[aria-current="page"], #project-stages a')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDrawerOpen(false); toggle.current?.focus(); } };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const ctx: P = { state, p, client, works, w, t, phase: ph, step: st, query, href, go, act, questions, edit, editP, editClient, changeWork, changeScope, link, mode: 'workspace', flush };
  const keep = new URLSearchParams(query);
  if (!(works.length > 1 && perComponent.includes(st))) keep.delete('c');
  const canonical = `/projects/${p.id}/${ph}/${st}` + (keep.toString() ? '?' + keep.toString().replace(/=(&|$)/g, '$1') : '');
  const atNext = next.phase === ph && next.step === st;
  const showSwitch = works.length > 1 && perComponent.includes(st);
  const status = (x: Phase, s: string) => x === 'discover' && s === 'questions' ? questions.length > 0 && !open.length : stepDone(state, p, x, s);
  const stepLabel = st === 'revision' ? 'Requested changes' : phaseSteps[ph].find(s => s.id === st)?.label ?? '';
  const navShown = drawer ? drawerOpen : !hidden;
  const toggleNav = () => { if (drawer) setDrawerOpen(o => !o); else setHidden(h => !h); };
  const Page = stepPages[ph]?.[st] ?? StepPending;

  if (phase !== ph || step !== st) return <Navigate to={canonical} replace/>;
  return <div className={'project p27' + (navShown && !drawer ? '' : ' stages-off')} style={t ? { ['--hue' as string]: t.hue } : undefined}>
    <header className="p27-head">
      <button type="button" ref={toggle} className={'stage-toggle' + (navShown ? ' on' : '')} aria-controls="project-stages" aria-expanded={navShown} onClick={toggleNav} title={navShown ? 'Hide project stages' : 'Show project stages'}>
        <PanelLeft size={17} aria-hidden="true"/><span className="sr-only">{navShown ? 'Hide project stages' : 'Show project stages'}</span>
        {!navShown && <span className="stage-now" aria-hidden="true">{phaseLabel[ph]}<small>{stepLabel}</small></span>}
      </button>
      <div className="p27-title">
        <span className="st-fav" aria-hidden="true">{client.name.charAt(0).toUpperCase()}</span>
        <div><p className="p27-crumbs"><Link className="back" to="/projects"><ArrowLeft size={13} aria-hidden="true"/> Projects</Link><span aria-hidden="true">/</span>
          <Link className="p27-client" to={'/clients/' + client.id}>{client.name}</Link></p>
          <p className="p27-name">{works.length ? p.name : 'New project'}</p></div>
      </div>
      {!atNext && !p.archived && !(next.phase === 'live' && ph === 'live') && <Link className="ph-next" to={href(next.phase, next.step)}><small>Next</small><strong>{next.label}</strong><ArrowRight size={15} aria-hidden="true"/></Link>}
    </header>
    {(error || syncError) && <p className="banner" role="alert">{error || syncError + ' Your last change wasn’t saved; the page shows what is stored.'}</p>}
    {p.archived && <p className="notice"><CircleAlert size={15}/> Archived on {fmtDate(p.archived)}. Nothing was deleted.</p>}
    <div className="project-body">
      {drawer && drawerOpen && <button type="button" className="stage-scrim" aria-label="Close project stages" onClick={() => setDrawerOpen(false)}/>}
      <nav id="project-stages" className={'phase-nav p27-nav' + (drawer ? ' drawer' : '')} aria-label="Project stages" hidden={!navShown}><ol>
        {phases.map(x => { const Icon = icon[x]; const active = x === ph; const doneAll = phaseSteps[x].length > 0 && x !== 'live' && phaseSteps[x].every(s => status(x, s.id));
          const target = x === next.phase ? next.step : x === 'live' ? 'overview' : phaseSteps[x].find(s => !status(x, s.id))?.id ?? phaseSteps[x][0].id;
          const waiting = x === 'deliver' && lockedImpl;
          const locked = (!works.length && x !== 'discover') || waiting;
          return <li key={x} className={(active ? 'active' : '') + (doneAll ? ' done' : '') + (locked ? ' locked' : '')}>
            {locked ? <span className="pn-stage" aria-disabled="true" title={waiting ? 'Waiting for approval of the revised proposal' : phaseOutcome[x] + ' · Choose a solution first'}><Icon size={16} aria-hidden="true"/><span>{phaseLabel[x]}</span></span>
              : <Link to={href(x, target)} aria-current={active ? 'step' : undefined} title={phaseOutcome[x]}><Icon size={16} aria-hidden="true"/><span>{phaseLabel[x]}</span>{doneAll && !active && <Check size={14} className="pn-done" aria-label="Done"/>}</Link>}
            {active && <ul>{phaseSteps[x].map(s => {
              const done = status(x, s.id) && s.id !== st;
              const skip = x === 'discover' && s.id === 'questions' && !questions.length;
              const blocked = !works.length && needsSolution(x, s.id);
              return <li key={s.id} className={(done ? 'done' : '') + (x === 'live' && ['analytics', 'monitoring', 'usage'].includes(s.id) ? ' group-end' : '')}>
                {skip ? <span className="pn-skip" title="Nothing needed clarifying">{s.label}<small>Not needed</small></span>
                  : blocked ? <span className="pn-skip">{s.label}</span>
                  : <Link to={href(x, s.id)} aria-current={s.id === st || (st === 'revision' && s.id === 'approval') ? 'page' : undefined}>{s.label}{done && <Check size={12} aria-label="Done"/>}</Link>}
              </li>; })}</ul>}
          </li>; })}
      </ol></nav>
      <div className="phase-main">
        {w?.updating && ph !== 'live' && <p className="notice draft-note"><CircleAlert size={15}/> You’re preparing a new version. Live v{w.updating.from} keeps serving {client.name} until the new one is deployed and verified.
          <button type="button" className="btn-link sm" onClick={() => { const id = w.id; changeWork(id)(x => { discardUpdate(x); }); go('live', 'overview'); }}>Discard the update</button></p>}
        {review?.next && (ph === 'discover' || ph === 'sell') && st !== 'revision' && <RevisionTrail steps={review.steps} kinds={review.kinds} version={review.version} at={review.steps.some(y => y.id === st) ? st as ReviewStep : undefined} href={s => href(reviewPhase(s), s)}/>}
        {showSwitch && <div className="comp-switch" role="tablist" aria-label="Solution">
          {works.map(x => { const xt = templateById(x.templateId)!; return <Link key={x.id} role="tab" aria-selected={x.id === w?.id} to={href(ph, st, { c: x.id })}><span className="swatch" style={{ background: xt.hue }} aria-hidden="true"/>{nameOf(x)}{runningInProduction(x) && <small>live</small>}</Link>; })}
        </div>}
        {ph === 'discover' ? <Discover key={st + (st === 'scope' ? w?.id : '')} {...ctx} questions={questions}/>
          : ph === 'sell' ? <Sell key={st} {...ctx}/>
          : ph === 'deliver' && w && t ? <Deliver key={st + w.id} {...ctx} w={w} t={t}/>
          : ph === 'live' && w && t ? <Live key={st + w.id} {...ctx} w={w} t={t} live={Boolean(liveRelease(w))}/>
          : <Page key={st + (perComponent.includes(st) ? w?.id ?? '' : '')} {...ctx}/>}
      </div>
    </div>
  </div>;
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

/**
 * A step whose page isn't rebuilt yet. Delivery steps still open in the solution view they had before projects; the
 * others say what the step is for. Replaced step by step in M36–M39.
 */
function StepPending({ phase, step }: P) {
  const label = phaseSteps[phase].find(s => s.id === step)?.label ?? 'Requested changes';
  return <section>
    <Headline title={label} lede={phaseOutcome[phase]}/>
    <p className="muted">This step is being rebuilt for projects.</p>
  </section>;
}
