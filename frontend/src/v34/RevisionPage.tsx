import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AiItem, AiSuggestions, useAiFeature, useDismissed, useProjectAi } from './Ai';
import { AI_READS, AI_SUGGESTED } from '@agentkit/domain';
import { ArrowDown, ArrowLeft, ArrowRight, Check, CircleAlert, FileText, Link2, Paperclip, Plus, RotateCcw, X } from 'lucide-react';
import { framingFor, templateById } from '@agentkit/domain';
import { decisionOf, latestProposal, reviewLabel, type ReviewStep } from '@agentkit/domain';
import { usd } from '@agentkit/domain';
import { applyRevision, areaLabel, planRevision, startRevision, type Area, type RevisionQuestion as Question, type RevisionAnswer, type RevisionDraft, type RevisionFile } from '@agentkit/domain';
import { Dock, NumberInput } from './ui';
import { useReadToEnd } from './Craft';
import { Navigate, useNavigate } from 'react-router-dom';
import { Headline, type P } from '../screens/project/Project';

const stageNames = ['Request', 'Clarify', 'Review'] as const;
const stageIds: RevisionDraft['stage'][] = ['capture', 'clarify', 'review'];
const allAreas: Area[] = ['capabilities', 'rules', 'systems', 'approval', 'pricing', 'volume', 'delivery', 'assistance', 'proposal'];
const kb = (n: number) => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const filesOf = (list: FileList | null): RevisionFile[] => [...(list ?? [])].map(f => ({ name: f.name, size: f.size, type: f.type }));

/**
 * The client asked for changes: describe them, settle what the request leaves open, review every area that moves, and
 * confirm. Nothing changes in the project until Confirm changes, and then everything changes together.
 */
