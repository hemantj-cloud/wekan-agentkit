import { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, CircleAlert, Clapperboard, Copy, Download, ExternalLink, FileText, Link2, MonitorPlay, PauseCircle, PenLine, PlayCircle, Plus, Table2, Trash2, XCircle,
} from 'lucide-react';
import { AI_WRITTEN, enabledCapabilities, templateById } from '@agentkit/domain';
import { downloadBlob, fileSlug, pdfFromMarkdown } from '@agentkit/domain';
import { shareLink } from './Demo';
import { Earnings } from './Earnings';
import {
  agreementStale, approved, reviewBlocks, reviewOf, reviewPhase, builderFor, liveRelease, decisionOf, demoClientFor, latestProposal, projectTotals, proposalCurrent, scopeFingerprint,
  type AssetId, type Decision, type Phase, type Project, type Proposal, type Workspace,
} from '@agentkit/domain';
import { economics, published, usd } from '@agentkit/domain';
import { assetIds, applyPartialApproval, changedAssets, decisionLabel, draftProposal, generateProposal, recordDecision, shareProposal } from '@agentkit/domain';
import { AiItem, AiSuggestions, useDismissed, useProjectAi } from './Ai';
import { framesFrom, guidedFrames } from './Replay';
import { assessRequirement, extrasFor } from '@agentkit/domain';
import { SessionVideo } from './SessionVideo';
import { clipFor } from './Video';
import { walkthroughs } from '@agentkit/domain';
import { Dialog, Disclosure, Dock, NumberInput, Segmented, Status, useFlash } from './ui';
import { Headline, fmtDate, now, type P } from '../screens/project/Project';
import { nameOf } from '@agentkit/domain';
import { RevisedNote, Revision } from './RevisionPage';
import { startRevision } from '@agentkit/domain';
import { useNavigate } from 'react-router-dom';
import { deleteProject as deleteProjectApi } from '../api/projects';

export function Sell(x: P) {
  if (x.step === 'proposal') return <ProposalStep {...x}/>;
  if (x.step === 'approval') return <Approval {...x}/>;
  if (x.step === 'revision') return <Revision {...x}/>;
  return <Economics {...x}/>;
}

/* ---------- B1 · Economics ---------- */

