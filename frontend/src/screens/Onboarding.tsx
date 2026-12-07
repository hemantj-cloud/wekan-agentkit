import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, FileText, Globe, Link2, Upload, X } from 'lucide-react';
import { framingFor, templateById, type Template } from '@agentkit/domain';
import { hostOf, isObserved, kindLabel, kindOf, rank, siteSource, type SiteRead } from '@agentkit/domain';
import { readSite } from '../api/onboarding';
import { Earnings } from './Earnings';
import { answerAt, questionAt, type Option } from '@agentkit/domain';
import { baseFacts, blankClient, builderFor, capabilitiesFor, demoClientFor, estimateFor, formatDuration, optionsFor, type Agency, type Client, type ClientFile, type Draft, type DraftStage } from '@agentkit/domain';
import { emptyProgress, Opportunities } from './Opportunity';
import { Demo } from './Demo';
import { economics, pct, usd } from '@agentkit/domain';
import { posterFor } from './Video';
import { Dialog, Dock, SameSiteHint, TopbarSlot, WeKanMark, reduceMotion } from './ui';
import { PRODUCT_NAME } from '../brand';

export { surfaceNoun, TemplatePicker } from './Opportunity';

const steps: { stage: DraftStage[]; label: string }[] = [
  { stage: ['client', 'reading'], label: 'Client' }, { stage: ['questions', 'extra'], label: 'Questions' },
  { stage: ['opportunities'], label: 'Opportunities' }, { stage: ['preview'], label: 'Preview' }, { stage: ['economics'], label: 'Economics' }, { stage: ['save'], label: 'Review' },
];

export function allowedStage(d: Draft, stage: DraftStage): boolean {
  if (stage === 'client') return true;
  if (!d.client.name.trim() || !hostOf(d.client.website)) return false;
  if (stage === 'reading') return true;
  if (!d.client.site) return false;
  if (stage === 'preview' || stage === 'economics') return Boolean(templateById(d.templateId));
  return true;
}