export function Revision(x: P) {
  const navigate = useNavigate();
  const { state, p, client, works, edit, editP, go, href } = x;
  const shared = [...(p.proposals ?? [])].reverse().find(y => y.sharedAt);
  const open = Boolean(p.revision) || decisionOf(shared) === 'changes';
  useEffect(() => { if (open && !p.revision) editP(pr => { startRevision(pr); }); }, [open, Boolean(p.revision)]);
  const d = p.revision;
  const [error, setError] = useState('');
  const plan = useMemo(() => d && d.stage !== 'capture' ? planRevision(state, p, d) : undefined, [state, d]);
  // Confirming applies everything at once, so it waits until the whole before → after review has been shown.
  const shown = useReadToEnd(d?.stage === 'review' ? 'review:' + d.request + JSON.stringify(d.answers ?? {}) : 'off');
  const [nudged, setNudged] = useState(0);
  if (!open) return <Navigate to={href('sell', 'approval')} replace/>;
  if (!d) return null;
  const set = (patch: Partial<RevisionDraft>) => editP(pr => { if (pr.revision) Object.assign(pr.revision, patch); });
  const answer = (id: string, v: RevisionAnswer) => editP(pr => { if (pr.revision) pr.revision.answers = { ...pr.revision.answers, [id]: v }; });
  const stage = (s: RevisionDraft['stage']) => { setError(''); set({ stage: s }); window.scrollTo({ top: 0 }); };
  const cancel = () => { editP(pr => { delete pr.revision; }); go('sell', 'approval'); };
  const confirm = () => {
    try {
      const { next, phase, step } = applyRevision(structuredClone(state), p.id);
      edit(s => { s.work = next.work; s.projects = next.projects; });
      navigate(href(phase, step));
      window.scrollTo({ top: 0 });
    } catch (e) { setError(e instanceof Error ? e.message : 'The revision couldn’t be applied.'); }
  };
  const at = stageIds.indexOf(d.stage);
  const solution = works.map(w => framingFor(templateById(w.templateId)!, w.config.capabilities).name).join(' and ');
  const lede = d.stage === 'capture' ? 'Tell us what needs to change. We’ll help refine the solution, update the scope and recalculate the proposal.'
    : d.stage === 'clarify' ? 'Check what we matched, then answer only what the request leaves open.' : 'Everything that changes, by area. Nothing is applied until you confirm.';
  return <section className="p27-page rv30">
    <Headline title={<>What would {client.name} like to change?</>} lede={lede}/>
    <ol className="rv30-steps" aria-label="Revision steps">{stageNames.map((n, i) => <li key={n} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
      <span aria-hidden="true">{i < at ? <Check size={12}/> : i + 1}</span>{n}</li>)}</ol>

    {d.stage === 'capture' && <Capture d={d} set={set} client={client.name} version={d.fromVersion}/>}
    {d.stage === 'clarify' && plan && <Clarify d={d} plan={plan} set={set} answer={answer} solution={solution} projectId={p.id}/>}
    {d.stage === 'review' && plan && <Review d={d} plan={plan} answer={answer} client={client.name}/>}
    {d.stage === 'review' && shown.end}

    {error && <div className="notice rv30-error" role="alert"><CircleAlert size={15}/> <span>{error} Nothing in the project was changed.</span>
      <button type="button" className="btn-link sm" onClick={confirm}><RotateCcw size={13}/> Try again</button><button type="button" className="btn-link sm" onClick={cancel}>Cancel the revision</button></div>}

    <Dock note={d.stage === 'review' && plan && !plan.changed ? <span className="muted">Nothing changes yet. Go back and adjust the answers.</span>
      : d.stage === 'review' && !shown.reached ? <span key={nudged} id="rv-gate" className={'rte34-hint' + (nudged ? ' nudge' : '')}><ArrowDown size={14} aria-hidden="true"/> Scroll to the end of the changes to confirm them</span> : undefined}>
      {d.stage === 'capture' ? <button type="button" className="btn-ghost lg" onClick={cancel}>Cancel</button>
        : <button type="button" className="btn-ghost lg" onClick={() => stage(stageIds[at - 1])}><ArrowLeft size={16}/> Back</button>}
      {d.stage === 'capture' && <button className="btn-primary lg" disabled={!d.request.trim()} onClick={() => stage('clarify')}>Continue <ArrowRight size={18}/></button>}
      {d.stage === 'clarify' && <button className="btn-primary lg" onClick={() => stage('review')}>Review changes <ArrowRight size={18}/></button>}
      {d.stage === 'review' && <button className={'btn-primary lg' + (shown.reached ? ' rte34-ready' : ' rte34-wait')} disabled={!plan?.changed} aria-disabled={!shown.reached || undefined} aria-describedby={shown.reached ? undefined : 'rv-gate'} onClick={() => shown.reached ? confirm() : setNudged(n => n + 1)}>Confirm changes <ArrowRight size={18}/></button>}
    </Dock>
  </section>;
}