function Economics({ state, p, client, works, edit, editP, changeWork, go }: P) {
  const [focus, setFocus] = useState(works[0]?.id ?? '');
  const [flash, setFlash] = useFlash(6000);
  const w = works.find(y => y.id === focus) ?? works[0];
  if (!w) return null;
  const t = templateById(w.templateId)!;
  const totals = projectTotals(state, p);
  const rows = works.map(y => ({ w: y, r: economics(templateById(y.templateId)!, y.config.capabilities, y.estimate) }));
  const cost = { once: rows.reduce((s, y) => s + y.r.oneTimeCost, 0), monthly: rows.reduce((s, y) => s + y.r.monthlyCost, 0) };
  const extras = extrasFor(state, p);
  const custom = (p.requirements ?? []).filter(r => assessRequirement(r.text, works).status === 'custom');
  const x = latestProposal(p);
  const current = proposalCurrent(state, p);
  const addExtra = (id: string) => {
    const e = extras.find(y => y.id === id);
    if (!e) return;
    edit(s => {
      const pr = s.projects?.find(y => y.id === p.id);
      const wk = s.work.find(y => y.id === e.workId);
      if (!pr || !wk) return;
      const before = structuredClone(wk.config);
      e.apply(wk);
      wk.updatedAt = now();
      if (e.kind === 'capability') {
        pr.changes = [...(pr.changes ?? []), { id: crypto.randomUUID(), at: now(), workId: wk.id, text: 'Added ' + e.label + ' in Economics', before }];
        pr.designed = { at: now(), scope: scopeFingerprint(s, pr) };
      }
      pr.updatedAt = now();
    });
    setFlash(e.label + ' added. Prices and the proposal update to include it.');
  };
  /** During a revision review, Economics comes after the revised solution and scope are confirmed. */
  const first = reviewBlocks(state, p, 'economics');
  function generate() {
    if (first) { go(reviewPhase(first), first); return; }
    edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (!pr) return; generateProposal(s, pr); if (pr.revisionReview && !pr.revisionReview.priced) pr.revisionReview.priced = now(); });
    go('sell', 'proposal');
  }
  return <section className="p27-page econ27">
    <Headline title={<>Price {p.name} so it pays</>} lede={<>What {client.name} pays, what it costs you to deliver and run, and what you keep.</>}/>
    {works.length > 1 && <div className="p27-totals" role="group" aria-label="Project prices">
      <div><small>{client.name} pays once</small><strong>{usd(totals.setup)}</strong><span className="tag fixed">Fixed · your price</span></div>
      <div><small>{client.name} pays monthly</small><strong>{usd(totals.monthly)}</strong><span className="tag fixed">Fixed · your price</span></div>
      <div><small>Your running cost</small><strong>{usd(cost.monthly)}<em>/mo</em></strong><span className="tag variable">Variable · estimate on usage</span></div>
      <div><small>You keep monthly</small><strong className={totals.monthly - cost.monthly < 0 ? 'neg' : ''}>{usd(totals.monthly - cost.monthly)}</strong><span className="tag estimate">Estimate</span></div>
    </div>}
    {custom.length > 0 && <p className="notice"><CircleAlert size={15}/> {custom.length} custom requirement{custom.length === 1 ? '' : 's'} not priced: {custom.map(r => '“' + r.text + '”' + (r.by === 'ai' ? ' (' + AI_WRITTEN.replace('W', 'w') + ')' : '')).join(', ')}. <span className="tag pending">Quote pending</span> Add the figure under one-time extras once a developer has quoted it.</p>}
    {flash && <p className="change-flash" role="status"><Check size={15}/> {flash}</p>}
    {works.length > 1 && <Segmented label="Solution" value={w.id} onChange={setFocus} options={works.map(y => ({ value: y.id, label: nameOf(y) }))}/>}
    <Earnings key={w.id} t={t} caps={w.config.capabilities} estimate={w.estimate} clientName={client.name} recommended={builderFor(state.agency)} full
      change={e => changeWork(w.id)(y => { y.estimate = e; })}/>
    {extras.length > 0 && <div className="p27-extras">
      <h2 className="p27-sub">Optional additions <small>Not included unless you add them</small></h2>
      <ul>{extras.map(e => <li key={e.id} className={e.on ? 'on' : ''}>
        <div className="grow"><strong>{e.label}</strong>{works.length > 1 && <small className="muted"> · {nameOf(works.find(y => y.id === e.workId)!)}</small>}<small>{e.why}</small>
          <small className="delta">{e.price.once ? (e.price.once > 0 ? '+' : '−') + usd(Math.abs(e.price.once)) + ' suggested setup' : ''}{e.price.once && e.price.monthly ? ' · ' : ''}{e.price.monthly ? (e.price.monthly > 0 ? '+' : '−') + usd(Math.abs(e.price.monthly)) + '/mo suggested' : ''}
            {!e.price.once && !e.price.monthly ? 'No change to the suggested price' : ''} · <span className={'tag ' + (e.kind === 'implementation' || e.kind === 'consultation' ? 'estimate' : e.kind === 'plan' ? 'fixed' : 'estimate')}>{e.kind === 'plan' ? 'Published rate' : e.kind === 'capability' ? 'Estimate' : 'Illustrative rate'}</span></small></div>
        {e.on ? <Status tone="ok">Added</Status> : <button type="button" className="btn-ghost sm" onClick={() => addExtra(e.id)}><Plus size={14}/> Add</button>}
      </li>)}</ul>
      <p className="fine">Hosting and model costs use WeKan AI Studios rates, illustrative until Studios publishes its prices (checked {published.checked}). Assistance and labour rates are illustrative too.</p>
    </div>}
    <Dock note={x && <span className="muted">{current ? `Proposal v${x.version} is up to date` : `Proposal v${x.version} is out of date`}</span>}>
      <button className="btn-primary lg" onClick={generate}>{first ? `Review the ${first === 'solutions' ? 'solution' : 'scope'} first` : x && !current && x.sharedAt ? 'Generate proposal v' + (x.version + 1) : x && current ? 'Open proposal' : 'Generate proposal'} <ArrowRight size={18}/></button>
    </Dock>
  </section>;
}

/* ---------- B2 · Proposal ---------- */

/** Copies text with the Clipboard API, falling back to a selected textarea where the API is unavailable or denied. */
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const host = document.querySelector('dialog[open]') ?? document.body;
    const el = document.createElement('textarea');
    el.value = text; el.setAttribute('readonly', ''); el.style.position = 'fixed'; el.style.opacity = '0';
    host.appendChild(el); el.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    el.remove();
    return ok;
  }
}
function downloadUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}
/** Opens a generated file in a new tab. Returns false when the browser blocks it. */
function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return Boolean(tab);
}