export type SaveDetails = { agency: string; owner: string };
/** Who is saving: anonymous visitors sign in with Google first; signed-in founders confirm their agency details. */
export type SaveAccount = { signedIn: boolean; email?: string; name?: string; agency?: string; owner?: string; signIn: () => void; error?: string };
type Update = (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void;
export type Go = (s: DraftStage, options?: { replace?: boolean }) => void;
type Props = {
  draft: Draft; agency: Agency; stage: DraftStage; setDraft: (fn: (d: Draft) => Draft) => void; go: Go; save: (details: SaveDetails) => Promise<void>; account?: SaveAccount;
  /** “workspace” is an authenticated agency adding a client: the same journey, without registration. */
  variant?: 'onboarding' | 'workspace';
  /** Reads the homepage for this draft (onboarding or the workspace intake endpoint). */
  readSite?: (website: string, signal?: AbortSignal) => Promise<SiteRead>;
  /** The workspace's saved clients, for the same-website hint (workspace variant only). */
  clients?: Client[];
};

/** Measures elapsed time while this tab is visible, from timestamps. Hidden time isn't counted. */
function useElapsedTime(flush: (ms: number) => void, stage: DraftStage) {
  const since = useRef<number | null>(document.visibilityState === 'visible' ? Date.now() : null);
  const take = () => { if (since.current === null) return 0; const t = Date.now(), ms = t - since.current; since.current = t; return ms; };
  const pending = () => since.current === null ? 0 : Date.now() - since.current;
  useEffect(() => {
    const out = () => { const ms = take(); if (ms) flush(ms); };
    const vis = () => { if (document.visibilityState === 'hidden') { out(); since.current = null; } else since.current = Date.now(); };
    addEventListener('visibilitychange', vis); addEventListener('pagehide', out);
    return () => { removeEventListener('visibilitychange', vis); removeEventListener('pagehide', out); };
  }, []);
  const shown = useRef(stage);
  useEffect(() => { if (shown.current === stage) return; shown.current = stage; const ms = take(); if (ms) flush(ms); }, [stage]);
  return pending;
}

const capsOf = (d: Draft, t: Template) => d.caps[t.id] ?? capabilitiesFor(t, d.client);
const estimateOf = (d: Draft, t: Template, agency: Agency) => d.estimates[t.id] ?? estimateFor(t, d.client, agency);
const nounOf = (d: Draft, t: Template) => framingFor(t, capsOf(d, t)).noun;

export function Onboarding({ draft, agency, stage, setDraft, go, save, account, variant = 'onboarding', readSite: read = readSite, clients }: Props) {
  const heading = useRef<HTMLDivElement>(null);
  const update: Update = patch => setDraft(d => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch), updatedAt: new Date().toISOString() }));
  const pending = useElapsedTime(ms => setDraft(d => ({ ...d, activeMs: (d.activeMs || 0) + ms })), stage);
  useEffect(() => {
    const h = heading.current?.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0 });
  }, [stage, stage === 'questions' ? draft.qStep : 0]);
  useEffect(() => {
    if (stage === 'opportunities' && draft.firstValueMs === undefined) update(d => ({ firstValueMs: (d.activeMs || 0) + pending() }));
    if (stage === 'economics' && !draft.economicsSeen) update({ economicsSeen: true });
  }, [stage]);
  const current = steps.findIndex(s => s.stage.includes(stage));
  const updateClient = (patch: Partial<Client>) => update(d => ({ client: { ...d.client, ...patch } }));
  const answers = draft.client.answers ?? {};
  function back() {
    if (stage === 'questions' && draft.qStep > 0) return update({ qStep: draft.qStep - 1 });
    if (stage === 'questions') return go('client');
    if (stage === 'extra') { update({ qStep: Math.max(0, Object.keys(answers).length - 1) }); return go('questions'); }
    const order: DraftStage[] = ['client', 'reading', 'questions', 'extra', 'opportunities', 'preview', 'economics', 'save'];
    let prev = order[Math.max(0, order.indexOf(stage) - 1)];
    if (stage === 'save' && !templateById(draft.templateId)) prev = 'opportunities';
    go(prev);
  }
  return <main className={'onboarding stage-' + stage + (variant === 'workspace' ? ' in-workspace' : '')} ref={heading} id="main" tabIndex={-1}>
    {stage !== 'client' && stage !== 'reading' && <TopbarSlot>
      <div className="ob-bar">
        <button className="back" onClick={back}><ArrowLeft size={15}/> Back</button>
        <nav className="progress" aria-label="Progress"><ol>{steps.map((s, i) =>
          <li key={s.label} className={i < current ? 'done' : i === current ? 'current' : ''} aria-current={i === current ? 'step' : undefined}>
            <span className="dot" aria-hidden="true">{i < current ? <Check size={10}/> : null}</span>{s.label}</li>)}</ol></nav>
        <span className="ob-client">{draft.client.name}</span>
      </div>
    </TopbarSlot>}
    {stage === 'client' && <ClientStep draft={draft} update={update} go={go} variant={variant} clients={clients}/>}
    {stage === 'reading' && <ReadingStep draft={draft} readHomepage={read} updateClient={updateClient} back={() => go('client')} next={() => { update({ qStep: 0 }); go('questions', { replace: true }); }}/>}
    {stage === 'questions' && <QuestionStep draft={draft} update={update} done={() => go('extra')}/>}
    {stage === 'extra' && <ExtraStep draft={draft} updateClient={updateClient} next={() => go('opportunities')}/>}
    {stage === 'opportunities' && <OpportunitiesStep draft={draft} agency={agency} update={update} next={() => go('preview')} economicsNow={() => go('economics')}/>}
    {stage === 'preview' && <PreviewStep draft={draft} next={() => go('economics')}/>}
    {stage === 'economics' && <EconomicsStep draft={draft} agency={agency} update={update} next={() => go('save')}/>}
    {stage === 'save' && <SaveStep draft={draft} agency={agency} pending={pending()} save={save} account={account} variant={variant}/>}
  </main>;
}