function Capture({ d, set, client, version }: { d: RevisionDraft; set: (p: Partial<RevisionDraft>) => void; client: string; version: number }) {
  const [link, setLink] = useState('');
  const readByAi = useAiFeature('revision');
  const addLink = () => { const v = link.trim(); if (!v) return; set({ links: [...new Set([...d.links, /^https?:\/\//i.test(v) ? v : 'https://' + v])] }); setLink(''); };
  return <div className="rv30-capture">
    <label className="ed2-field rv30-main"><span>What did {client} ask for? <small>About proposal v{version}{readByAi ? ' · ' + AI_READS : ''}</small></span>
      <textarea rows={5} maxLength={4000} value={d.request} onChange={e => set({ request: e.target.value })} autoFocus
        placeholder="For example: they want advisor consultations instead of plain bookings, no CRM updates for now, and a lower setup fee."/></label>
    <label className="ed2-field"><span>Additional requirements <small>Optional · one per line</small></span>
      <textarea rows={3} maxLength={2000} value={d.extra} onChange={e => set({ extra: e.target.value })} placeholder="For example: replies in Hindi and English"/></label>
    <div className="rv30-refs">
      <div className="ed2-field"><span>Relevant links <small>Optional · kept as references, never opened by the app</small></span>
        <div className="rv30-inline"><input type="url" inputMode="url" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} placeholder="https://" aria-label="Link"/>
          <button type="button" className="btn-ghost" onClick={addLink} disabled={!link.trim()}><Plus size={14}/> Add</button></div>
        {d.links.length > 0 && <ul className="rv30-list">{d.links.map(l => <li key={l}><Link2 size={14} aria-hidden="true"/><span>{l}</span><button type="button" className="rv30-x" aria-label={'Remove ' + l} onClick={() => set({ links: d.links.filter(y => y !== l) })}><X size={14}/></button></li>)}</ul>}
      </div>
      <FilePick d={d} set={set} label="Supporting documents" note="Optional · kept by name and size; nothing is uploaded or read"/>
    </div>
  </div>;
}

function FilePick({ d, set, label, note }: { d: RevisionDraft; set: (p: Partial<RevisionDraft>) => void; label: string; note: string }) {
  return <div className="ed2-field"><span>{label} <small>{note}</small></span>
    <label className="rv30-file"><Paperclip size={15} aria-hidden="true"/> Choose files<input type="file" multiple onChange={e => { set({ files: [...d.files, ...filesOf(e.target.files).filter(f => !d.files.some(y => y.name === f.name))] }); e.target.value = ''; }}/></label>
    {d.files.length > 0 && <ul className="rv30-list">{d.files.map(f => <li key={f.name}><FileText size={14} aria-hidden="true"/><span>{f.name} <small>{kb(f.size)}</small></span><button type="button" className="rv30-x" aria-label={'Remove ' + f.name} onClick={() => set({ files: d.files.filter(y => y.name !== f.name) })}><X size={14}/></button></li>)}</ul>}
  </div>;
}

type Plan = ReturnType<typeof planRevision>;

function Clarify({ d, plan, set, answer, solution, projectId }: { d: RevisionDraft; plan: Plan; set: (p: Partial<RevisionDraft>) => void; answer: (id: string, v: RevisionAnswer) => void; solution: string; projectId: string }) {
  const a = plan.analysis;
  const missing = allAreas.filter(x => !a.areas.includes(x));
  // M42 A8 (D32): areas the model reads in the request that the word match missed; each is added only when accepted.
  const request = [d.request, d.extra].filter(Boolean).join('\n\n');
  const ai = useProjectAi(projectId, 'revision', request, { body: { request }, when: Boolean(request.trim()) });
  const dismissed = useDismissed();
  const suggested = (ai.answer?.areas ?? []).filter((x): x is Area => missing.includes(x as Area) && !(d.areas ?? []).includes(x as Area) && !dismissed.has(x));
  return <div className="rv30-clarify">
    <section className="rv30-found" aria-labelledby="rv30-found">
      <h2 id="rv30-found" className="p27-sub">What we matched <small>Against {solution}’s capabilities, rules, systems and prices. A word match, so check it.</small></h2>
      {a.found.length ? <ul className="rv30-chips">{a.found.map((f, i) => <li key={i} title={'From: “' + f.clause + '”'}><small>{areaLabel[f.area]}</small>{f.text}</li>)}</ul>
        : <p className="muted">Nothing in the request matched this solution directly. Choose below what it affects.</p>}
      {a.settled.length > 0 && <p className="rv30-settled"><Check size={14} aria-hidden="true"/> Already in place: {a.settled.join(' ')}</p>}
      {a.unsupported.length > 0 && <div className="notice rv30-limits"><CircleAlert size={15}/><div><strong>Not something this solution does</strong>
        <ul>{a.unsupported.map(u => <li key={u.clause}>“{u.clause}” · {u.reason}</li>)}</ul></div></div>}
    </section>
    {a.questions.length > 0 && <section className="rv30-qs" aria-label="Questions">{a.questions.map(q => <Ask key={q.id} q={q} d={d} set={set} answer={answer}/>)}</section>}
    {suggested.length > 0 && <AiSuggestions title="The request may also affect" note="Read from the client's request. Adding an area only opens its questions; nothing changes until you review.">
      {suggested.map(x => <AiItem key={x} label={areaLabel[x]} acceptLabel="Add" onAccept={() => set({ areas: [...new Set([...(d.areas ?? []), x])], aiAreas: [...new Set([...(d.aiAreas ?? []), x])] })} onDismiss={() => dismissed.add(x)}>{areaLabel[x]}</AiItem>)}
    </AiSuggestions>}
    {(d.aiAreas ?? []).some(x => (d.areas ?? []).includes(x)) && <p className="ai-by">{AI_SUGGESTED}: {(d.aiAreas ?? []).filter(x => (d.areas ?? []).includes(x)).map(x => areaLabel[x]).join(', ')}</p>}
    {missing.length > 0 && <div className="rv30-more"><span>Anything else this affects?</span>
      <div>{missing.map(x => <button key={x} type="button" className="btn-ghost sm" onClick={() => set({ areas: [...new Set([...(d.areas ?? []), x])] })}><Plus size={13}/> {areaLabel[x]}</button>)}</div></div>}
  </div>;
}

function Ask({ q, d, set, answer }: { q: Question; d: RevisionDraft; set: (p: Partial<RevisionDraft>) => void; answer: (id: string, v: RevisionAnswer) => void }) {
  const v = d.answers[q.id] ?? ('value' in q ? q.value : undefined);
  const field = (body: ReactNode) => <fieldset className="rv30-q"><legend>{q.label}</legend>{q.help && <p className="rv30-help">{q.help}</p>}{body}</fieldset>;
  if (q.kind === 'caps' || q.kind === 'multi') {
    const on = (v as string[]) ?? [];
    return field(<ul className="rv30-opts">{q.options.map(o => <li key={o.value}><label className="check-row"><input type="checkbox" checked={on.includes(o.value)} onChange={e => answer(q.id, e.target.checked ? [...on, o.value] : on.filter(y => y !== o.value))}/>
      <span><strong>{o.label}</strong>{o.matched && <em className={'rv30-tag ' + o.matched}>{o.matched === 'add' ? 'Asked to add' : 'Asked to remove'}</em>}{o.detail && <small>{o.detail}</small>}</span></label></li>)}</ul>);
  }
  if (q.kind === 'single') return field(<div className="rv30-seg" role="radiogroup" aria-label={q.label}>{q.options.map(o => <label key={o.value} className={v === o.value ? 'on' : ''}><input type="radio" name={q.id} checked={v === o.value} onChange={() => answer(q.id, o.value)}/>{o.label}</label>)}</div>);
  if (q.kind === 'number') return field(<NumberInput label={q.label} value={v as number} min={q.min} max={q.max} prefix={q.prefix} suffix={q.unit} onChange={n => answer(q.id, n)}/>);
  if (q.kind === 'prices') { const pr = v as { setup: number; monthly: number }; return field(<div className="rv30-prices">
    <label><small>One-time setup</small><NumberInput label="Setup price" value={pr.setup} prefix="$" onChange={n => answer(q.id, { ...pr, setup: n })}/></label>
    <label><small>Monthly</small><NumberInput label="Monthly price" value={pr.monthly} prefix="$" suffix="/mo" onChange={n => answer(q.id, { ...pr, monthly: n })}/></label></div>); }
  if (q.kind === 'date') return field(<input className="rv30-date" type="date" value={(v as string) ?? ''} onChange={e => answer(q.id, e.target.value)} aria-label={q.label}/>);
  if (q.kind === 'files') return <FilePick d={d} set={set} label={q.label} note={q.help ?? ''}/>;
  return field(q.id === 'intro' ? <textarea className="rv30-text" rows={4} value={(v as string) ?? ''} onChange={e => answer(q.id, e.target.value)} aria-label={q.label}/>
    : <input className="rv30-text" value={(v as string) ?? ''} placeholder={q.placeholder} onChange={e => answer(q.id, e.target.value)} aria-label={q.label}/>);
}

function Review({ d, plan, answer, client }: { d: RevisionDraft; plan: Plan; answer: (id: string, v: RevisionAnswer) => void; client: string }) {
  const order = ['Solution', 'Requirements', 'Scope', 'Implementation', 'Economics', 'Proposal'] as const;
  const rows = order.map(area => plan.rows.find(r => r.area === area)).filter(Boolean) as Plan['rows'];
  return <div className="rv30-review">
    <div className="rv30-totals" role="group" aria-label="Prices after the revision">
      <div><small>One-time setup</small><strong>{usd(plan.after.setup)}</strong>{Math.round(plan.after.setup) !== Math.round(plan.before.setup) && <span>was {usd(plan.before.setup)}</span>}</div>
      <div><small>Monthly</small><strong>{usd(plan.after.monthly)}<em>/mo</em></strong>{Math.round(plan.after.monthly) !== Math.round(plan.before.monthly) && <span>was {usd(plan.before.monthly)}/mo</span>}</div>
      <div><small>Proposal</small><strong>v{plan.nextVersion}</strong><span>waits for {client}’s approval</span></div>
    </div>
    {plan.reprice.map(r => { const key = 'reprice:' + r.workId; const v = (d.answers[key] as string) ?? 'keep'; return <fieldset key={key} className="rv30-q rv30-reprice"><legend>Your costs changed. Which prices go in v{plan.nextVersion}?</legend>
      <div className="rv30-seg" role="radiogroup" aria-label="Prices">
        <label className={v === 'keep' ? 'on' : ''}><input type="radio" name={key} checked={v === 'keep'} onChange={() => answer(key, 'keep')}/>Keep {usd(r.current.setup)} + {usd(r.current.monthly)}/mo</label>
        <label className={v === 'suggested' ? 'on' : ''}><input type="radio" name={key} checked={v === 'suggested'} onChange={() => answer(key, 'suggested')}/>Use the new suggestion {usd(r.suggested.setup)} + {usd(r.suggested.monthly)}/mo</label>
      </div></fieldset>; })}
    {rows.length ? <dl className="rv30-diff">{rows.map(r => <div key={r.area}><dt>{r.area}</dt><dd><ul>{r.items.map((i, n) => <li key={n}><span>{i.text}</span>
      {i.before !== undefined && <span className="rv30-ba"><s>{i.before}</s><ArrowRight size={13} aria-hidden="true"/><b>{i.after}</b></span>}</li>)}</ul></dd></div>)}</dl>
      : <p className="muted">Nothing changes yet.</p>}
    {plan.analysis.unsupported.length > 0 && <p className="fine">Not changed: {plan.analysis.unsupported.map(u => '“' + u.clause + '”').join(', ')}. {plan.analysis.unsupported.some(u => u.recorded) ? 'Custom items are recorded with the quote pending.' : ''}</p>}
    {plan.changed && <p className="rv31-kind"><small>Type of change</small>{plan.kinds.join(' · ')}</p>}
    {plan.changed && <p className="fine">Confirming applies these changes together. You’ll then review {plan.steps.map(s => reviewLabel[s].toLowerCase()).join(', then ')} in that order; v{plan.nextVersion} is generated from the confirmed scope and prices. Implementation stays closed until {client} approves it.</p>}
  </div>;
}

/** Shown on the proposal after a revision is applied. */
/**
 * After Confirm changes: the affected sections in order, the current one marked. Shown on each of those pages until the revised
 * proposal is shared. A commercial-only revision lists Economics and Proposal only.
 */
export function RevisionTrail({ steps, kinds, version, at, href }: { steps: { id: ReviewStep; done: boolean }[]; kinds: string[]; version: number; at: ReviewStep | undefined; href: (s: ReviewStep) => string }) {
  return <nav className="rv31-trail" aria-label={`Reviewing the changes for v${version}`}>
    <p><b>Reviewing requested changes</b><span>{kinds.join(' · ')}</span></p>
    <ol>
      <li className="done"><Check size={13} aria-hidden="true"/><span>Requested changes</span></li>
      {steps.map(s => <li key={s.id} className={(s.done ? 'done' : '') + (s.id === at ? ' here' : '')}>
        {s.done ? <Check size={13} aria-hidden="true"/> : <span className="dot" aria-hidden="true"/>}
        <a href={href(s.id)} aria-current={s.id === at ? 'step' : undefined}>{s.id === 'proposal' ? `Proposal v${version}` : reviewLabel[s.id]}</a>{s.done && <span className="sr-only"> (reviewed)</span>}
      </li>)}
    </ol>
  </nav>;
}

export function RevisedNote({ version, client }: { version: number; client: string }) {
  return <p className="change-flash rv30-done" role="status"><Check size={15}/> v{version} includes the changes {client} asked for. Share it, then press Continue to record their answer.</p>;
}

