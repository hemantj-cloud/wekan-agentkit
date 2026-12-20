import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CircleAlert, Globe, Info, Lock } from 'lucide-react';
import { websiteFacts, rankedFor, topics, type Para, templateById, hostOf, intakeExcerpts, inferName, blankClient, capabilitiesFor, demoClientFor, optionsFor, evidenceStrength, pointsFor, ideaFor,
  contextChange, ideaShift, type Template, type SiteFinding, type SiteRead, type Agency, type Client, type Draft, type DraftStage } from '@agentkit/domain';
import { contextKey } from './Context';
import { EnquiryToOutcome, Researcher } from './Stationery';
import { Brand } from '../screens/Brand';
import { Menu, TopbarSlot, reduceMotion } from './ui';
import { AI_ORDERED, aiFeatureOn, askDraftAi, useDraftAi } from './Ai';
import { Composer, type Added } from './Composer';
import { IdeaLanding, PointCards, ReadingLine, SignUpDialog } from './Landing';
import { ideaMore } from './IdeaMore';
import type { Sync } from '../app/useServerDraft';
import type { DraftAi } from '../api/drafts';
import type { SampleFill } from '../dev/SampleTools';

export { surfaceNoun, TemplatePicker } from './Opportunity';

/** Sample data utilities exist only in local development builds. */
const SampleTools = import.meta.env.DEV ? lazy(() => import('../dev/SampleTools')) : undefined;

export type SaveDetails = { agency: string; owner: string };
/** Who is keeping the idea: anonymous visitors continue with Google from the sign-up dialog; the workspace is named from their account. */
export type SaveAccount = { signedIn: boolean; flush?: () => Promise<void>; email?: string; name?: string; agency?: string; owner?: string; signIn: () => void; logIn: () => void; error?: string };
type Update = (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void;
export type Go = (s: DraftStage, options?: { replace?: boolean }) => void;
type Props = {
  draft: Draft; agency: Agency; stage: DraftStage; sync?: Sync; setDraft: (fn: (d: Draft) => Draft, immediate?: boolean) => void; go: Go; save: (details: SaveDetails) => Promise<void>;
  /** Reads the homepage on the server (onboarding or the workspace intake endpoint). */
  readSite: (website: string, signal?: AbortSignal, retry?: boolean, refresh?: boolean) => Promise<SiteRead>;
  /** Replaces the local draft with the server's. */
  replace: (d: Draft) => void;
  account?: SaveAccount;
  /** AI on the stored draft: what we understand, the idea copy and the idea order (D32). */
  ai?: DraftAi;
  /** “workspace” is an authenticated agency adding a client: the same journey, with nothing locked and no sign-up. */
  variant?: 'onboarding' | 'workspace';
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
/** The workspace is named from the Google account; it can be renamed in Settings. */
const agencyName = (a?: SaveAccount) => (a?.agency || a?.name || a?.email?.split('@')[0] || 'My agency').trim().slice(0, 120);

export function Onboarding({ draft, stage, sync, setDraft, go, save, readSite, replace, account, ai, variant = 'onboarding' }: Props) {
  const [sample, setSample] = useState<SampleFill>();
  const heading = useRef<HTMLDivElement>(null);
  const update: Update = patch => setDraft(d => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch), updatedAt: new Date().toISOString() }));
  const pending = useElapsedTime(ms => setDraft(d => ({ ...d, activeMs: (d.activeMs || 0) + ms })), stage);
  /** The changed-idea notice, from an addition on What we understand that moved the leading idea. */
  const [shift, setShift] = useState<string>();
  const [signUp, setSignUp] = useState(Boolean(account?.error));
  const locked = variant === 'onboarding' && !account?.signedIn;
  useEffect(() => {
    heading.current?.querySelector('h1')?.setAttribute('tabindex', '-1');
    heading.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [stage]);
  useEffect(() => {
    if (stage === 'opportunities' && draft.firstValueMs === undefined) update(d => ({ firstValueMs: (d.activeMs || 0) + pending() }));
    if (stage !== 'opportunities') setShift(undefined);
  }, [stage]);
  /** A double click on one step's button must not also press the next step's button in the same place. */
  const step = (s: DraftStage) => (e?: { detail?: number }) => { if ((e?.detail ?? 1) <= 1) go(s); };
  const updateClient = (patch: Partial<Client>) => update(d => ({ client: { ...d.client, ...patch } }));
  const onIdea = stage === 'opportunities' || stage === 'save';
  const ideas = useIdeas(draft, update, ai, onIdea);
  const signedOutSave = stage === 'save' && locked;
  const cont = () => locked ? setSignUp(true) : go('save');
  return <main className={'onboarding lp stage-' + stage + (variant === 'workspace' ? ' in-workspace' : '')} ref={heading} id="main" tabIndex={-1}>
    <TopbarSlot>
      <LandingBar stage={stage} client={draft.client} ideas={onIdea ? ideas : undefined} locked={locked} variant={variant} account={account} openSignUp={() => setSignUp(true)}
        dev={SampleTools && variant === 'onboarding' ? <Suspense fallback={null}>
          <SampleTools draft={draft} stage={stage} replace={replace} go={go} fill={f => setSample(x => ({ ...f, n: (x?.n ?? 0) + 1 }))}/></Suspense> : undefined}/>
    </TopbarSlot>
    {stage === 'client' && <IntroStep draft={draft} update={update} go={go} variant={variant}/>}
    {stage === 'reading' && <ReadingStep draft={draft} readSite={readSite} ai={ai} sync={sync} setDraft={setDraft} updateClient={updateClient} back={() => go('client')} next={() => go('extra', { replace: true })}/>}
    {stage === 'extra' && <UnderstandingStep readSite={readSite} draft={draft} sync={sync} ai={ai} setDraft={setDraft} next={step('opportunities')} onShift={setShift} fill={sample?.note ? { text: sample.note, n: sample.n } : undefined}
      rewrite={website => { update(d => ({ contextFindings: undefined, client: { ...d.client, website, site: undefined, findings: undefined, points: undefined, ideas: undefined, nameEdited: d.client.nameEdited, sample: false } })); go('reading'); }}/>}
    {(stage === 'opportunities' || signedOutSave) && ideas.t && <IdeaStep draft={draft} ideas={ideas} ai={ai} locked={locked} variant={variant} shift={shift} moreContext={() => go('extra')}
      onContinue={cont} openSignUp={() => setSignUp(true)}/>}
    {stage === 'save' && !signedOutSave && <SaveStep draft={draft} save={save} account={account} variant={variant} back={() => go('opportunities')} fill={sample?.agency}/>}
    {locked && ideas.t && onIdea && <SignUpDialog open={signUp || (signedOutSave && Boolean(account?.error))} onClose={() => { setSignUp(false); if (signedOutSave) go('opportunities', { replace: true }); }}
      flush={account?.flush} signIn={() => account?.signIn()} error={account?.error}/>}
  </main>;
}