/** Continue: shares the current version if it isn't yet (a revision becomes the next version), then asks for the client's answer. */
function useDecision(x: P) {
  const { state, p, edit, go } = x;
  const [open, setOpen] = useState(false);
  const proceed = () => {
    const first = reviewBlocks(state, p, 'proposal');
    if (first) { go(reviewPhase(first), first); return; }
    const latest = latestProposal(p);
    const d = decisionOf(latest);
    if (latest?.sharedAt && approved(state, p) && (d === 'approved' || d === 'partial')) { go('deliver', 'setup'); return; }
    edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (!pr) return; generateProposal(s, pr); shareProposal(pr); });
    setOpen(true);
  };
  return { proceed, dialog: <DecisionDialog {...x} open={open} onClose={() => setOpen(false)}/> };
}

const resourceLabel: Record<AssetId, string> = { video: 'Product walkthrough video', demo: 'Interactive experience', brief: 'Solution brief', estimate: 'Commercial cost estimate' };

function ProposalStep(x: P) {
  const { state, p, client, works, edit, go, query, href } = x;
  const latest = latestProposal(p);
  const [flash, setFlash] = useFlash(4000);
  const [watch, setWatch] = useState(false);
  const [mine, setMine] = useState(false);
  const decision = useDecision(x);
  const want = Number(query.get('v'));
  const shown = p.proposals?.find(y => y.version === want) ?? latest;
  if (!latest || !shown) return <section className="p27-page narrow"><Headline title="No proposal yet" lede="Generate one from Economics. It uses the confirmed scope and your prices."/>
    <Dock><button className="btn-primary lg" onClick={() => { edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (pr) generateProposal(s, pr); }); }}>Generate proposal <ArrowRight size={18}/></button></Dock></section>;
  const old = shown.version !== latest.version;
  const current = proposalCurrent(state, p, latest);
  const d = decisionOf(latest);
  const pending = changedAssets(latest.keys, draftProposal(state, p).keys);
  const prev = p.proposals?.find(y => y.version === shown.version - 1);
  const changed = prev ? changedAssets(prev.keys, shown.keys) : assetIds;
  const editable = !old && (!latest.sharedAt || d === 'changes');
  const setDays = (n: number) => edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (!pr) return; pr.validDays = Math.max(1, Math.min(365, Math.round(n))); if (!latestProposal(pr)?.sharedAt) generateProposal(s, pr); });
  const file = fileSlug(client.name + '-' + p.name + '-v' + shown.version);
  const copy = async (text: string, what: string) => setFlash(await copyText(text) ? what + ' copied.' : 'Copy failed. Select the text instead.');
  const items = shown.items.map(i => ({ ...i, w: works.find(y => y.id === i.workId) }));
  const frames = framesFrom(items.map(i => ({ templateId: i.templateId, caps: i.capabilities, saved: p.playground?.[i.templateId] })));
  const clips = items.map(i => { const id = clipFor(templateById(i.templateId)!, i.capabilities); return { name: i.name, id, rec: walkthroughs[id], url: '/walkthroughs/' + id + '.webm', poster: '/walkthroughs/' + id + '.jpg' }; });
  const recorded = clips.filter(c => c.rec);
  const seconds = recorded.reduce((s, c) => s + c.rec.length, 0);
  const links = items.map(i => { const t = templateById(i.templateId)!; const cfg = i.w?.config; return { name: i.name, url: shareLink(t, demoClientFor(client), i.capabilities, cfg?.approval ?? true, cfg?.rules, state.settings?.logoText || state.name) }; });
  const cost = works.reduce((s, w) => { const r = economics(templateById(w.templateId)!, w.config.capabilities, w.estimate); return { once: s.once + r.oneTimeCost, monthly: s.monthly + r.monthlyCost }; }, { once: 0, monthly: 0 });
  const tag = (id: AssetId) => old || !prev ? null : changed.includes(id) ? <span className="tag changed">Changed in v{shown.version}</span> : <span className="tag same">Same as v{prev.version}</span>;
  const estimateCsv = () => new Blob([['Solution,Setup,Monthly', ...shown.items.map(r => `"${r.name}",${Math.round(r.setup)},${Math.round(r.monthly)}`), `Total,${Math.round(shown.setup)},${Math.round(shown.monthly)}`].join('\n')], { type: 'text/csv' });
  const status = !shown.sharedAt ? 'Draft, not shared yet' : `Shared ${fmtDate(shown.sharedAt)} · ${decisionLabel[decisionOf(shown)].toLowerCase()}`;
  return <section className="p27-page prop27 prop28">
    <Headline title={<>Proposal v{shown.version} for {client.name}</>} lede={status}/>
    {!old && reviewOf(state, p)?.next === 'proposal' && !latest.sharedAt && <RevisedNote version={latest.version} client={client.name}/>}
    {old && <p className="notice"><CircleAlert size={15}/> You’re looking at v{shown.version}, kept as it was. <a className="btn-link sm" href={href('sell', 'proposal')}>Open v{latest.version}</a></p>}
    {!old && latest.sharedAt && !current && <p className="notice"><CircleAlert size={15}/> The scope or prices changed after v{latest.version} was shared. Continue shares v{latest.version + 1}{pending.length ? ', with a new ' + pending.map(a => resourceLabel[a].toLowerCase()).join(', ') : ''}; everything else stays as it is.</p>}

    <section className="cr28" aria-labelledby="cr28-h">
      <h2 id="cr28-h" className="p27-sub">Commercial review</h2>
      <div className="cr28-figs">
        <div className="cr28-fig"><small>One-time setup</small><strong>{usd(shown.setup)}</strong><span>Paid once, before go-live</span></div>
        <div className="cr28-fig monthly"><small>Monthly recurring</small><strong>{usd(shown.monthly)}<em>/month</em></strong><span>Every month it runs</span></div>
        <div className="cr28-fig days"><small>Valid for</small>{editable ? <NumberInput label="Days valid" value={latest.validDays} suffix="days" min={1} max={365} onChange={setDays}/> : <strong className="sm">{shown.validDays} days</strong>}</div>
      </div>
      {items.length > 1 && <ul className="cr28-items">{items.map(i => <li key={i.workId}><span>{i.name}</span><span>{usd(i.setup)} <small>setup</small></span><span>{usd(i.monthly)}<small>/mo</small></span></li>)}</ul>}
      <Disclosure title="Your costs and margin · never in the client’s resources">
        <dl className="facts"><div><dt>Your one-time cost</dt><dd>{usd(cost.once)} · setup margin {usd(shown.setup - cost.once)}</dd></div>
          <div><dt>Your monthly cost</dt><dd>{usd(cost.monthly)} · monthly margin {usd(shown.monthly - cost.monthly)}</dd></div></dl>
        <p className="fine">Estimates. Hosting and model costs use illustrative WeKan AI Studios rates checked {published.checked}; labour is illustrative.</p>
      </Disclosure>
    </section>

    {editable && <IntroSuggestion x={x} current={latest.intro} version={latest.version} scope={latest.scope}/>}
    <div className="pack-title"><h2 className="p27-sub">Resources you can share with your client</h2><StampMark s={packStamp(shown, { old, stale: !old && Boolean(latest.sharedAt) && !current })}/></div>
    <div className={'pack' + (old ? ' old' : '')}><ul className="assets res28">
      <li><span className="res28-ico" aria-hidden="true"><PlayCircle size={18}/></span><div className="grow"><strong>{resourceLabel.video}</strong>{tag('video')}
        <small>{recorded.length ? `Recorded simulation · sample data · ${Math.round(seconds)}-second clip` : 'No recording for this configuration yet'}</small></div>
        <div className="res28-acts">{recorded.length ? <>
          <button type="button" className="btn-ghost sm" onClick={() => { setMine(false); setWatch(true); }}><PlayCircle size={14}/> Watch</button>
          <button type="button" className="btn-ghost sm" onClick={() => recorded.forEach(c => downloadUrl(c.url, fileSlug(client.name + '-' + c.name) + '-walkthrough.webm'))}><Download size={14}/> Download</button></>
          : <button type="button" className="btn-ghost sm" onClick={() => { setMine(true); setWatch(true); }}><Clapperboard size={14}/> Generate from the sandbox</button>}</div></li>
      <li><span className="res28-ico" aria-hidden="true"><MonitorPlay size={18}/></span><div className="grow"><strong>{resourceLabel.demo}</strong>{tag('demo')}
        <small>{client.name} tries it with sample data · a public link, no sign-in</small></div>
        <div className="res28-acts">{links.map(l => <span key={l.url} className="res28-pair">
          <a className="btn-ghost sm" href={l.url} target="_blank" rel="noreferrer" aria-label={'Open ' + (links.length > 1 ? l.name : 'the interactive experience')}><ExternalLink size={14}/> Open{links.length > 1 ? ' ' + l.name : ''}</a>
          <button type="button" className="btn-ghost sm" aria-label={'Copy link' + (links.length > 1 ? ' to ' + l.name : '')} onClick={() => copy(l.url, 'Link')}><Link2 size={14}/> Copy link</button></span>)}</div></li>
      <li><span className="res28-ico" aria-hidden="true"><FileText size={18}/></span><div className="grow"><strong>{resourceLabel.brief}</strong>{tag('brief')}
        <small>Scope, requirements, limitations and investment · PDF, or copy as Markdown{shown.brief.includes(AI_WRITTEN) ? ' · includes text written by AI' : ''}</small></div>
        <div className="res28-acts">
          <button type="button" className="btn-ghost sm" onClick={() => { if (!openBlob(pdfFromMarkdown(shown.brief))) setFlash('The new tab was blocked. Use Download PDF instead.'); }}><ExternalLink size={14}/> Read PDF</button>
          <button type="button" className="btn-ghost sm" onClick={() => downloadBlob(file + '.pdf', pdfFromMarkdown(shown.brief))}><Download size={14}/> Download PDF</button>
          <button type="button" className="btn-ghost sm" onClick={() => copy(shown.brief, 'Markdown')}><Copy size={14}/> Copy Markdown</button></div></li>
      <li className="asset-estimate"><span className="res28-ico" aria-hidden="true"><Table2 size={18}/></span><div className="grow"><strong>{resourceLabel.estimate}</strong>{tag('estimate')}
        <small>{usd(shown.setup)} setup · {usd(shown.monthly)}/month · {shown.items.length} solution{shown.items.length === 1 ? '' : 's'} · CSV</small></div>
        <div className="res28-acts">
          <button type="button" className="btn-ghost sm" onClick={() => go('sell', 'economics')}><PenLine size={14}/> Review or edit</button>
          <button type="button" className="btn-ghost sm" onClick={() => downloadBlob(file + '-estimate.csv', estimateCsv())}><Download size={14}/> Download</button></div></li>
    </ul></div>
    <p className="copied res28-flash" role="status" aria-live="polite">{flash}</p>
    {(p.proposals?.length ?? 0) > 1 && <Disclosure title={`Versions (${p.proposals!.length})`}>
      <ul className="versions">{[...p.proposals!].reverse().map(v => <li key={v.version}><a href={href('sell', 'proposal') + (v.version === latest.version ? '' : (href('sell', 'proposal').includes('?') ? '&' : '?') + 'v=' + v.version)} aria-current={v.version === shown.version ? 'page' : undefined}>v{v.version}</a>
        <span>{fmtDate(v.at)}{v.basis ? ` · approved part of v${v.basis}` : ''}</span><span>{usd(v.setup)} + {usd(v.monthly)}/mo</span>{v.sharedAt ? <Status tone={toneOf(v.decision?.status)}>{decisionLabel[v.decision?.status ?? 'awaiting']}</Status> : <Status tone="idle">Draft</Status>}</li>)}</ul>
    </Disclosure>}
    <p className="fine">Nothing is sent from this app. Share these from your own email or meeting.</p>
    <Dock><button className="btn-primary lg" onClick={decision.proceed}>Continue <ArrowRight size={18}/></button></Dock>
    {decision.dialog}
    <Dialog open={watch} onClose={() => setWatch(false)} title={resourceLabel.video} closable className="vid28">
      {watch && (mine || !recorded.length ? <SessionVideo frames={frames.length ? frames : items.flatMap(i => guidedFrames(i.templateId, i.capabilities))} guided={!frames.length} title={p.name + ' for ' + client.name} file={file + '-session'}/>
        : recorded.map(c => <figure key={c.id} className="vid28-clip">
          <video src={c.url} poster={c.poster} controls autoPlay muted playsInline preload="metadata" aria-label={'Walkthrough of ' + c.name} onLoadedMetadata={e => { e.currentTarget.currentTime = c.rec.start; }}/>
          <figcaption><span>{recorded.length > 1 ? c.name + ' · ' : ''}Recorded simulation · sample data</span><a className="btn-link sm" href={c.url} download={fileSlug(client.name + '-' + c.name) + '-walkthrough.webm'}><Download size={13}/> Download</a></figcaption></figure>))}
      {watch && frames.length > 0 && recorded.length > 0 && <p className="vid28-alt"><button type="button" className="btn-link sm" onClick={() => setMine(m => !m)}>{mine ? 'Show the recorded walkthrough' : 'Make a video from your own sandbox runs'}</button></p>}
    </Dialog>
  </section>;
}

