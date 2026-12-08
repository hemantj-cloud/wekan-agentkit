import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Download, ExternalLink, FileUp, Globe, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  capabilitiesFor, csvParse, estimateFor, health, hostOf, liveRelease, needs, workNextStep, siteSource, workStageFor, workStageLabel, templateById, xlsxRows,
  type Estimate, type ImportDTO, type Progress, type SiteRead, type Template,
} from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { useStatus } from '../../app/status';
import { ApiError } from '../../api/client';
import { addClient, deleteClient, importClients, patchClient, readClientSite, startWork } from '../../api/clients';
import { emptyProgress, Opportunities, rankedFor, surfaceNoun } from '../Opportunity';
import { Dialog, Flash, SameSiteHint, sameSiteText, Status, useFlash } from '../ui';
import { NotFoundPage, Progress7, solutionPath } from './parts';

/* ---------------- /clients ---------------- */

export function Clients() {
  const { data, reload } = useWorkspace();
  const { state, matches } = data!;
  const [flash, setFlash] = useFlash(6000);
  const file = useRef<HTMLInputElement>(null);
  const [staged, setStaged] = useState<{ source: string; rows: string[][]; preview: ImportDTO } | null>(null);
  const [busy, setBusy] = useState(false);
  async function onFile(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      if (f.size > 2_000_000) throw new Error('size');
      const rows = /\.xlsx$/i.test(f.name) ? await xlsxRows(await f.arrayBuffer()) : csvParse(await f.text());
      const preview = await importClients(rows.slice(0, 2000).map(r => r.slice(0, 40).map(v => String(v).slice(0, 1000))), true);
      if (preview.error) setFlash(preview.error);
      else setStaged({ source: f.name, rows, preview });
    } catch (e) {
      setFlash(e instanceof ApiError ? e.message : (e as Error).message === 'size' ? 'That file is over 2 MB. Split it into smaller files.' : 'That file couldn’t be read. Use a CSV or XLSX file with a “name” column.');
    } finally { setBusy(false); if (file.current) file.current.value = ''; }
  }
  async function confirmImport() {
    if (!staged || busy) return;
    setBusy(true);
    try {
      const r = await importClients(staged.rows, false);
      await reload();
      setFlash(`Imported ${r.added} client${r.added === 1 ? '' : 's'}.${r.duplicates ? ' ' + r.duplicates + ' already in your list.' : ''}${r.skipped ? ' ' + r.skipped + ' row(s) without a name skipped.' : ''}`);
      setStaged(null);
    } catch (e) { setFlash((e as Error).message); }
    finally { setBusy(false); }
  }
  const fresh = staged?.preview.clients.filter(c => !c.duplicateOf).length ?? 0;
  return <section className="page">
    <div className="page-head"><div><h1>Clients</h1></div>
      <div className="actions"><Link className="btn-primary" to="/clients/new"><Plus size={16}/> Add client</Link></div></div>
    <Flash message={flash}/>
    {state.clients.length ? <ul className="rows client-rows">{state.clients.map(c => {
      const work = state.work.filter(w => w.clientId === c.id);
      const live = work.filter(w => liveRelease(w));
      const attention = work.some(w => health(w).state === 'attention' || health(w).state === 'usage');
      const best = !work.length && matches[c.id] ? templateById(matches[c.id].templateId) : undefined;
      return <li key={c.id}><Link to={'/clients/' + c.id}>
        <span className="client-avatar" aria-hidden="true">{c.name.charAt(0).toUpperCase()}</span>
        <span className="grow"><strong>{c.name}</strong><small>{hostOf(c.website) || 'No website'}{c.origin === 'imported' ? ' · imported' : ''}</small></span>
        <span className="muted">{work.length ? `${work.length} solution${work.length === 1 ? '' : 's'}${live.length ? ' · ' + live.length + ' live' : ''}` : best ? 'Fits ' + best.name : 'No opportunity yet'}</span>
        {attention ? <Status tone="warn">Needs attention</Status> : live.length ? <Status tone="ok">Live</Status> : null}
        <ArrowRight size={16} aria-hidden="true"/></Link></li>; })}</ul>
      : <div className="empty"><p>No clients yet. Add one, or import a CSV or XLSX file with a “name” column.</p></div>}
    <div className="quiet-actions">
      <button className="btn-ghost sm" disabled={busy} aria-busy={busy} onClick={() => file.current?.click()}>{busy && !staged ? <Loader2 size={15} className="spin"/> : <FileUp size={15}/>} Import CSV or XLSX</button>
      <input ref={file} type="file" accept=".csv,.xlsx,text/csv" hidden aria-label="Import clients file" onChange={e => onFile(e.target.files?.[0])}/>
      {state.clients.length > 0 && <a className="btn-ghost sm" href="/api/clients/export.csv" download><Download size={15}/> Export CSV</a>}
    </div>
    <Dialog open={Boolean(staged)} onClose={() => setStaged(null)} title="Review the import">
      {staged && <>
        <p className="muted">{staged.source}. Nothing is added until you confirm.</p>
        <ul className="import-preview">{staged.preview.clients.map((c, i) => <li key={i} className={c.duplicateOf ? 'dup' : ''}><strong>{c.name}</strong><small>{hostOf(c.website) || 'No website'}{c.duplicateOf ? ' · already in your clients, will be skipped' : c.sameSite.length ? ' · ' + sameSiteText(c.sameSite, hostOf(c.website)) : ''}</small></li>)}</ul>
        {staged.preview.skipped > 0 && <p className="hint">{staged.preview.skipped} row(s) without a name will be skipped.</p>}
        <div className="actions"><button className="btn-primary" disabled={busy || !fresh} aria-busy={busy} onClick={confirmImport}>Import {fresh} client{fresh === 1 ? '' : 's'}</button><button className="btn-ghost" onClick={() => setStaged(null)}>Cancel</button></div>
      </>}
    </Dialog>
  </section>;
}