function ClientStep({ draft, update, go, variant, clients = [] }: { draft: Draft; update: Update; go: Go; variant: 'onboarding' | 'workspace'; clients?: Client[] }) {
  const [name, setName] = useState(draft.client.name);
  const [website, setWebsite] = useState(draft.client.website);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const resumed = draft.client.name || draft.client.website;
  function persist(n: string, w: string) {
    update(d => {
      const same = hostOf(w) === hostOf(d.client.website);
      return same ? { client: { ...d.client, name: n, website: w } }
        : { client: { ...blankClient(), name: n, website: w, createdAt: d.client.createdAt }, templateId: '', qStep: 0, estimates: {}, caps: {}, progress: {}, problems: {}, assembled: false, firstValueMs: undefined, economicsSeen: undefined };
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    if (!name.trim() && !hostOf(website)) return setError('Add your client’s name and website.');
    if (!name.trim()) return setError('Add your client’s name.');
    if (!hostOf(website)) return setError('That website doesn’t look right. Try something like clientname.com.');
    busy.current = true;
    go('reading');
  }
  return <section className="entry">
    <div className="entry-bg" aria-hidden="true"><i className="orb a"/><i className="orb b"/><i className="orb c"/><i className="orb d"/></div>
    {variant === 'onboarding' && <div className="entry-brand"><WeKanMark size={30}/><span>{PRODUCT_NAME.replace(/ AI Kit$/, '')} <b>AI Kit</b></span></div>}
    <div className="entry-copy">
      <h1>{variant === 'workspace' ? 'Who’s your next client?' : 'Start selling AI solutions to your clients.'}</h1>
      <p className="lede">Add a client and see what you could sell them.</p>
    </div>
    <form className="entry-box" onSubmit={submit} noValidate>
      <label className="input-field"><span>Client name</span><input value={name} maxLength={100} autoComplete="off" placeholder="Corner Bakery" aria-invalid={Boolean(error) && !name.trim()} onChange={e => { setName(e.target.value); setError(''); persist(e.target.value, website); }}/></label>
      <label className="input-field"><span>Client website</span><input value={website} maxLength={300} inputMode="url" autoComplete="off" placeholder="cornerbakery.com" aria-invalid={Boolean(error) && !hostOf(website)} onChange={e => { setWebsite(e.target.value); setError(''); persist(name, e.target.value); }}/></label>
      {variant === 'workspace' && <SameSiteHint clients={clients} name={name} website={website}/>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary xl block">Find opportunities <ArrowRight size={20}/></button>
      <p className="entry-assure">Only the public homepage is read. Nothing is sent to your client.</p>
    </form>
    <div className="entry-foot">
      {resumed && <span className="resume-note">Your progress is saved. You can come back to it from this browser.</span>}
    </div>
  </section>;
}

function siteSummary(site?: SiteRead) {
  const read = site?.status === 'read';
  return { read, failed: Boolean(site) && !read };
}

type Phase = 'render' | 'extract' | 'analyse' | 'done';
const phases: { id: Exclude<Phase, 'done'>; label: string }[] = [{ id: 'render', label: 'Opening the homepage' }, { id: 'extract', label: 'Extracting the content' }, { id: 'analyse', label: 'Analysing the business' }];

/** The website read, shown as it happens. Each phase finishes only when the real step has; the pauses just keep each one readable. */
function ReadingStep({ draft, readHomepage, updateClient, next, back }: { draft: Draft; readHomepage: NonNullable<Props['readSite']>; updateClient: (p: Partial<Client>) => void; next: () => void; back: () => void }) {
  const c = draft.client;
  const host = hostOf(c.website);
  const [retry, setRetry] = useState(0);
  const [phase, setPhase] = useState<Phase>('render');
  const moved = useRef(false);
  useEffect(() => {
    if (c.site) return;
    const controller = new AbortController();
    readHomepage(c.website, controller.signal).then(site => updateClient({ site })).catch(() => {});
    return () => controller.abort();
  }, [c.website, Boolean(c.site), retry]);
  const { read, failed } = siteSummary(c.site);
  useEffect(() => {
    if (!read) { setPhase('render'); return; }
    const quick = reduceMotion();
    const ids = [window.setTimeout(() => setPhase('extract'), quick ? 0 : 700), window.setTimeout(() => setPhase('analyse'), quick ? 0 : 1700), window.setTimeout(() => setPhase('done'), quick ? 50 : 2800)];
    return () => ids.forEach(clearTimeout);
  }, [read, retry]);
  useEffect(() => {
    if (phase !== 'done' || moved.current) return;
    const id = window.setTimeout(() => { moved.current = true; next(); }, reduceMotion() ? 400 : 1300);
    return () => clearTimeout(id);
  }, [phase]);
  const facts = baseFacts(c);
  const signals = rank(facts).flatMap(m => m.reasons.filter(isObserved)).filter((e, i, all) => all.findIndex(x => x.label === e.label) === i);
  const s = c.site;
  const bare = (q: string) => q.replace(/[“”…]/g, '').trim().toLowerCase();
  const hit = (text: string) => phase !== 'render' && phase !== 'extract' && signals.some(e => { const q = bare(e.quote); return q.length > 3 && (text.toLowerCase().includes(q) || q.includes(text.toLowerCase())); });
  const at = phases.findIndex(p => p.id === phase);
  const lines = read ? [s!.title || s!.siteName || host, s!.description, ...(s!.headings ?? []).slice(0, 4)].filter(Boolean) as string[] : [];
  return <section className="processing" aria-live="polite">
    <div className="entry-bg" aria-hidden="true"><i className="orb a"/><i className="orb b"/><i className="orb c"/><i className="orb d"/></div>
    <div className="proc-card" role="status">
      {!failed ? <>
        <div className={'proc-browser phase-' + phase}>
          <div className="browser-bar"><i/><i/><i/><span className="url"><Globe size={12}/>{host}</span></div>
          <div className="proc-page">
            {phase === 'render' && <div className="skeleton"><i className="w60"/><i className="w90"/><i className="w75"/><i className="w40"/><i className="w60"/></div>}
            {phase !== 'render' && <div className="page-text">{lines.map((l, i) => <span key={l} className={(i === 0 ? 'title' : 'h') + (hit(l) ? ' hit' : '')} style={{ ['--i' as string]: i }}>{l}</span>)}</div>}
            <i className="beam" aria-hidden="true"/>
          </div>
        </div>
        <h1>{phase === 'done' ? <>We’ve got a good understanding of {c.name}</> : <>Reading {host}</>}</h1>
        <ol className="proc-steps">{phases.map((p, i) => <li key={p.id} className={i < at || phase === 'done' ? 'done' : i === at ? 'on' : ''}>
          <span aria-hidden="true">{i < at || phase === 'done' ? <Check size={12}/> : null}</span>{p.label}{p.id === 'analyse' && (phase === 'done') && signals.length > 0 ? <em> · {kindLabel[kindOf(facts)].toLowerCase()}, {signals.length} signal{signals.length === 1 ? '' : 's'}</em> : null}</li>)}</ol>
        <p className="proc-note">{s ? siteSource(s) : 'Only the public homepage is read'}</p>
        {phase === 'done' && <button className="btn-link sm" onClick={() => { moved.current = true; next(); }}>Continue now <ArrowRight size={14}/></button>}
      </> : <>
        <div className="page-fail"><CircleAlert size={22}/></div>
        <h1>We couldn’t read {host}</h1>
        <p className="lede">{s!.error} We won’t guess. A few quick questions will do instead.</p>
        <div className="actions center"><button className="btn-ghost lg" onClick={() => { updateClient({ site: undefined }); setRetry(r => r + 1); }}>Try again</button><button className="btn-primary lg" onClick={next}>Answer a few questions <ArrowRight size={18}/></button></div>
        <button className="btn-link sm" onClick={back}>Change the website</button>
      </>}
    </div>
  </section>;
}

function QuestionStep({ draft, update, done }: { draft: Draft; update: Update; done: () => void }) {
  const c = draft.client;
  const facts = useMemo(() => baseFacts(c), [c.site, c.note, c.files, c.name, c.told]);
  const answers = c.answers ?? {};
  const step = Math.min(draft.qStep, Object.keys(answers).length);
  const q = questionAt(facts, answers, step);
  const existing = q ? answers[q.id] : undefined;
  const [choice, setChoice] = useState(existing ?? '');
  const [custom, setCustom] = useState(existing?.startsWith('custom:') ? existing.slice(7) : '');
  const busy = useRef(false);
  useEffect(() => { setChoice(existing ?? ''); setCustom(existing?.startsWith('custom:') ? existing.slice(7) : ''); busy.current = false; }, [q?.id, step]);
  useEffect(() => { if (!q) done(); }, [q?.id]);
  if (!q) return null;
  const value = choice === 'custom' ? (custom.trim() ? 'custom:' + custom.trim() : '') : choice;
  const { read } = siteSummary(c.site);
  function submit() {
    if (!value || busy.current) return;
    busy.current = true;
    const nextAnswers = answerAt(answers, step, q!.id, value);
    const following = questionAt(facts, nextAnswers, step + 1);
    update(d => ({ client: { ...d.client, answers: nextAnswers }, qStep: following ? step + 1 : step }));
    if (!following) done();
  }
  const pick = (o: Option) => setChoice(o.id);
  return <section className="question-stage">
    <div className="q-main">
      {step === 0 && <p className="q-intro">{read ? <>We’ve got a good understanding of {c.name}. A few quick answers will help us find the right opportunities.</> : <>We couldn’t read {c.name}’s website, so a few quick answers will help us find the right opportunities.</>}</p>}
      <div className="q-card" key={q.id}>
        <p className="q-count">Question {step + 1} <span>of up to 3</span></p>
        <h1>{q.prompt}</h1>
        <div className="q-options" role="radiogroup" aria-label={q.prompt}>
          {q.options.map(o => <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} className={'q-option' + (o.unsure ? ' unsure' : '')} onClick={() => pick(o)}>
            <span className="q-check" aria-hidden="true">{choice === o.id && <Check size={13}/>}</span>
            <span>{o.label}</span>
          </button>)}
          {q.custom && <div className={'q-option custom' + (choice === 'custom' ? ' on' : '')}>
            <span className="q-check" aria-hidden="true">{choice === 'custom' && <Check size={13}/>}</span>
            <input value={custom} maxLength={200} placeholder="Something else…" aria-label="Your own answer" onClick={() => { if (custom.trim()) setChoice('custom'); }} onChange={e => { setCustom(e.target.value); setChoice('custom'); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}/>
          </div>}
        </div>
        <div className="q-actions">
          {existing && existing !== value && value && <span className="hint">Changing this answer resets the questions after it.</span>}</div>
      </div>
      <Dock><button className="btn-primary xl" disabled={!value} onClick={submit}>Continue <ArrowRight size={20}/></button></Dock>
    </div>
  </section>;
}

const readable = /^(text\/|application\/(json|csv))/;
const normalLink = (s: string) => { const v = s.trim(); return /^https?:\/\//i.test(v) ? v : 'https://' + v; };

function ExtraStep({ draft, updateClient, next }: { draft: Draft; updateClient: (p: Partial<Client>) => void; next: () => void }) {
  const c = draft.client;
  const files = c.files ?? [];
  const links = c.links ?? [];
  const [drag, setDrag] = useState(false);
  const [link, setLink] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  async function add(list: FileList | null) {
    if (!list) return;
    setError('');
    const out: ClientFile[] = [];
    for (const f of [...list].slice(0, 5)) {
      if (f.size > 5_000_000) { setError(f.name + ' is larger than 5 MB.'); continue; }
      const text = readable.test(f.type) || /\.(txt|md|csv)$/i.test(f.name) ? (await f.text()).slice(0, 8000) : undefined;
      out.push({ name: f.name, size: f.size, type: f.type || 'file', text });
    }
    updateClient({ files: [...files.filter(x => !out.some(o => o.name === x.name)), ...out] });
  }
  function addLink(e?: FormEvent) {
    e?.preventDefault();
    if (!link.trim()) return;
    if (!hostOf(link)) return setError('That link doesn’t look right. Try something like docs.example.com/pricing.');
    const url = normalLink(link);
    updateClient({ links: [...links.filter(l => l !== url), url].slice(0, 5) });
    setLink(''); setError('');
  }
  const has = Boolean(c.note.trim() || files.length || links.length);
  return <section className="extra-stage">
    <div className="q-main">
      <h1>Anything else about {c.name}?</h1>
      <p className="q-sub">All optional. Notes, files and links sharpen the opportunities.</p>
      <label className="big-note"><span className="sr-only">Notes about {c.name}</span><textarea rows={3} maxLength={2000} value={c.note} onChange={e => updateClient({ note: e.target.value })} placeholder={`What you know, e.g. ${c.name}’s reps wait on the supply team for stock answers`}/></label>
      <div className="extra-row">
        <div className={'dropzone' + (drag ? ' over' : '')} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
          <Upload size={17}/><span>Drop a file or <button type="button" className="btn-link" onClick={() => input.current?.click()}>choose one</button></span>
          <small>Text files are read in your browser; their text is saved with your draft.</small>
          <input ref={input} type="file" multiple hidden aria-label="Choose files" onChange={(e: ChangeEvent<HTMLInputElement>) => { add(e.target.files); e.target.value = ''; }}/>
        </div>
        <form className="link-box" onSubmit={addLink} noValidate>
          <Link2 size={17}/><input value={link} maxLength={300} inputMode="url" placeholder="Paste a link" aria-label="Add a link" onChange={e => { setLink(e.target.value); setError(''); }}/>
          <button type="submit" className="btn-ghost sm" disabled={!link.trim()}>Add</button>
          <small>Kept as a reference. Links aren’t opened.</small>
        </form>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {(files.length > 0 || links.length > 0) && <ul className="files">
        {files.map(f => <li key={f.name}><FileText size={15}/><span>{f.name}<small>{f.text ? 'Read · ' : 'Name only · '}{Math.max(1, Math.round(f.size / 1024))} KB</small></span><button className="icon-btn" aria-label={'Remove ' + f.name} onClick={() => updateClient({ files: files.filter(x => x.name !== f.name) })}><X size={14}/></button></li>)}
        {links.map(l => <li key={l}><Link2 size={15}/><span>{l.replace(/^https?:\/\//, '')}<small>Link · not opened</small></span><button className="icon-btn" aria-label={'Remove ' + l} onClick={() => updateClient({ links: links.filter(x => x !== l) })}><X size={14}/></button></li>)}
      </ul>}
      <Dock>{!has && <button className="btn-ghost xl" onClick={next}>Skip</button>}<button className="btn-primary xl" onClick={next}>See opportunities <ArrowRight size={20}/></button></Dock>
    </div>
  </section>;
}

function OpportunitiesStep({ draft, agency, update, next, economicsNow }: { draft: Draft; agency: Agency; update: Update; next: () => void; economicsNow: () => void }) {
  const { options } = optionsFor(draft.client);
  useEffect(() => { if (!templateById(draft.templateId) && options[0]) update({ templateId: options[0].template.id }); }, []);
  const t = templateById(draft.templateId);
  return <section className="opp-stage">
    <Opportunities client={draft.client} templateId={draft.templateId} onTemplate={id => update({ templateId: id })}
      capsFor={t => capsOf(draft, t)} onCaps={(t, ids) => update(d => ({ caps: { ...d.caps, [t.id]: ids } }))}
      estimateFor={t => estimateOf(draft, t, agency)} progressFor={t => draft.progress[t.id] ?? emptyProgress()}
      onProgress={(t, p) => update(d => ({ progress: { ...d.progress, [t.id]: p } }))}
      problemFor={t => draft.problems?.[t.id] || undefined} onProblem={(t, text) => update(d => ({ problems: { ...d.problems, [t.id]: text } }))}
      assembled={Boolean(draft.assembled)} onAssembled={() => update({ assembled: true })} onEconomics={economicsNow}
      cta={t => <button className="btn-primary xl" onClick={next}>Preview {draft.client.name}’s {nounOf(draft, t)} <ArrowRight size={20}/></button>}/>
  </section>;
}

function PreviewStep({ draft, next }: { draft: Draft; next: () => void }) {
  const t = templateById(draft.templateId)!;
  const c = draft.client;
  const frame = framingFor(t, capsOf(draft, t));
  return <section className="preview-stage" style={{ ['--hue' as string]: t.hue }}>
    <header className="preview-head"><h1>{c.name}’s {frame.noun}</h1><span className="fine">Simulated with sample data · reflects every change you made</span></header>
    <Demo key={t.id} variant="immersive" t={t} client={demoClientFor(c)} caps={capsOf(draft, t)} assistantName={c.name + ' assistant'} approval memoryKey={(c.id || c.website) + ':' + t.id}/>
    <Dock><button className="btn-primary xl" onClick={next}>See the economics <ArrowRight size={20}/></button></Dock>
  </section>;
}

function EconomicsStep({ draft, agency, update, next }: { draft: Draft; agency: Agency; update: Update; next: () => void }) {
  const t = templateById(draft.templateId)!;
  const caps = capsOf(draft, t);
  const frame = framingFor(t, caps);
  return <section className="econ-stage">
    <header className="econ-head">
      <img className="econ-shot" src={posterFor(t, caps)} alt={'Screenshot of the simulated ' + frame.name + ' demo'} width={168} height={95}/>
      <div><h1>The economics of {draft.client.name}’s {frame.noun}</h1><p className="lede">Edit any figure; everything recalculates as you type.</p></div>
    </header>
    <Earnings t={t} caps={caps} onCaps={ids => update(d => ({ caps: { ...d.caps, [t.id]: ids } }))} estimate={estimateOf(draft, t, agency)}
      change={e => update(d => ({ estimates: { ...d.estimates, [t.id]: e } }))} clientName={draft.client.name} recommended={agency.developers ? builderFor(agency) : undefined}/>
    <Dock><button className="btn-primary xl" onClick={next}>Review {draft.client.name}’s {frame.noun} <ArrowRight size={20}/></button></Dock>
  </section>;
}

function SaveStep({ draft, agency, pending, save, account, variant }: { draft: Draft; agency: Agency; pending: number; save: (d: SaveDetails) => Promise<void>; account?: SaveAccount; variant: 'onboarding' | 'workspace' }) {
  const t = templateById(draft.templateId);
  const c = draft.client;
  const signedIn = variant === 'workspace' || Boolean(account?.signedIn);
  const [open, setOpen] = useState(variant === 'onboarding' && Boolean(account?.signedIn || account?.error));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(account?.error ?? '');
  const [agencyName, setAgencyName] = useState(account?.agency ?? '');
  const [owner, setOwner] = useState(account?.owner || account?.name || '');
  const [replay, setReplay] = useState(0);
  const active = (draft.activeMs || 0) + pending;
  const caps = t ? capsOf(draft, t) : [];
  const frame = t ? framingFor(t, caps) : undefined;
  const r = t ? economics(t, caps, estimateOf(draft, t, agency)) : undefined;
  async function finish(details: SaveDetails) {
    if (busy) return;
    setBusy(true); setError('');
    try { await save(details); } catch (e) { setError((e as Error).message || 'Couldn’t save. Try again.'); setBusy(false); }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!agencyName.trim()) return setError('Add your agency’s name.');
    finish({ agency: agencyName.trim(), owner: owner.trim() });
  }
  const primary = () => variant === 'workspace' ? finish({ agency: '', owner: '' }) : setOpen(true);
  return <section className="save-stage" style={t ? { ['--hue' as string]: t.hue } : undefined}>
    {active < 10 * 60_000 ? <><h1>Look what you’ve created in {formatDuration(active)}.</h1>
    <p className="measured">Measured while this tab was open and in use.</p></> : <h1>Look what you’ve created.</h1>}
    {t && frame ? <>
      <div className="reveal">
        <Demo key={t.id + ':' + replay} variant="immersive" t={t} client={demoClientFor(c)} caps={caps} assistantName={c.name + ' assistant'} approval autoplay/>
        <button type="button" className="btn-link sm reveal-replay" onClick={() => setReplay(n => n + 1)}>Replay the walkthrough</button>
      </div>
      <dl className="summary">
        <div><dt>Solution</dt><dd>{c.name}’s {frame.noun}</dd></div>
        <div><dt>You charge</dt><dd>{usd(r!.setupPrice)} setup · {usd(r!.monthlyPrice)}/month</dd></div>
        <div><dt>Estimated profit, first year</dt><dd className={r!.yearOne > 0 ? 'pos' : r!.yearOne < 0 ? 'neg' : ''}>{r!.yearOne < 0 ? '−' : ''}{usd(Math.abs(r!.yearOne))} <small>{pct(r!.monthlyMargin)} monthly margin</small></dd></div>
      </dl>
      <p className="fine">Estimates from your economics, not a guaranteed return. Nothing has been built or deployed yet.</p>
    </> : <p className="lede">You saved {c.name} without choosing a solution. You can pick one in your workspace.</p>}
    <p className="closing">Build it. Deploy it. Sell it.</p>
    <div className="save-cta">
      <button className="btn-primary xl" disabled={busy} onClick={primary}>{variant === 'workspace' ? 'Save and continue building' : 'Continue building and selling'} <ArrowRight size={20}/></button>
      {variant === 'workspace' && error && <p className="field-error" role="alert">{error}</p>}
    </div>
    {variant === 'onboarding' && <Dialog open={open} onClose={() => setOpen(false)} title={signedIn ? 'One last thing' : 'Save your work'}>
      {!signedIn ? <div className="g-start">
        <p className="muted">Sign in to keep {c.name}’s solution and continue to build, test and deploy it.</p>
        <button className="btn-google xl block" onClick={() => account?.signIn()}><GoogleMark/> Continue with Google</button>
        {error && <p className="field-error" role="alert">{error}</p>}
        <p className="fine">We use your Google name and email only to create your workspace.</p>
      </div> : <form onSubmit={submit} className="g-form" noValidate>
        {account?.email && <p className="muted">Signed in as {account.email}.</p>}
        <label className="mini-field"><span>Agency name</span><input autoFocus value={agencyName} maxLength={120} onChange={e => { setAgencyName(e.target.value); setError(''); }}/></label>
        <label className="mini-field"><span>Owner’s name</span><input value={owner} maxLength={120} onChange={e => setOwner(e.target.value)}/></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="actions"><button className="btn-primary lg block" disabled={busy}>{busy ? 'Creating your workspace…' : 'Create my workspace'} <ArrowRight size={16}/></button></div>
      </form>}
    </Dialog>}
  </section>;
}

export function GoogleMark() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
}