const toneOf = (d?: Decision) => d === 'approved' || d === 'partial' ? 'ok' as const : d === 'declined' ? 'bad' as const : d === 'changes' || d === 'postponed' ? 'warn' as const : 'idle' as const;
const assetIcon: Record<AssetId, typeof PlayCircle> = { video: PlayCircle, demo: MonitorPlay, brief: FileText, estimate: Table2 };

type Stamp = { text: string; tone: ReturnType<typeof toneOf> };
/** One stamp per pack, from the agency's own record: draft, shared, out of date or the recorded decision with its date. */
function packStamp(v: Proposal, { old = false, stale = false } = {}): Stamp {
  if (old) return { text: 'Older version · kept as it was', tone: 'idle' };
  if (stale) return { text: 'Out of date · scope or prices changed', tone: 'warn' };
  if (!v.sharedAt) return { text: 'Draft · not shared yet', tone: 'idle' };
  if (!v.decision || v.decision.status === 'awaiting') return { text: 'Shared ' + fmtDate(v.sharedAt), tone: 'idle' };
  return { text: decisionLabel[v.decision.status] + ' · ' + fmtDate(v.decision.at), tone: toneOf(v.decision.status) };
}
const StampMark = ({ s }: { s: Stamp }) => <span className={'st-stamp stamped ' + s.tone}>{s.text}</span>;