/** The top bar: the brand is the shell's; this adds where you are, other ideas and Log in. Nothing while the site is read. */
function LandingBar({ stage, client, ideas, locked, variant, account, openSignUp, dev }: { stage: DraftStage; client: Client; ideas?: ReturnType<typeof useIdeas>; locked: boolean; variant: 'onboarding' | 'workspace'; account?: SaveAccount; openSignUp: () => void; dev?: React.ReactNode }) {
  if (stage === 'reading') return null;
  const logIn = variant === 'onboarding' && !account?.signedIn;
  const others = ideas?.shownIds.filter(id => id !== ideas.t?.id) ?? [];
  const index = ideas?.t ? ideas.shownIds.indexOf(ideas.t.id) + 1 : 0;
  return <div className="lp-bar">
    {ideas?.t && <p className="lp-crumb"><strong>{client.name}</strong> · Idea {index} of {ideas.shownIds.length}</p>}
    <span className="lp-bar-end">
      {dev}
      {ideas?.t && others.length > 0 && (locked
        ? <button type="button" className="btn-ghost sm lp-others-btn" onClick={openSignUp}><Lock size={14} aria-hidden="true"/> See other ideas</button>
        : <Menu label="See other ideas" className="lp-others-menu" items={others.map(id => ({ label: templateById(id)!.name, detail: templateById(id)!.tagline, onSelect: () => ideas.show(id) }))}>See other ideas</Menu>)}
      {logIn && <button type="button" className="btn-link sm" onClick={() => account?.logIn()}>Log in</button>}
    </span>
  </div>;
}

/* ---------- Website ---------- */