/* ---------------- /clients/add?template= ---------------- */

export function AddClient() {
  const [params] = useSearchParams();
  const t = templateById(params.get('template') ?? undefined);
  const { data, accept } = useWorkspace();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<ReactNode>('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) { setError('Add the client’s name.'); return; }
    if (website.trim() && !hostOf(website)) { setError('That website doesn’t look right. Try something like example.com.'); return; }
    setBusy(true);
    try {
      const r = await addClient({ name: name.trim(), website: website.trim(), templateId: t?.id });
      accept(r);
      navigate(r.redirect!);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === 'DUPLICATE' && typeof err.details.clientId === 'string') setError(<>{err.message} <Link to={'/clients/' + err.details.clientId}>Open it</Link></>);
      else setError((err as Error).message);
    }
  }
  return <section className="page narrow">
    <Link className="back" to={t ? '/templates/' + t.id : '/clients'}>← Back</Link>
    <h1>{t ? 'Who is the ' + t.name + ' for?' : 'Add a client'}</h1>
    <p className="lede">We read the public homepage to suggest opportunities. Nothing is sent to the client.</p>
    <form className="entry-box" onSubmit={submit} noValidate>
      <label><span>Client name</span><input autoFocus value={name} onChange={e => { setName(e.target.value); setError(''); }} placeholder="Corner Bakery" maxLength={120}/></label>
      <label><span>Website <small>Optional</small></span><input value={website} onChange={e => { setWebsite(e.target.value); setError(''); }} placeholder="cornerbakery.com" inputMode="url" maxLength={300}/></label>
      <SameSiteHint clients={data?.state.clients ?? []} name={name} website={website}/>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-primary lg" disabled={busy} aria-busy={busy}>{t ? 'Add client and start building' : 'Add client and find opportunities'} <ArrowRight size={18}/></button>
    </form>
  </section>;
}

/* ---------------- /clients/:clientId ---------------- */

