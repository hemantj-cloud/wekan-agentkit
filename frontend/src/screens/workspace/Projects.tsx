import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowLeft, ArrowRight, Check, Plus, Search } from 'lucide-react';
import {
  components, findClient, hostOf, inferName, navStages, projectNext, resumeRoute, runningInProduction, stageIds, stageName, stageOfRoute, templateById,
  type StageId, type Workspace,
} from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { ApiError } from '../../api/client';
import { createProject } from '../../api/projects';

/** Projects in the order they need attention: problems first, then the closest to going live. Running ones last (v34 `projectRows`). */
export function projectRows(state: Workspace, archived = false) {
  return (state.projects ?? []).filter(p => Boolean(p.archived) === archived).map(p => {
    const works = components(state, p);
    const n = projectNext(state, p);
    const stage = stageOfRoute(n.phase, n.step);
    const running = works.length > 0 && works.every(runningInProduction) && n.phase === 'live' && n.label === 'Running smoothly';
    const waiting = n.waiting ? n.label : undefined;
    const alert = n.phase === 'live' && !running;
    const blocked = /^Fix/i.test(n.label);
    const client = state.clients.find(c => c.id === p.clientId)?.name ?? 'Client';
    return { p, n, stage, running, waiting, hold: false, alert, blocked, rank: running ? 9 : navStages.length - stageIds.indexOf(stage), client, hue: works[0] ? templateById(works[0].templateId)!.hue : 'var(--line)' };
  }).sort((x, y) => x.rank - y.rank || y.p.updatedAt.localeCompare(x.p.updatedAt));
}
export type ProjectRow = ReturnType<typeof projectRows>[number];
/** A project opens where the agency left it. */
export const projectHref = (x: ProjectRow) => '/projects/' + x.p.id + '/' + resumeRoute(x.p);

export function PhaseDots({ stage, live }: { stage: StageId; live?: boolean }) {
  const at = stageIds.indexOf(stage);
  return <span className={'p7' + (live ? ' live' : '')} role="img" aria-label={live ? 'Live' : stageName[stage] + ', stage ' + (at + 1) + ' of ' + stageIds.length}>
    {stageIds.map((x, i) => <i key={x} className={i < at || live ? 'done' : i === at ? 'now' : ''}/>)}</span>;
}

export const ProjectRowItem = ({ x }: { x: ProjectRow }) => <li>
  <Link to={projectHref(x)}><span className="swatch" style={{ background: x.hue }} aria-hidden="true"/><span className="grow"><strong>{x.p.name || 'New project'}</strong><small>{x.client}</small></span>
    <PhaseDots stage={x.stage} live={x.running}/><span className="muted">{x.running ? 'Running' : x.waiting ?? stageName[x.stage] + ' · ' + x.n.label}</span><ArrowRight size={16} aria-hidden="true"/></Link></li>;

/* ---------------- /projects ---------------- */

export function Projects() {
  const { data } = useWorkspace();
  const state = data!.state;
  const [query] = useSearchParams();
  const archived = query.has('archived');
  const rows = projectRows(state, archived);
  const [q, setQ] = useState('');
  const wanted = query.get('stage');
  const filter = (stageIds as string[]).includes(wanted ?? '') ? wanted as StageId : undefined;
  const term = q.trim().toLowerCase();
  const shown = rows.filter(x => (!filter || x.stage === filter) && (!term || (x.p.name + ' ' + x.client).toLowerCase().includes(term)));
  const archivedCount = (state.projects ?? []).filter(p => p.archived).length;
  return <section className="page">
    <div className="page-head"><div><h1>{archived ? 'Archived projects' : 'Projects'}</h1></div><div className="actions"><Link className="btn-ghost" to="/projects/new"><Plus size={16}/> New project</Link></div></div>
    {rows.length > 0 && <div className="proj-tools">
      <label className="search"><Search size={15} aria-hidden="true"/><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search projects or clients" aria-label="Search projects"/></label>
      <nav className="stage-filter" aria-label="Filter by stage">
        <Link to={'/projects' + (archived ? '?archived' : '')} aria-current={!filter ? 'page' : undefined}>All <small>{rows.length}</small></Link>
        {navStages.map(({ id, label }) => { const n = rows.filter(x => x.stage === id).length; return <Link key={id} to={'/projects?stage=' + id + (archived ? '&archived' : '')} aria-current={filter === id ? 'page' : undefined}>{label} <small>{n}</small></Link>; })}
      </nav></div>}
    {shown.length ? <ul className="rows">{shown.map(x => <ProjectRowItem key={x.p.id} x={x}/>)}</ul>
      : rows.length ? <p className="muted">{term ? `Nothing matches “${q.trim()}”.` : `No projects in ${stageName[filter!]}.`}</p>
      : archived ? <p className="muted">No archived projects.</p>
      : <div className="empty"><p>No projects yet.</p><Link className="btn-primary" to="/projects/new">New project</Link></div>}
    {(archivedCount > 0 || archived) && <p className="fine"><Link className="btn-link sm" to={archived ? '/projects' : '/projects?archived'}>{archived ? <><ArrowLeft size={13}/> Active projects</> : <><Archive size={13}/> Archived ({archivedCount})</>}</Link></p>}
  </section>;
}

/* ---------------- /projects/new ---------------- */