function IntroStep({ draft, update, go, variant }: { draft: Draft; update: Update; go: Go; variant: 'onboarding' | 'workspace' }) {
  const [website, setWebsite] = useState(draft.client.website);
  const [settled, setSettled] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  function persist(w: string) {
    update(d => {
      // A sample-business draft (local development only) is replaced as soon as a website is typed.
      const same = hostOf(w) === hostOf(d.client.website) && !d.client.sample;
      return same ? { client: { ...d.client, website: w } }
        : { contextFindings: undefined, client: { ...blankClient(), website: w, createdAt: d.client.createdAt }, templateId: '', qStep: 0, estimates: {}, caps: {}, progress: {}, problems: {}, assembled: false, firstValueMs: undefined, firstRunMs: undefined, selected: undefined, playground: undefined, economicsSeen: undefined };
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    if (!website.trim()) return setError('Add your client’s website.');
    if (!hostOf(website)) return setError('That website doesn’t look right. Try something like clientname.com.');
    busy.current = true;
    go('reading');
  }
  return <section className="st-intro">
    <div className="entry-bg" aria-hidden="true"/>
    <div className="st-hero">
      {variant === 'onboarding' && <Brand height={44} className="st-brand"/>}
      <h1>{variant === 'workspace' ? 'Who’s your next client?' : 'Sell AI solutions to your clients.'}</h1>
      <p className="st-sub">Enter a client’s website. Discover what you can build and sell.</p>
      {variant === 'onboarding' && <EnquiryToOutcome settled={settled}/>}
      <form className="st-form" onSubmit={submit} onFocusCapture={() => setSettled(true)} onPointerDown={() => setSettled(true)} noValidate>
        <label className="st-input"><span className="sr-only">Enter your client’s website</span><Globe size={18} aria-hidden="true"/>
          <input value={website} maxLength={300} inputMode="url" autoComplete="off" placeholder="Enter your client’s website" aria-invalid={Boolean(error)} aria-describedby={error ? 'st-err' : undefined}
            onChange={e => { setWebsite(e.target.value); setError(''); persist(e.target.value); }}/></label>
        {error && <p className="field-error" id="st-err" role="alert">{error}</p>}
        <button className="btn-primary st-cta">See what we find <ArrowRight size={19}/></button>
      </form>
      {variant === 'onboarding' && <p className="st-assure">No AI expertise needed to explore.</p>}
    </div>
  </section>;
}

/* ---------- Reading the website ---------- */

const LEAVE_MS = 300;
/** How long the reading screen waits for the points to be written before showing the ones made from the findings. */
const WRITE_CAP_MS = 12_000;

/** The points in the model's words, for a read whose website findings haven't been written up yet. */
async function writePoints(d: Draft, ai?: DraftAi): Promise<Client['points']> {
  const c = d.client;
  const shown = pointsFor(c, d.contextFindings);
  const website = websiteFacts(c).length;
  const needsSummary = !d.contextFindings && intakeExcerpts(c).length > 0;
  if (!ai || needsSummary || !website || shown.by === 'ai' || !(await aiFeatureOn('understanding'))) return undefined;
  const a = await askDraftAi(ai, 'understanding', shown.key);
  return a.source === 'model' && a.key === shown.key && a.points.length ? { key: a.key, items: a.points, by: 'ai' } : undefined;
}

/** The evidence-backed ideas, in the model's order when there is one (display only, D32). */
function ideaOrder(c: Client, order: string[]) {
  const options = rankedFor(c).recommended;
  const strong = options.length > 0;
  const at = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const aiOrdered = strong && options.length > 1 && order.length > 0;
  const ids = (aiOrdered ? [...options].sort((a, b) => at(a.template.id) - at(b.template.id)) : options).slice(0, 3).map(m => m.template.id);
  return { options, strong, aiOrdered, ids };
}

/** Asks for the order and the leading idea's copy while What we understand is read, so the idea page opens on its final words. */
async function warmIdea(d: Draft, ai: DraftAi) {
  const c = d.client;
  const options = rankedFor(c).recommended;
  const strong = options.length > 0;
  let order: string[] = [];
  if (strong && options.length > 1 && await aiFeatureOn('ranking')) {
    const r = await askDraftAi(ai, 'ranking', contextKey(c)).catch(() => undefined);
    if (r?.source === 'model') order = r.order;
  }
  const t = templateById(d.templateId) ?? templateById(ideaOrder(c, order).ids[0]);
  if (!t || !(await aiFeatureOn('idea'))) return;
  const shown = ideaFor(t, c, d.contextFindings);
  if (shown.by !== 'ai') await askDraftAi(ai, 'idea', t.id + '|' + shown.key, { templateId: t.id });
}

/** The wait while the server reads the site: the researcher and one line whose verb changes. Moves on by itself, with a short fade. */
function ReadingStep({ draft, readSite, ai, sync, setDraft, updateClient, next, back }: Pick<Props, 'readSite' | 'draft' | 'ai' | 'sync' | 'setDraft'> & { updateClient: (p: Partial<Client>) => void; next: () => void; back: () => void }) {
  const c = draft.client;
  const host = hostOf(c.website);
  const [retry, setRetry] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const moved = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (c.site) return;
    const ctl = new AbortController();
    const website = c.website;
    // A reply for a website that has since changed, or a read that was cancelled, is dropped. Saved at once: the points are written from the stored read.
    readSite(website, ctl.signal).then(site => {
      if (!ctl.signal.aborted) setDraft(d => ({ ...d, client: { ...d.client, site, ...(c.nameEdited ? {} : { name: inferName(site.status === 'read' ? site : undefined, website) }) }, updatedAt: new Date().toISOString() }), true);
    }).catch(() => {});
    return () => ctl.abort();
  }, [c.website, Boolean(c.site), retry]);
  const read = c.site?.status === 'read';
  const failed = Boolean(c.site) && !read;
  const savedRead = useRef(false);
  if (read && sync === 'saving') savedRead.current = true;
  const stored = read && (sync === 'idle' || (sync === 'saved' && savedRead.current) || sync === 'error');
  // The points are written while this screen is up, so What we understand opens on its final words.
  useEffect(() => {
    if (!stored || moved.current) return;
    moved.current = true;
    let done = false;
    const leave = () => {
      if (done || !alive.current) return;
      done = true;
      setLeaving(true);
      window.setTimeout(() => { if (alive.current) next(); }, reduceMotion() ? 0 : LEAVE_MS);
    };
    const cap = window.setTimeout(leave, WRITE_CAP_MS);
    writePoints(draft, ai).then(points => { if (points && alive.current) setDraft(d => pointsFor(d.client).key !== points.key || d.client.points?.items.some(p => p.by === 'edited') ? d : ({ ...d, client: { ...d.client, points }, updatedAt: new Date().toISOString() }), true); })
      .catch(() => {}).finally(() => { clearTimeout(cap); leave(); });
  }, [stored]);
  if (failed) return <section className="st-read" aria-live="polite"><div className="proc-card" role="status">
    <div className="page-fail"><CircleAlert size={22}/></div>
    <h1>We couldn’t read {host}</h1>
    <p className="lede">{c.site!.error} You can add what you know instead.</p>
    <div className="actions center"><button className="btn-ghost lg" onClick={() => { updateClient({ site: undefined }); setRetry(r => r + 1); }}>Try again</button><button className="btn-primary lg" onClick={() => { if (!c.name.trim()) updateClient({ name: inferName(undefined, c.website) }); next(); }}>Continue <ArrowRight size={18}/></button></div>
    <button className="btn-link sm" onClick={back}>Change the website</button>
  </div></section>;
  return <section className={'lp-read' + (leaving ? ' leaving' : '')} aria-live="polite">
    <Researcher/>
    <ReadingLine host={host}/>
  </section>;
}