function SiteSummary({ site, reading, reread, hasWebsite }: { site?: SiteRead; reading: boolean; reread: () => void; hasWebsite: boolean }) {
  if (reading) return <p className="muted"><Loader2 size={14} className="spin"/> Reading their homepage…</p>;
  if (!site) return <p className="muted">{hasWebsite ? 'Not read yet.' : 'No website to read.'} Add what they need below.</p>;
  const label = site.status === 'read' ? siteSource(site) : site.status === 'unavailable' ? 'Homepage reading unavailable' : 'Couldn’t read the homepage';
  return <div className="site-summary">
    <small>{label}{site.at && site.status === 'read' ? ' · ' + new Date(site.at).toLocaleDateString() : ''}</small>
    {site.status === 'read' ? <>
      {site.title && <strong>{site.title}</strong>}
      {site.description && <p>{site.description}</p>}
      {site.tech && site.tech.length > 0 && <p className="tags">{site.tech.map(x => <span key={x.name} className="tag">{x.name}</span>)}</p>}
    </> : <p className="muted">{site.error || 'Tell us what they need instead.'}</p>}
    {hasWebsite && <button className="btn-link sm" onClick={reread}>Read again</button>}
  </div>;
}

export function ClientDetail() {
  const { clientId = '' } = useParams();
  const { data, accept } = useWorkspace();
  const status = useStatus();
  const navigate = useNavigate();
  const { state } = data!;
  const client = state.clients.find(c => c.id === clientId);
  const [templateId, setTemplateId] = useState('');
  const [caps, setCaps] = useState<Record<string, string[]>>({});
  const [estimates, setEstimates] = useState<Record<string, Estimate>>({});
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const starting = useRef(false);
  const host = client ? hostOf(client.website) : '';
  // Read the homepage once when it hasn't been read (e.g. imported clients), and again on request.
  useEffect(() => {
    if (!client || !host || (client.site && !tick)) return;
    const controller = new AbortController();
    setReading(true);
    readClientSite(client.id, controller.signal).then(accept).catch(e => { if ((e as Error).name !== 'AbortError') setError((e as Error).message); })
      .finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => { controller.abort(); setReading(false); };
  }, [client?.id, host, tick]);
  if (!client) return <NotFoundPage title="Client not found" back="/clients" backLabel="Back to clients"/>;
  const c = client;
  const work = state.work.filter(w => w.clientId === c.id);
  const { recommended } = rankedFor(c);
  const fresh = recommended.filter(m => !work.some(w => w.templateId === m.template.id));
  const shownId = templateId || fresh[0]?.template.id || '';
  const edit = (body: Parameters<typeof patchClient>[1]) => patchClient(c.id, body).then(accept).catch(e => setError((e as Error).message));
  async function begin(t: Template) {
    const existing = work.find(w => w.templateId === t.id);
    if (existing) { navigate(solutionPath(existing)); return; }
    if (starting.current) return;
    starting.current = true;
    try {
      const r = await startWork({ clientId: c.id, templateId: t.id, estimate: estimates[t.id], capabilities: caps[t.id], progress: progress[t.id], problem: problems[t.id] });
      accept(r);
      navigate(r.redirect!);
    } catch (e) { starting.current = false; setError((e as Error).message); }
  }
  async function remove() {
    try { accept(await deleteClient(c.id)); status(c.name + ' removed.'); navigate('/clients', { replace: true }); }
    catch (e) { setConfirm(false); setError((e as Error).message); }
  }
  return <section className="page client-page">
    <Link className="back" to="/clients">← Clients</Link>
    <div className="page-head"><div><h1>{c.name}</h1>{host && <p className="lede"><a href={'https://' + host} target="_blank" rel="noreferrer"><Globe size={14}/> {host} <ExternalLink size={12}/></a></p>}</div>
      {work.some(w => liveRelease(w)) && <Link className="btn-ghost sm" to={'/billing/' + c.id}>Billing for {c.name}</Link>}</div>
    {error && <p className="field-error" role="alert">{error}</p>}
    {work.length > 0 && <><h2 className="section-title">Solutions</h2><ul className="rows">{work.map(w => { const t = templateById(w.templateId); if (!t) return null; const live = liveRelease(w); return <li key={w.id}>
      <Link to={solutionPath(w)}><span className="swatch" style={{ background: t.hue }} aria-hidden="true"/><span className="grow"><strong>{t.name}</strong><small>{live ? 'Live v' + live.version : workStageLabel[workStageFor(w)]}</small></span><Progress7 w={w}/><span className="muted">{workNextStep(w)}</span><ArrowRight size={16} aria-hidden="true"/></Link></li>; })}</ul></>}
    <details className="client-facts-panel">
      <summary>What we know about {c.name}</summary>
      <div className="client-facts">
        <div><h3>From their website</h3><SiteSummary site={c.site} reading={reading} reread={() => setTick(n => n + 1)} hasWebsite={Boolean(host)}/></div>
        <div><h3>What they need</h3>
          <div className="chip-set" role="group" aria-label="What they need">{needs.map(n => <button key={n.id} className={'chip' + (c.told.includes(n.id) ? ' on' : '')} aria-pressed={c.told.includes(n.id)} onClick={() => edit({ told: c.told.includes(n.id) ? c.told.filter(x => x !== n.id) : [...c.told, n.id] })}>{n.label}</button>)}</div>
          <label className="mini-field"><span>Notes</span><textarea key={c.note} rows={3} maxLength={5000} defaultValue={c.note} onBlur={e => { const v = e.target.value; if (v !== c.note) edit({ note: v }); }}/></label>
        </div>
      </div>
    </details>
    {reading && !c.site ? <div className="block" aria-busy="true"><p className="muted"><Loader2 size={14} className="spin"/> Reading their homepage…</p></div>
      : <Opportunities client={c} templateId={shownId} onTemplate={setTemplateId}
        heading={<h2 className="opp-title sm">{fresh.length ? <>Opportunities for {c.name}</> : work.length ? <>No other clear opportunity</> : <>No clear opportunity yet</>}</h2>}
        capsFor={t => caps[t.id] ?? work.find(w => w.templateId === t.id)?.config.capabilities ?? capabilitiesFor(t, c)} onCaps={(t, ids) => setCaps(x => ({ ...x, [t.id]: ids }))}
        estimateFor={t => estimates[t.id] ?? work.find(w => w.templateId === t.id)?.estimate ?? estimateFor(t, c, state.agency)}
        progressFor={t => progress[t.id] ?? work.find(w => w.templateId === t.id)?.progress ?? emptyProgress()} onProgress={(t, p) => setProgress(x => ({ ...x, [t.id]: p }))}
        problemFor={t => problems[t.id] ?? work.find(w => w.templateId === t.id)?.problem} onProblem={(t, text) => setProblems(x => ({ ...x, [t.id]: text }))}
        cta={t => { const existing = work.find(w => w.templateId === t.id); return <button className="btn-primary xl" onClick={() => begin(t)}>{existing ? 'Open ' + c.name + '’s ' + surfaceNoun(t) : 'Save and continue with ' + c.name + '’s ' + surfaceNoun(t)} <ArrowRight size={20}/></button>; }}/>}
    {!work.some(w => liveRelease(w)) && <div className="quiet-actions"><button className="btn-link sm danger" onClick={() => setConfirm(true)}><Trash2 size={14}/> Remove {c.name}</button></div>}
    <Dialog open={confirm} onClose={() => setConfirm(false)} title={'Remove ' + c.name + '?'}>
      <p className="muted">This removes {c.name}, {work.length ? 'its ' + work.length + ' solution' + (work.length === 1 ? '' : 's') + ', ' : ''}notes and recorded expenses from your workspace. It can’t be undone.</p>
      <div className="actions"><button className="btn-danger" onClick={remove}>Remove client</button><button className="btn-ghost" autoFocus onClick={() => setConfirm(false)}>Keep it</button></div>
    </Dialog>
  </section>;
}