/** Starts a project for a client. `?first` follows the sample (Path B): a fresh real client, nothing carried over. `?template=` starts from a template; `?client=` preselects one. */
export function NewProject() {
  const { data, accept } = useWorkspace();
  const state = data!.state;
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const first = query.has('first');
  const t = templateById(query.get('template') ?? undefined);
  const preset = state.clients.find(c => c.id === query.get('client'));
  const [mode, setMode] = useState<'existing' | 'new'>(preset || (state.clients.length && !first) ? 'existing' : 'new');
  const [clientId, setClientId] = useState(preset?.id ?? '');
  const [website, setWebsite] = useState('');
  const [name, setName] = useState('');
  const [named, setNamed] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<{ field: 'client' | 'website' | 'name' | 'form'; text: ReactNode } | null>(null);
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const fail = (field: NonNullable<typeof error>['field'], text: ReactNode) => { setError({ field, text }); document.getElementById('np-' + field)?.focus(); };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    if (mode === 'existing' && !clientId) { fail('client', 'Choose a client, or switch to New client.'); return; }
    if (mode === 'new') {
      if (website.trim() && !hostOf(website)) { fail('website', 'That website doesn’t look right. Try something like example.com.'); return; }
      if (!name.trim() && !hostOf(website)) { fail('website', 'Add the client’s website, or type their name below.'); return; }
      const existing = findClient(state, { name: name.trim() || inferName(undefined, website), website });
      if (existing) { setError({ field: 'form', text: <>{existing.name} is already a client. <button type="button" className="btn-link sm" onClick={() => { setMode('existing'); setClientId(existing.id); setError(null); }}>Use {existing.name}</button></> }); return; }
    }
    busy.current = true; setSending(true);
    try {
      const dto = await createProject({ ...(mode === 'existing' ? { clientId } : { client: { name: named ? name.trim() : '', website: website.trim() } }), templateId: t?.id });
      accept(dto);
      navigate(dto.redirect!);
    } catch (err) {
      setError({ field: 'form', text: err instanceof ApiError ? err.message : 'Couldn’t start the project. Try again.' });
    } finally { busy.current = false; setSending(false); }
  }
  const switchTo = (m: typeof mode) => { setMode(m); setError(null); };
  const term = search.trim().toLowerCase();
  const sorted = [...state.clients].sort((x, y) => x.name.localeCompare(y.name));
  const found = sorted.filter(c => !term || (c.name + ' ' + c.website).toLowerCase().includes(term));
  const picked = state.clients.find(c => c.id === clientId);
  const inferred = !named && Boolean(name) && Boolean(hostOf(website));
  const err = (f: NonNullable<typeof error>['field']) => error?.field === f ? { 'aria-invalid': true, 'aria-describedby': 'np-' + f + '-error' } : {};
  const msg = (f: NonNullable<typeof error>['field']) => error?.field === f && <p className="field-error" id={'np-' + f + '-error'} role="alert">{error.text}</p>;
  return <section className="page new-project np28">
    <Link className="back" to={t ? '/templates/' + t.id : '/projects'}><ArrowLeft size={14}/> {t ? t.name : 'Projects'}</Link>
    <div className="np28-card">
      <h1>{first ? 'Let’s start with your client.' : t ? <>Who is the {t.name} for?</> : 'Who is this project for?'}</h1>
      {first && <p className="lede">Nothing from the sample carries over.</p>}
      <form onSubmit={submit} noValidate>
        {state.clients.length > 0 && <div className="segmented np28-seg" role="radiogroup" aria-label="Client">
          <button type="button" role="radio" aria-checked={mode === 'existing'} onClick={() => switchTo('existing')}>Existing client</button>
          <button type="button" role="radio" aria-checked={mode === 'new'} onClick={() => switchTo('new')}>New client</button></div>}
        {mode === 'existing' ? <div className="np28-pane" key="existing">
          <label className="search np28-search"><Search size={15} aria-hidden="true"/><input id="np-client" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${state.clients.length} clients`} aria-label="Search clients" {...err('client')}/></label>
          {found.length ? <ul className="pick-client" role="radiogroup" aria-label="Clients">{found.map(c => <li key={c.id} role="none">
            <button type="button" role="radio" aria-checked={clientId === c.id} onClick={() => { setClientId(c.id); setError(null); }}><span className="client-avatar" aria-hidden="true">{c.name.charAt(0).toUpperCase()}</span>
              <span className="grow"><strong>{c.name}</strong><small>{hostOf(c.website) || 'No website'}</small></span>{clientId === c.id && <Check size={16} aria-hidden="true"/>}</button></li>)}</ul>
            : <p className="np28-none">No client matches “{search.trim()}”. <button type="button" className="btn-link sm" onClick={() => { switchTo('new'); if (!hostOf(search)) { setName(search.trim()); setNamed(true); } else setWebsite(search.trim()); }}>Add it as a new client</button></p>}
          {msg('client')}
        </div> : <div className="np28-pane" key="new">
          <label className="np28-field"><span>Website</span><input id="np-website" autoFocus={first || !state.clients.length || undefined} value={website} inputMode="url" autoComplete="url" maxLength={300} placeholder="clientname.com" {...err('website')}
            onChange={e => { setWebsite(e.target.value); setError(null); if (!named) setName(hostOf(e.target.value) ? inferName(undefined, e.target.value) : ''); }}/></label>
          {msg('website')}
          <label className="np28-field"><span>Client name</span><input id="np-name" value={name} maxLength={120} placeholder="Taken from the website" {...err('name')}
            onChange={e => { setName(e.target.value); setNamed(e.target.value.trim() !== ''); setError(null); }}/></label>
          {inferred && <p className="np28-hint">Taken from the website. Change it if it’s not quite right.</p>}
          {msg('name')}
        </div>}
        {msg('form')}
        <button className="btn-primary lg np28-go" disabled={sending} aria-busy={sending || undefined}>{picked && mode === 'existing' ? <>Continue with {picked.name}</> : 'Continue'} <ArrowRight size={18}/></button>
      </form>
    </div>
  </section>;
}