/* ---------- What we understand ---------- */

function UnderstandingStep({ draft, readSite, ai, sync, setDraft, next, rewrite, onShift, fill }: Pick<Props, 'readSite' | 'draft' | 'ai' | 'sync' | 'setDraft'> & { next: (e?: { detail?: number }) => void; rewrite: (website: string) => void; onShift: (text: string) => void; fill?: { text: string; n: number } }) {
  const c = draft.client;
  const read = c.site?.status === 'read';
  const shown = useMemo(() => pointsFor(c, draft.contextFindings), [c, draft.contextFindings]);
  const [editing, setEditing] = useState(Boolean(fill));
  const [identity, setIdentity] = useState(false);
  useEffect(() => { if (fill) setEditing(true); }, [fill?.n]);
  // The agency's added context is summarised into findings first (private, never cached); then the points are written.
  const excerpts = useMemo(() => intakeExcerpts(c), [c.note, c.files, c.linkPages, c.links]);
  const needsSummary = Boolean(ai && !draft.contextFindings && excerpts.length && sync !== 'error');
  const ready = sync !== 'saving' && sync !== 'error';
  useEffect(() => {
    if (!ai || !needsSummary || !ready) return;
    let live = true;
    const finish = (findings: SiteFinding[]) => { if (live) setDraft(d => ({ ...d, contextFindings: findings, updatedAt: new Date().toISOString() }), true); };
    ai('summary').then(r => finish(r.findings.length ? r.findings : excerpts), () => finish(excerpts));
    return () => { live = false; };
  }, [needsSummary, ready, ai, excerpts, setDraft]);
  const website = websiteFacts(c).length;
  const hasEdits = shown.items.some(p => p.by === 'edited');
  const written = useDraftAi(ai, 'understanding', shown.key, { when: ready && !needsSummary && website > 0 && !hasEdits && shown.by !== 'ai' });
  useEffect(() => {
    if (written?.key === shown.key && written.points.length === 4) setDraft(d => {
      if (pointsFor(d.client).key !== written.key || d.client.points?.items.some(p => p.by === 'edited')) return d;
      const points = { key: written.key, items: written.points, by: 'ai' as const };
      return { ...d, client: { ...d.client, points }, updatedAt: new Date().toISOString() };
    }, true);
  }, [written]);
  useEffect(() => {
    if (ai && ready && !needsSummary && (shown.by === 'ai' || website === 0)) warmIdea(draft, ai).catch(() => {});
  }, [ai, ready, needsSummary, shown.key, shown.by]);
  const { strong } = useMemo(() => optionsFor(c), [c]);
  function correct(i: number, patch: Para) {
    setDraft(d => {
      const current = pointsFor(d.client);
      if (current.key !== shown.key || current.items.length !== 4) return d;
      const items = current.items.map((p, j) => j === i ? { ...p, ...patch, by: 'edited' as const } : p);
      return { ...d, client: { ...d.client, points: { key: current.key, items, by: current.by }, ideas: undefined }, updatedAt: new Date().toISOString() };
    }, true);
  }
  function add(patch: Partial<Client>, what: Added) {
    const after = { ...c, ...patch };
    const shift = ideaShift(c, after, what.text ?? what.link ?? what.file ?? '');
    setDraft(d => ({
      ...d, client: { ...d.client, ...patch }, contextFindings: undefined, updatedAt: new Date().toISOString(),
      ...(shift && d.templateId === shift.from ? { templateId: shift.to, selected: [shift.to] } : {}),
    }), true);
    if (shift && draft.templateId === shift.from) onShift(shift.text);
    return contextChange(c, after, what);
  }
  const edit = (patch: Partial<Client>) => setDraft(d => ({ ...d, client: { ...d.client, ...patch }, contextFindings: undefined, updatedAt: new Date().toISOString() }), true);
  const [retrying, setRetrying] = useState(false);
  const [failure, setFailure] = useState('');
  async function retry() {
    setRetrying(true);
    setFailure('');
    try {
      const site = c.site?.retryable ? await readSite(c.website, undefined, true) : await readSite(c.website, undefined, false, true);
      setDraft(d => d.client.website === c.website ? { ...d, client: { ...d.client, site }, updatedAt: new Date().toISOString() } : d, true);
      if (site.status !== 'read') setFailure('We still couldn’t read that page. Try another public link.');
    } catch (e) { setFailure((e as Error).message); }
    finally { setRetrying(false); }
  }
  const labels = { offer: 'what the business sells', buyers: 'who buys it', experience: 'how customers use it', purchase: 'how customers buy it' };
  const missing = topics.filter(topic => !shown.items.some(p => p.topic === topic)).map(k => labels[k]);
  if (!strong) missing.push('a task that one of the available ideas can help with');
  const empty = missing.length > 0;
  return <section className="lp-know">
    {identity && <IdentityEditor client={c} close={() => setIdentity(false)} rename={name => setDraft(d => ({ ...d, client: { ...d.client, name, nameEdited: true }, updatedAt: new Date().toISOString() }), true)} rewrite={rewrite}/>}
    {empty ? <>
      <h1>{read ? `We need more information about ${c.name}` : `We couldn’t read ${hostOf(c.website)}`}</h1>
      <p>Add a supporting public link or retry the website read. We still need evidence of</p>
      <ul>{missing.map(m => <li key={m}>{m}</li>)}</ul>
      {!c.sample && <button className="btn-ghost" disabled={retrying || !ready} onClick={retry}>{retrying ? 'Reading…' : 'Retry website read'}</button>}
      {failure && <p role="alert">{failure}</p>}
    </> : <>
      <h1>What we understand about {c.name}</h1>
      <p className="lp-sub">How their business works, in four points.</p>
      <PointCards points={shown.items} editing={editing} disabled={needsSummary} save={correct}/>
      <details className="fine"><summary>Sources{shown.items.some(p => p.by === 'ai') && ' · Summarised by AI'}</summary>
        {shown.items.map(p => <p key={p.topic}><a href={p.evidence.url}>{p.evidence.excerpt}</a>{p.by === 'edited' && ' · Edited by you'}</p>)}
      </details>
    </>}
    {needsSummary && <p className="fine" role="status">Updating what we understand…</p>}
    {(editing || empty) && <div className="lp-edit">
      <Composer client={c} add={add} edit={edit} disabled={needsSummary} fill={fill}/>
      {!identity && <button type="button" className="btn-link sm" onClick={() => setIdentity(true)}>Edit name or website</button>}
    </div>}
    <div className="lp-know-foot">
      {!empty && <button type="button" className="btn-link sm lp-off" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done editing' : <>Something’s off? <u>Edit</u></>}</button>}
      {!empty && <button className="btn-primary lg" disabled={needsSummary} onClick={next}>See what you can sell {c.name} <ArrowRight size={19}/></button>}
    </div>
  </section>;
}

function IdentityEditor({ client: c, close, rename, rewrite }: { client: Client; close: () => void; rename: (name: string) => void; rewrite: (website: string) => void }) {
  const [name, setName] = useState(c.name);
  const [website, setWebsite] = useState(c.website);
  const [error, setError] = useState('');
  const moved = hostOf(website) !== hostOf(c.website);
  const changed = name.trim() !== c.name.trim() || moved;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Add the client’s name.');
    if (!hostOf(website)) return setError('That website doesn’t look right. Try something like clientname.com.');
    if (name.trim() !== c.name.trim()) rename(name.trim());
    close();
    if (moved) rewrite(website.trim());
  }
  return <form className="found39-identity" onSubmit={submit} noValidate>
    <label className="ed2-field"><span>Client name</span><input value={name} maxLength={100} autoFocus onChange={e => { setName(e.target.value); setError(''); }}/></label>
    <label className="ed2-field"><span>Website</span><input value={website} maxLength={300} inputMode="url" onChange={e => { setWebsite(e.target.value); setError(''); }}/><small>A new website is read again.</small></label>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="actions"><button className="btn-ghost sm" disabled={!changed}>Save</button><button type="button" className="btn-link sm" onClick={close}>Cancel</button></div>
  </form>;
}