/* ---------- B3 · Client approval ---------- */

/** The client's answer, recorded by the agency. Closing it records nothing. */
function DecisionDialog({ p, client, works, edit, go, act, flush, open, onClose }: P & { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [view, setView] = useState<'choose' | 'partial' | 'rejected'>('choose');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const live = works.some(w => Boolean(liveRelease(w)));
  const [note, setNote] = useState('');
  const [keepWorks, setKeepWorks] = useState<string[]>([]);
  const [keepCaps, setKeepCaps] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!open) return;
    setView('choose'); setNote('');
    setKeepWorks(works.map(w => w.id));
    setKeepCaps(Object.fromEntries(works.map(w => [w.id, enabledCapabilities(templateById(w.templateId)!, w.config.capabilities).map(c => c.id)])));
  }, [open]);
  const x = latestProposal(p);
  const decide = (fn: (s: Workspace, pr: Project) => void, to: [Phase, string]) => {
    edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (pr && latestProposal(pr)?.sharedAt) fn(s, pr); });
    onClose();
    go(...to);
  };
  const back = <button type="button" className="btn-link sm dc28-back" onClick={() => setView('choose')}><ArrowLeft size={13}/> Back</button>;
  return <Dialog open={open} onClose={onClose} title={`Has ${client.name} approved the proposal?`} closable className="dc28">
    {x && <p className="dc28-ctx">Proposal v{x.version} · {usd(x.setup)} setup and {usd(x.monthly)}/month</p>}
    {view === 'choose' && <>
      <div className="dc28-choices">
        <div className="dc28-approved">
          <button type="button" className="dc28-choice ok" onClick={() => decide((s, pr) => { delete pr.archived; recordDecision(s, pr, 'approved'); }, ['deliver', 'setup'])}>
            <CheckCircle2 size={20} aria-hidden="true"/><span><strong>Approved</strong><small>Implementation starts from this version</small></span><ArrowRight size={16} aria-hidden="true"/></button>
          {works.length > 0 && <button type="button" className="btn-link sm dc28-part" onClick={() => setView('partial')}>Only part of it?</button>}
        </div>
        <button type="button" className="dc28-choice" onClick={() => decide((s, pr) => { recordDecision(s, pr, 'changes'); startRevision(pr); }, ['sell', 'revision'])}><PenLine size={20} aria-hidden="true"/><span><strong>Requested changes</strong><small>Describe what they asked for, review the impact, then share a new version</small></span><ArrowRight size={16} aria-hidden="true"/></button>
        <button type="button" className="dc28-choice" onClick={() => setView('rejected')}><XCircle size={20} aria-hidden="true"/><span><strong>Rejected</strong><small>Put it on hold or close the opportunity</small></span><ArrowRight size={16} aria-hidden="true"/></button>
      </div>
      <p className="dc28-wait">Still awaiting a response? You can close this and come back later.</p>
    </>}
    {view === 'partial' && <>
      {back}
      <h3 className="dc28-q">What did {client.name} approve?</h3>
      <p className="muted dc28-help">What’s left out isn’t lost: solutions move to their own project, and capabilities can be added back later.</p>
      <div className="partial">{works.map(w => { const t = templateById(w.templateId)!; const on = keepWorks.includes(w.id); return <div key={w.id} className="partial-item">
        <label className="check-row"><input type="checkbox" checked={on} onChange={e => setKeepWorks(k => e.target.checked ? [...k, w.id] : k.filter(y => y !== w.id))}/> <strong>{nameOf(w)}</strong></label>
        {on && <ul>{enabledCapabilities(t, w.config.capabilities).map(c => <li key={c.id}><label className="check-row"><input type="checkbox" checked={c.core || keepCaps[w.id]?.includes(c.id)} disabled={c.core}
          onChange={e => setKeepCaps(k => ({ ...k, [w.id]: e.target.checked ? [...(k[w.id] ?? []), c.id] : (k[w.id] ?? []).filter(y => y !== c.id) }))}/> {c.name}{c.core && <small> · always included</small>}</label></li>)}</ul>}
      </div>; })}</div>
      <div className="dc28-foot"><button type="button" className="btn-primary" disabled={!keepWorks.length} onClick={() => decide((s, pr) => { delete pr.archived; applyPartialApproval(s, pr, { workIds: keepWorks, capabilities: keepCaps }); }, ['deliver', 'setup'])}>Confirm what was approved <ArrowRight size={16}/></button></div>
    </>}
    {view === 'rejected' && <>
      {back}
      <h3 className="dc28-q">What would you like to do with this opportunity?</h3>
      <div className="dc28-routes">
        <button type="button" className="dc28-choice" onClick={() => decide((s, pr) => { delete pr.archived; recordDecision(s, pr, 'declined', { note }); }, ['sell', 'approval'])}>
          <PauseCircle size={18} aria-hidden="true"/><span><strong>Put on hold</strong><small>It stays in your projects, marked on hold</small></span><ArrowRight size={16} aria-hidden="true"/></button>
        <button type="button" className="dc28-choice danger" disabled={live} onClick={() => setConfirmDelete(true)}>
          <Trash2 size={18} aria-hidden="true"/><span><strong>Delete project</strong><small>{live ? 'Not available while a release is live' : 'Removes this project and its work permanently'}</small></span><ArrowRight size={16} aria-hidden="true"/></button>
      </div>
      <label className="ed2-field dc28-note"><span>Why? <small>Optional</small></span><textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="For example, no budget until the new financial year"/></label>
      <p className="fine">{client.name} and its other projects stay either way.</p>
    </>}
    <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${p.name}?`} closable className="dc30-delete">
      <p>This permanently deletes the project, its solutions, proposals and history. It can’t be undone.</p>
      <p className="muted">{client.name} and its other projects aren’t affected.</p>
      <div className="dc28-foot">
        <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
        <button type="button" className="btn-danger" onClick={() => {
          setConfirmDelete(false); onClose();
          // Deleted on the server, which refuses while anything is live (409 PROJECT_LIVE).
          flush().then(() => act(() => deleteProjectApi(p.id))).then(() => navigate('/clients/' + client.id)).catch(() => {});
        }}><Trash2 size={15}/> Delete project</button>
      </div>
    </Dialog>
  </Dialog>;
}

function Approval(x: P) {
  const { state, p, client, href, go, edit } = x;
  const latest = latestProposal(p);
  const shared = [...(p.proposals ?? [])].reverse().find(y => y.sharedAt);
  const decision = useDecision(x);
  if (!shared || !latest) return <section className="p27-page narrow"><Headline title="Share the proposal first" lede={`Once ${client.name} has it, record their answer here.`}/>
    <Dock><button className="btn-primary lg" onClick={() => go('sell', latest ? 'proposal' : 'economics')}>Open the proposal <ArrowRight size={18}/></button></Dock></section>;
  const ok = approved(state, p);
  const stale = agreementStale(state, p);
  const d = decisionOf(latest);
  const ready = ok && (d === 'approved' || d === 'partial' || Boolean(p.agreement));
  const at = latest.sharedAt ? latest : shared;
  const hold = d === 'declined' && !p.archived;
  const stamp: Stamp = stale ? packStamp(at, { stale })
    : ready && p.agreement ? { text: (d === 'partial' ? decisionLabel.partial : decisionLabel.approved) + ' · ' + fmtDate(p.agreement.at), tone: 'ok' }
    : d === 'declined' && at.decision ? { text: (hold ? 'On hold' : 'Closed') + ' · ' + fmtDate(at.decision.at), tone: hold ? 'warn' : 'bad' }
    : packStamp(at);
  const title = ready ? <>{client.name} approved v{p.agreement?.proposal ?? latest.version}</>
    : d === 'changes' ? <>{client.name} requested changes</>
    : d === 'declined' ? (p.archived ? <>The opportunity with {client.name} is closed</> : <>The opportunity with {client.name} is on hold</>)
    : d === 'postponed' ? <>{client.name} postponed their decision</>
    : <>Waiting for {client.name}’s decision</>;
  return <section className="p27-page narrow appr27">
    <Headline title={title}
      lede={ready ? <>Recorded {fmtDate(p.agreement!.at)} · {usd(p.agreement!.setup)} setup and {usd(p.agreement!.monthly)}/mo. Implementation builds exactly this version.</> : <>Proposal v{at.version}, shared {fmtDate(at.sharedAt!)}{at.decision?.followUp ? ' · follow up ' + fmtDate(at.decision.followUp) : ''}.</>}/>
    {stale && <p className="notice"><CircleAlert size={15}/> The scope or prices changed after {client.name} approved. Production stays locked until they approve the new version. <a className="btn-link sm" href={href('sell', 'proposal')}>Open the proposal</a></p>}
    {!latest.sharedAt && <p className="notice"><CircleAlert size={15}/> v{latest.version} hasn’t been shared yet. Recording the decision marks it as shared. <a className="btn-link sm" href={href('sell', 'proposal')}>Review it first</a></p>}
    <div className="pack pack-sum"><div className="pack-sheet">
      <div className="pack-sum-head"><div><strong>Proposal v{at.version}</strong><small>Four assets · {usd(at.setup)} setup · {usd(at.monthly)}/month</small></div><StampMark s={stamp}/></div>
      <ul className="pack-assets">{assetIds.map(a => { const Icon = assetIcon[a]; return <li key={a}><Icon size={15} aria-hidden="true"/>{resourceLabel[a]}</li>; })}</ul>
      {!ready && at.decision?.note && <p className="pack-note">“{at.decision.note}”</p>}
    </div></div>
    {!ready && d === 'changes' && latest.sharedAt && <p className="muted">Describe what {client.name} asked for. You’ll review the impact on the solution, scope and prices before a new version is made.</p>}
    {(p.proposals ?? []).some(y => y.decision) && <Disclosure title="History">
      <ul className="versions">{[...(p.proposals ?? [])].reverse().filter(y => y.decision).map(y => <li key={y.version}><span>v{y.version}</span><Status tone={toneOf(y.decision!.status)}>{decisionLabel[y.decision!.status]}</Status>
        <span>{fmtDate(y.decision!.at)}</span>{y.decision!.evidence && <small>{y.decision!.evidence}</small>}{y.decision!.note && <small>“{y.decision!.note}”</small>}</li>)}</ul>
    </Disclosure>}
    <p className="fine">Nothing is signed or sent from this app, and no contract is created.</p>
    <Dock>
      {ready ? <button className="btn-primary lg" onClick={() => go('deliver', 'setup')}>Start implementation <ArrowRight size={18}/></button>
        : d === 'changes' && latest.sharedAt ? <button className="btn-primary lg" onClick={() => { if (!p.revision) edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (pr) startRevision(pr); }); go('sell', 'revision'); }}>{p.revision ? 'Continue the revision' : 'Describe the changes'} <ArrowRight size={18}/></button>
        : <button className="btn-primary lg" onClick={decision.proceed}>Record the decision <ArrowRight size={18}/></button>}
    </Dock>
    {decision.dialog}
  </section>;
}

export type { Proposal };

/**
 * M42 A7 (D32): a suggested opening paragraph for the brief, only while the version is an unshared draft. Accepting it sets
 * the project's intro and regenerates the draft in place; a shared version never changes.
 */
function IntroSuggestion({ x, current, version, scope }: { x: P; current: string; version: number; scope: string }) {
  const { p, edit } = x;
  const ai = useProjectAi(p.id, 'intro', [version, scope, p.problem ?? ''].join('|'));
  const dismissed = useDismissed();
  const text = ai.answer?.intro?.trim();
  if (!text || text === current.trim() || dismissed.has(text)) return null;
  return <AiSuggestions title="An opening paragraph for the brief" note="No prices or numbers: the brief adds those itself. The client sees it only after you accept and share.">
    <AiItem label="the suggested opening paragraph" acceptLabel="Use in the brief" detail={<>Now: {current}</>}
      onAccept={() => edit(s => { const pr = s.projects?.find(y => y.id === p.id); if (!pr || latestProposal(pr)?.sharedAt) return; pr.intro = text; pr.aiIntro = text; generateProposal(s, pr); })}
      onDismiss={() => dismissed.add(text)}>{text}</AiItem>
  </AiSuggestions>;
}