/* ---------- The idea ---------- */

function useIdeas(draft: Draft, update: Update, ai?: DraftAi, on = true) {
  const c = draft.client;
  const { options, strong } = useMemo(() => ideaOrder(c, []), [c]);
  // D32: the model may reorder the evidence-backed options (display only); it can't add one (no evidence, no recommendation).
  const evidenceKey = contextKey(c);
  const rank = useDraftAi(ai, 'ranking', evidenceKey, { when: on && strong && options.length > 1 });
  const { aiOrdered, ids } = useMemo(() => ideaOrder(c, rank?.order ?? []), [c, rank]);
  const supported = rankedFor(c).recommended.some(m => m.template.id === draft.templateId);
  const shownIds = supported && !ids.includes(draft.templateId) ? [...ids.slice(0, 2), draft.templateId] : ids;
  /** True while the shown idea is the one picked automatically (nobody chose or tried one yet). */
  const auto = useRef(!supported);
  useEffect(() => {
    if (!on) return;
    const id = supported ? draft.templateId : ids[0];
    if (id && (id !== draft.templateId || draft.selected?.length !== 1 || draft.selected[0] !== id)) update({ templateId: id, selected: [id] });
  }, [on]);
  // When the AI order arrives before anyone has chosen, show its first option.
  useEffect(() => {
    if (on && aiOrdered && auto.current && ids[0] !== draft.templateId && !draft.playground?.[draft.templateId]) update({ templateId: ids[0], selected: [ids[0]] });
    if (on && aiOrdered) auto.current = false;
  }, [on, aiOrdered]);
  const t = templateById(supported ? draft.templateId : ids[0]);
  const show = (id: string) => { auto.current = false; if (id !== draft.templateId) update({ templateId: id, selected: [id] }); };
  return { t, shownIds, strong, aiOrdered, show, evidenceKey, setDraft: (fn: (d: Draft) => Partial<Draft>) => update(fn) };
}

/** The idea as a landing page. Locked for visitors: Continue, Unlock and See other ideas all open the same sign-up dialog. */
function IdeaStep({ draft, ideas, ai, locked, variant, shift, moreContext, onContinue }: { draft: Draft; ideas: ReturnType<typeof useIdeas>; ai?: DraftAi; locked: boolean; variant: 'onboarding' | 'workspace'; shift?: string; moreContext: () => void; onContinue: () => void; openSignUp: () => void }) {
  const c = draft.client;
  const t = ideas.t!;
  const caps = capsOf(draft, t);
  const shown = ideaFor(t, c, draft.contextFindings);
  const written = useDraftAi(ai, 'idea', t.id + '|' + shown.key, { body: { templateId: t.id }, when: shown.by !== 'ai' });
  useEffect(() => {
    if (written?.key === shown.key && written.templateId === t.id) ideas.setDraft(d => {
      if (d.templateId !== t.id || ideaFor(t, d.client).key !== written.key) return {};
      const entry = { key: written.key, copy: written.copy, by: 'ai' as const };
      return { client: { ...d.client, ideas: { ...d.client.ideas, [t.id]: entry } } };
    });
  }, [written]);
  const thin = useMemo(() => evidenceStrength(c) === 'thin', [c]);
  const others = ideas.shownIds.filter(id => id !== t.id);
  const note = !ideas.strong || thin ? <p className="notice lp-note"><Info size={15} aria-hidden="true"/> <span>{!ideas.strong ? 'Nothing on the website points clearly to one idea' : 'The website says little about this'}, so confirm the need with {c.name} first. <button type="button" className="btn-link sm" onClick={moreContext}>Edit what we understand</button></span></p> : undefined;
  return <>
    {shift && <p className="idea-shift lp-shift" role="status"><Info size={15} aria-hidden="true"/> {shift}</p>}
    <IdeaLanding key={t.id} copy={shown.copy} by={shown.by} t={t} demo={demoClientFor(c)} clientName={c.name} caps={caps} moreIdeas={others.length}
      ready={variant === 'workspace' ? `Your idea for ${c.name} is ready` : undefined}
      stamp={<>{ideas.aiOrdered && <span className="st-stamp ai-ordered">{AI_ORDERED}</span>}{note}</>}
      primary={{ label: variant === 'workspace' ? 'Keep this idea' : 'Continue with this idea', onClick: onContinue }}
      more={locked ? { locked: true, unlock: onContinue } : { locked: false, content: ideaMore({ t, caps, clientName: c.name, others, pick: ideas.show }) }}/>
  </>;
}

/* ---------- Keeping the idea ---------- */

/** After sign-in (or straight away in the workspace): the idea is kept and opens in the project. */
function SaveStep({ draft, save, account, variant, back, fill }: { draft: Draft; save: (d: SaveDetails) => Promise<void>; account?: SaveAccount; variant: 'onboarding' | 'workspace'; back: () => void; fill?: string }) {
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);
  useEffect(() => {
    if (started.current === attempt) return;
    started.current = attempt;
    setError('');
    save(variant === 'workspace' ? { agency: '', owner: '' } : { agency: fill || agencyName(account), owner: (account?.owner || account?.name || '').trim() })
      .catch(e => setError((e as Error).message || 'Couldn’t keep it. Try again.'));
  }, [attempt]);
  return <section className="lp-save" aria-live="polite">
    <h1>{error ? 'We couldn’t keep this idea yet' : `Keeping your idea for ${draft.client.name}…`}</h1>
    {error ? <>
      <p className="field-error" role="alert">{error}</p>
      <div className="actions center"><button type="button" className="btn-primary" onClick={() => setAttempt(a => a + 1)}>Try again</button>
        <button type="button" className="btn-link" onClick={back}>Back to the idea</button></div>
    </> : <p className="lede">{account?.email && variant === 'onboarding' ? `Signed in as ${account.email}. ` : ''}It opens in your workspace in a moment.</p>}
  </section>;
}
