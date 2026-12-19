import { useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, CircleAlert, CircleHelp, Eye, HeartPulse, Layers, Loader2, PenLine, PhoneCall, Play, Plus, Receipt, Smartphone, Sparkles, Store, Undo2, X } from 'lucide-react';
import {
  buildHours, compatible, customConnectorHours, defaultValue, enabledCapabilities, framingFor, knownSystems, requiredIntegrations, ruleText, ruleValues, rulesFor, templateById, templates,
  type Rule, type Template,
} from '@agentkit/domain';
import { ContextInput, contextKey } from './Context';
import { SolutionDiagram, type View } from './Diagram';
import { AI_WRITTEN, AI_SUGGESTED, AI_READS, findingsFor, hostOf, nameOf, intakeExcerpts, intakeSummary, type FindingIcon, type Match, type SiteFinding } from '@agentkit/domain';
import { Experience, AppPreview } from './Experience';
import { Explore } from './Explore';
import { answerLabel, joinAnswer, splitAnswer, type Asked, type Question } from '@agentkit/domain';
import {
  clientDocuments, addComponent, applySystemAnswer, baseFacts, capabilitiesFor, components, createProject, customConnectors, demoClientFor, isCustomSystem, layersFor,
  rankedFor, reviewBlocks, reviewOf, scopeFingerprint, syncEffort, type Client, type Config, type Requirement, type Work,
} from '@agentkit/domain';
import { Ask } from './Opportunity';
import { hasRun } from './Playground';
import { economics, usdc, type Estimate } from '@agentkit/domain';
import { readClientSite } from '../api/clients';
import { useWorkspace } from '../app/WorkspaceContext';
import { acceptanceCriteria, assessRequirement, humanResponsibilities, weakFit } from '@agentkit/domain';
import { Dialog, Disclosure, Dock, reduceMotion, Toggle, useFlash } from './ui';
import { Headline, fmtDate, now, type P, type PW } from '../screens/project/Project';
import { SuccessMark, useReadToEnd, useTypedFindings } from './Craft';
import { SummaryStamp, RetrySummary, commonOrigin, originLabel, FindingEvidence } from './FindingSources';
import { editedBy } from './aiLabel';
import { AI_ORDERED, AiItem, AiSuggestions, useAiFeature, useDismissed, useProjectAi } from './Ai';

export function Discover(x: P & { questions: Asked[] }) {
  if (x.step === 'questions') return <Questions {...x}/>;
  if (x.step === 'understanding') return <Understanding {...x}/>;
  if (x.step === 'solutions') return <Solutions {...x}/>;
  if (x.step === 'scope' && x.w && x.t) return <Scope {...x} w={x.w} t={x.t}/>;
  return <ClientDetails {...x}/>;
}

/** What more context would change, per template, in the client's terms. Advice, not a requirement. */
const contextGain: Record<string, (name: string) => string> = {
  knowledge: n => `${n}’s policy or product documents, so answers cite what ${n} actually says`,
  leads: n => `How ${n} qualifies a lead today, so follow-ups ask what their team would`,
  reactivation: n => `What ${n} offers returning customers, so messages make an offer they can keep`,
  onboarding: n => `The documents ${n} collects from new starters, so the checklist matches theirs`,
  briefing: n => `The numbers ${n}’s managers check every week, so the briefing leads with them`,
  requests: n => `Who approves what at ${n}, so requests reach the right person first time`,
  shopify: n => `${n}’s delivery and returns policy, so answers stay within what they allow`,
};

/* ---------- A1 · Client details ---------- */

function ClientDetails({ p, client, works, query, editP, editClient, go, questions, state }: P & { questions: Asked[] }) {
  const [intakeBusy, setIntakeBusy] = useState(false);
  const welcome = query.has('welcome');
  const [name, setName] = useState(client.name);
  const [website, setWebsite] = useState(client.website);
  const [error, setError] = useState('');
  const gains = works.map(w => contextGain[w.templateId]?.(client.name)).filter(Boolean) as string[];
  const carried = [client.site && client.site.status === 'read' ? 'what we read from ' + hostOf(client.website) : '', client.note.trim() ? 'your notes' : '',
    client.files?.length ? client.files.length + ' file' + (client.files.length === 1 ? '' : 's') : '', works.length ? 'the ' + nameOf(works[0]) : ''].filter(Boolean);
  function saveIdentity() {
    if (!name.trim()) { setError('Add the client’s name.'); return false; }
    if (website.trim() && !hostOf(website)) { setError('That website doesn’t look right. Try something like example.com.'); return false; }
    const other = state.clients.find(c => c.id !== client.id && hostOf(c.website) && hostOf(c.website) === hostOf(website));
    if (other) { setError(`${other.name} already uses ${hostOf(website)}.`); return false; }
    const moved = hostOf(website) !== hostOf(client.website);
    if (name.trim() !== client.name || website.trim() !== client.website) editClient({ name: name.trim(), website: website.trim(), nameEdited: name.trim() !== client.name || client.nameEdited, ...(moved ? { site: undefined, findings: undefined } : {}) });
    return true;
  }
  const confirm = () => { if (!saveIdentity()) return; editP(x => { x.clientConfirmed = now(); }); go('discover', questions.length ? 'questions' : 'understanding'); };
  return <section className="p27-page narrow">
    <Headline title={<>Let’s get {client.name} ready.</>}
      lede={<>{welcome && carried.length > 0 ? 'Your preview came with you, so most of this is done. ' : ''}Check the details, fix anything that’s off and add what would make the solution feel like {client.name}’s own. {questions.length ? 'Then a few quick questions.' : 'Then we’ll show what we understand.'}</>}/>
    {carried.length > 0 && <p className="p27-carried"><Check size={15} aria-hidden="true"/> {welcome ? 'Already here from your preview' : 'Already here'}: {carried.join(', ')}.</p>}
    <div className="p27-fields">
      <label className="ed2-field"><span>Website</span><input value={website} inputMode="url" maxLength={300} onChange={e => { setWebsite(e.target.value); setError(''); }} onBlur={saveIdentity} placeholder="clientname.com"/></label>
      <label className="ed2-field"><span>Client name</span><input value={name} maxLength={120} onChange={e => { setName(e.target.value); setError(''); }} onBlur={saveIdentity}/></label>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
    <h2 className="p27-sub">Anything else worth knowing? <small>Optional</small></h2>
    <p className="muted p27-help">How they work today, what they’ve tried, what matters to them. The more you share, the more the suggestions sound like {client.name}. Shared with every project for {client.name}.</p>
    {gains.length > 0 && <ul className="gains">{gains.map(g => <li key={g}><Plus size={15} aria-hidden="true"/>{g}</li>)}</ul>}
    <ContextInput onBusy={setIntakeBusy} client={client} update={editClient}/>
    <Dock note={p.clientConfirmed && <span className="muted">Confirmed {fmtDate(p.clientConfirmed)}</span>}><button className="btn-primary lg" disabled={intakeBusy} onClick={confirm}>Looks right, continue <ArrowRight size={18}/></button></Dock>
  </section>;
}

/* ---------- A2 · Questions ---------- */

function Questions({ p, client, works, edit, editP, go, questions }: P & { questions: Asked[] }) {
  const answers = { ...client.answers, ...p.answers };
  const valueOf = (x: Asked) => {
    const saved = p.answers?.[x.q.id] ?? (x.integration ? undefined : client.answers?.[x.q.id]);
    if (saved !== undefined) return saved;
    const sys = x.integration && works.find(w => w.templateId === x.templateId)?.config.systems?.[x.integration];
    return sys ? (x.q.options.some(o => o.id === sys) || sys === 'none' ? sys : 'custom:' + sys) : '';
  };
  const [at, setAt] = useState(() => { const i = questions.findIndex(x => !valueOf(x) && !p.skipped?.includes(x.q.id)); return i < 0 ? 0 : i; });
  const i = Math.min(at, questions.length - 1);
  const x = questions[i];
  if (!x) return null;
  const v = valueOf(x);
  const w = works.find(y => y.templateId === x.templateId);
  const t = x.templateId ? templateById(x.templateId) : undefined;
  const integ = x.integration && t ? t.integrations.find(y => y.id === x.integration) : undefined;
  const named = w?.config.systems?.[x.integration ?? ''];
  const remaining = questions.slice(i + 1).filter(y => !valueOf(y)).length;
  const answer = (value: string) => edit(s => {
    const pr = s.projects?.find(y => y.id === p.id);
    const c = s.clients.find(y => y.id === client.id);
    if (!pr || !c) return;
    pr.answers = { ...pr.answers, [x.q.id]: value };
    pr.skipped = pr.skipped?.filter(id => id !== x.q.id);
    const wk = w && s.work.find(y => y.id === w.id);
    if (x.integration && wk) applySystemAnswer(wk, x.integration, value);
    else c.answers = { ...c.answers, [x.q.id]: value };
    pr.updatedAt = now();
  });
  const next = () => {
    if (!v) editP(y => { y.skipped = [...new Set([...(y.skipped ?? []), x.q.id])]; });
    if (i >= questions.length - 1) go('discover', 'understanding'); else setAt(i + 1);
  };
  return <section className="p27-page narrow one-question">
    <h1 className="sr-only">A few questions about {client.name}</h1>
    <p className="dq-count" aria-live="polite">{remaining ? `${remaining} more at most` : 'Last question'}{t && works.length > 1 && <> · <span className="swatch" style={{ background: t.hue }} aria-hidden="true"/>{t.name}</>}</p>
    <div className="dq-stage" key={x.q.id}>
      <QuestionCard key={x.q.id + v} q={x.q} value={v} onChange={answer}
        note={integ && named === 'none' ? <p className="hint">Without {integ.name.toLowerCase()}, what needs it can’t run. Scope shows what changes.</p>
          : integ && isCustomSystem(integ, named) ? <p className="hint warn">No documented connector for {named}. A custom connector adds about {customConnectorHours} h to the build (estimate).</p> : null}/>
      <p className="p27-why"><CircleHelp size={14} aria-hidden="true"/> {x.why}. Not sure? Leave it: it stays on the list to confirm.</p>
    </div>
    <Dock>
      {i > 0 && <button type="button" className="btn-ghost lg" onClick={() => setAt(i - 1)}><ArrowLeft size={16}/> Back</button>}
      <button className="btn-primary lg" onClick={next}>Continue <ArrowRight size={18}/></button>
    </Dock>
    <span hidden>{Object.keys(answers).length}</span>
  </section>;
}

export function QuestionCard({ q, value, onChange, note }: { q: Question; value: string; onChange: (v: string) => void; note?: ReactNode }) {
  const picks = splitAnswer(value);
  const chosen = picks.filter(v => !v.startsWith('custom:'));
  const [custom, setCustom] = useState(picks.find(v => v.startsWith('custom:'))?.slice(7) ?? '');
  const exclusive = (id: string) => id === 'none' || Boolean(q.options.find(o => o.id === id)?.unsure);
  const commit = (list: string[], c = custom) => onChange(joinAnswer([...list, ...(c.trim() && !list.some(exclusive) ? ['custom:' + c.trim()] : [])]));
  const toggle = (id: string) => {
    if (!q.multi) return commit(chosen.includes(id) ? [] : [id], '');
    commit(chosen.includes(id) ? chosen.filter(x => x !== id) : exclusive(id) ? [id] : [...chosen.filter(x => !exclusive(x)), id], exclusive(id) ? '' : custom);
  };
  return <fieldset className="dq">
    <legend>{q.lead && <small>{q.lead}</small>}<span>{q.prompt}</span></legend>
    <div className="q-options compact">
      {q.options.map(o => { const on = chosen.includes(o.id); return <button key={o.id} type="button" role={q.multi ? 'checkbox' : 'radio'} aria-checked={on} className={'q-option multi' + (o.unsure ? ' unsure' : '')} onClick={() => toggle(o.id)}>
        <span className="q-check" aria-hidden="true">{on && <Check size={13}/>}</span><span>{o.label}</span></button>; })}
      {q.custom && <div className={'q-option custom' + (custom.trim() ? ' on' : '')}>
        <span className="q-check" aria-hidden="true">{custom.trim() && <Check size={13}/>}</span>
        <input value={custom} maxLength={120} placeholder="Something else…" aria-label={'Other answer: ' + q.prompt} onChange={e => setCustom(e.target.value)} onBlur={() => commit(chosen.filter(x => !exclusive(x)))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(chosen.filter(x => !exclusive(x))); } }}/>
      </div>}
    </div>
    {note}
  </fieldset>;
}

/* ---------- A3 · Client understanding ---------- */

const findingIcon: Record<FindingIcon, typeof Store> = { business: Store, service: HeartPulse, quote: Receipt, catalogue: BookOpen, booking: PhoneCall, team: Smartphone, note: PenLine };
const strongest = (m: Match) => [...m.reasons].sort((a, b) => b.weight - a.weight)[0];

/** Reads the client's homepage on the server when there's no read yet (the read is server-owned). */
function useSiteRead(client: Client, _editClient: P['editClient']) {
  const [reading, setReading] = useState(false);
  const { accept, flush } = useWorkspace();
  useEffect(() => {
    if (!hostOf(client.website) || client.site) return;
    const controller = new AbortController();
    setReading(true);
    flush().then(() => readClientSite(client.id, controller.signal)).then(accept).catch(() => {}).finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => { controller.abort(); setReading(false); };
  }, [client.website, Boolean(client.site)]);
  return reading;
}

function Understanding({ p, client, works, editP, editClient, go, questions }: P & { questions: Asked[] }) {
  const [intakeBusy, setIntakeBusy] = useState(false);
  const reading = useSiteRead(client, editClient);
  // The problem is sent to the model for requirements, the solution order and the proposal opening when those are on.
  const readsReq = useAiFeature('requirements'), readsRank = useAiFeature('ranking');
  const readByAi = readsReq || readsRank;
  const documents = clientDocuments(client);
  const facts = baseFacts(client);
  const base = useMemo(() => client.findings ?? findingsFor(facts), [client.site, client.findings, client.name]);
  const added = client.contextFindings ?? intakeExcerpts(client);
  const all = intakeSummary(base, added);
  const shown = all.slice(0, 5);
  const { flush, accept } = useWorkspace();
  async function retry() {
    await flush();
    const result = await readClientSite(client.id, undefined, true);
    accept(result);
    return result.workspace.clients.find(c => c.id === client.id)?.site?.summary === 'ai';
  }
  const [editing, setEditing] = useState(-1);
  const [adding, setAdding] = useState(false);
  const { recommended } = rankedFor({ ...client, note: [client.note, p.problem].filter(Boolean).join('\n') });
  const lead = works[0] ? recommended.find(m => m.template.id === works[0].templateId) ?? recommended[0] : recommended[0];
  const read = client.site?.status === 'read';
  const answers = { ...client.answers, ...p.answers };
  const told = questions.filter(x => answers[x.q.id] && !splitAnswer(answers[x.q.id]).includes('unsure')).map(x => ({ q: x.q.prompt, a: answerLabel(x.q, answers[x.q.id]) }));
  const open = [
    ...questions.filter(x => !answers[x.q.id] || splitAnswer(answers[x.q.id]).includes('unsure')).map(x => x.q.prompt),
    ...(!read && hostOf(client.website) && !reading ? [`Nothing could be read from ${hostOf(client.website)}, so the findings rely on what you added.`] : []),
    ...(lead && lead.score < 5 ? [`Whether ${client.name} has the problem ${lead.template.name} solves. The evidence is limited.`] : []),
  ];
  const fix = (i: number, f: SiteFinding | undefined) => {
    const next = [...all];
    if (f) next[i] = f;
    else next.splice(i, 1);
    editClient({ findings: next.filter(item => !added.includes(item)), contextFindings: next.filter(item => added.includes(item)) });
    setEditing(-1);
  };
  const confirm = () => { editP(x => { x.problemConfirmed = now(); }); go('discover', 'solutions'); };
  const typed = useTypedFindings('project:' + p.id, reading ? [] : shown);
  const origin = commonOrigin(shown, added);
  return <section className="p27-page narrow st-know p27-know">
    <div className="st-know-id"><span className="st-fav" aria-hidden="true">{client.name.charAt(0).toUpperCase()}</span><span>{hostOf(client.website) || 'No website'}</span><SummaryStamp site={client.site} origin={origin}/></div>
    <Headline title={<>Here’s what we understand about {client.name}.</>}/>
    {reading ? <ul className="st-findings p27-skel" aria-busy="true" aria-label={'Reading ' + hostOf(client.website)}>{[0, 1, 2].map(i => <li key={i}><span className="st-f-ico"><Loader2 size={16} className="spin"/></span><div><i/><i/></div></li>)}</ul>
      : shown.length > 0 ? <ul className="st-findings typed">{shown.map((f, i) => { const Icon = findingIcon[f.icon] ?? PenLine; return <li key={f.text + i} className={typed.started(i) ? 'on' : 'wait'}>
        <span className="st-f-ico" aria-hidden="true"><Icon size={18}/></span>
        {editing === i ? <FindingFix f={f} onSave={v => fix(i, v)} onCancel={() => setEditing(-1)}/>
          : <div><strong>{typed.title(i)}</strong>{f.title && <span>{typed.text(i)}</span>}{!origin && <small className="p27-src">{originLabel(f, added.includes(f))}</small>}<FindingEvidence finding={f}/></div>}
        {editing !== i && <button type="button" className="icon-btn" aria-label={'Correct: ' + (f.title ?? f.text)} onClick={() => setEditing(i)}><PenLine size={14}/></button>}
      </li>; })}</ul>
      : <p className="st-empty">{read ? `The website didn’t say much about how ${client.name} works.` : 'Nothing was read from a website.'} Add what you know below.</p>}
    {all.length > 5 && <details><summary>More findings</summary>{all.slice(5).map((f, i) => <div key={i}>
      <strong>{f.title}</strong><p>{f.text}</p><small>{originLabel(f, added.includes(f))}</small><FindingEvidence finding={f}/>
    </div>)}</details>}
    <RetrySummary site={client.site} retry={retry} disabled={intakeBusy || editing >= 0 || adding}/>
    <div className="st-know-foot">
      <button type="button" className="st-edit" disabled={intakeBusy} onClick={() => setAdding(!adding)} aria-expanded={adding}><PenLine size={14} aria-hidden="true"/> Edit or add information</button>
    </div>
    {adding && <div className="p27-add"><ContextInput onBusy={setIntakeBusy} client={client} update={patch => editClient({ ...patch, contextFindings: undefined })} initial="note"/></div>}
    <div className="p27-groups">
      {(told.length > 0 || client.note.trim() || documents.length > 0) && <div className="p27-group"><h2><Check size={15} aria-hidden="true"/> From you</h2><ul>
        {told.map(x => <li key={x.q}><small>{x.q}</small>{x.a}</li>)}
        {documents.map((doc, i) => <li key={i}><small>{doc.text ? 'Source' : 'No text available'}</small>{doc.name}</li>)}
        {client.note.trim() && <li><small>Your notes</small>{client.note.length > 200 ? client.note.slice(0, 200) + '…' : client.note}</li>}
      </ul></div>}
      {lead && <div className="p27-group inferred"><h2><Layers size={15} aria-hidden="true"/> What it points to <small>Inferred</small></h2>
        <p><strong>{framingFor(lead.template, capabilitiesFor(lead.template, client)).name}</strong>{strongest(lead) ? <> · {strongest(lead).label}{strongest(lead).sourceName && <small> · {strongest(lead).sourceName}</small>}</> : null}</p>
        <p className="fine">An inference until {client.name} confirms it.</p></div>}
      {open.length > 0 && <div className="p27-group open"><h2><CircleAlert size={15} aria-hidden="true"/> Still to confirm</h2><ul>{open.slice(0, 4).map(o => <li key={o}>{o}</li>)}</ul>
        <p className="fine">These carry forward into the scope. They don’t block you.</p></div>}
    </div>
    <label className="p27-problem"><span>What should change for {client.name}? <small>Optional · it sharpens the recommendation{readByAi ? ' · ' + AI_READS : ''}</small></span>
      <textarea rows={2} maxLength={400} defaultValue={p.problem ?? ''} placeholder={`For example, ${client.name}’s enquiries wait until the next morning`}
        onBlur={e => { const v = e.target.value.trim(); if (v !== (p.problem ?? '')) editP((x, s) => { x.problem = v || undefined; for (const w of components(s, x)) w.problem = v || undefined; }); }}/></label>
    <Dock note={p.problemConfirmed && <span className="muted">Confirmed {fmtDate(p.problemConfirmed)}</span>}><button className="btn-primary lg" disabled={reading || intakeBusy} onClick={confirm}>Find solutions <ArrowRight size={18}/></button></Dock>
  </section>;
}

function FindingFix({ f, onSave, onCancel }: { f: SiteFinding; onSave: (f?: SiteFinding) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(f.title ?? '');
  const [text, setText] = useState(f.text);
  return <form className="p27-fix" onSubmit={e => { e.preventDefault(); if (text.trim()) onSave(editedBy(f, { title: title.trim() || undefined, text: text.trim(), source: 'Corrected by you', url: undefined })); }}>
    <input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} aria-label="Title"/>
    <textarea rows={2} value={text} maxLength={240} onChange={e => setText(e.target.value)} aria-label="What we found"/>
    <div className="actions"><button className="btn-ghost sm">Save</button><button type="button" className="btn-link sm" onClick={onCancel}>Cancel</button><button type="button" className="btn-link sm danger" onClick={() => onSave(undefined)}>Remove</button></div>
  </form>;
}

/* ---------- A4 · Solutions ---------- */

function Solutions({ state, p, client, works, edit, editP, go, link, changeScope }: P) {
  const navigate = useNavigate();
  const ranked = useMemo(() => rankedFor({ ...client, note: [client.note, p.problem].filter(Boolean).join('\n') }), [client, p.problem]);
  const strong = ranked.recommended.length > 0;
  // M42 A3 (D32): the model may reorder the evidence-backed options; it can't add one (no evidence, no recommendation).
  const aiRank = useProjectAi(p.id, 'ranking', [contextKey(client), p.problem ?? ''].join('|'), { when: ranked.recommended.length > 1 });
  const order = aiRank.answer?.order ?? [];
  const at = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const base = strong ? (order.length ? [...ranked.recommended].sort((a, b) => at(a.template.id) - at(b.template.id)) : ranked.recommended) : ranked.all.slice(0, 3);
  const aiOrdered = strong && order.length > 0;
  const inProject = works.map(w => w.templateId);
  const current = inProject[0];
  const [added, setAdded] = useState<string[]>([]);
  const ids = [...new Set([...inProject, ...base.map(m => m.template.id), ...added])];
  const [focus, setFocus] = useState(() => current ?? ids[0]);
  const [caps, setCaps] = useState<Record<string, string[]>>({});
  const [full, setFull] = useState(false);
  const [why, setWhy] = useState(false);
  const [seen, setSeen] = useState<Record<string, { ran?: boolean; why?: boolean }>>({});
  const [picking, setPicking] = useState(false);
  const win = useRef<HTMLDivElement>(null);
  const t = templateById(focus)!;
  const w = works.find(x => x.templateId === t.id);
  const capsOf = (tt: Template) => works.find(x => x.templateId === tt.id)?.config.capabilities ?? caps[tt.id] ?? capabilitiesFor(tt, client);
  const c = capsOf(t);
  const frame = framingFor(t, c);
  const nameFor = (id: string) => framingFor(templateById(id)!, capsOf(templateById(id)!)).name;
  const m = ranked.all.find(x => x.template.id === t.id);
  const isRecommended = ranked.recommended.some(x => x.template.id === t.id);
  const top = ranked.recommended[0];
  const tie = ranked.recommended.length > 1 && ranked.recommended[1].score === top.score;
  const saved = p.playground?.[t.id];
  const ran = hasRun(saved) || seen[t.id]?.ran;
  /** One solution per project. Another solution for this client starts a separate project; nothing here merges or removes solutions. */
  const isCurrent = inProject.includes(t.id);
  const separate = Boolean(current) && !isCurrent;
  const step = !ran ? 'experience' : !seen[t.id]?.why ? 'why' : 'continue';
  const busy = useRef(false);
  function confirm() {
    if (busy.current) return;
    busy.current = true;
    if (separate) {
      let target = '';
      edit(s => {
        const pr = s.projects?.find(y => y.id === p.id);
        const existed = new Set((s.projects ?? []).map(y => y.id));
        const np = createProject(s, client.id, [t.id], 'workspace', id => ({ caps: caps[id] }));
        if (!existed.has(np.id)) { np.clientConfirmed = pr?.clientConfirmed; np.problemConfirmed = pr?.problemConfirmed; np.problem = pr?.problem; np.solutionsConfirmed = now(); np.phase = 'discover'; np.step = 'scope'; if (saved) np.playground = { [t.id]: saved }; }
        target = np.id;
      });
      if (target) { navigate(link('projects/' + target + '/discover/scope')); window.scrollTo({ top: 0 }); }
      busy.current = false;
      return;
    }
    edit(s => {
      const pr = s.projects?.find(y => y.id === p.id);
      if (!pr) return;
      if (!components(s, pr).length) { const wk = addComponent(s, pr, t.id); if (wk && caps[t.id]) wk.config.capabilities = caps[t.id]; }
      pr.solutionsConfirmed = now();
      pr.updatedAt = now();
    });
    go('discover', 'scope');
  }
  const btn = (k: string) => (step === k ? 'btn-primary' : 'btn-ghost') + ' st-act';
  const weak = !isRecommended ? weakFit(t, client.name) : undefined;
  const fit = isRecommended && top?.template.id === t.id ? (tie ? 'Equally strong fit' : 'Recommended first') : isRecommended ? 'Also fits'
    : isCurrent || added.includes(t.id) ? 'Your choice' : 'Closest fit, limited evidence';
  const reason = isRecommended && m && strongest(m) ? strongest(m).label : '';
  return <section className="p27-page p27-opp sol28" style={{ ['--hue' as string]: t.hue }}>
    <Headline title={strong ? <>Here’s what you could offer {client.name}.</> : <>The closest fits for {client.name}.</>}
      lede={!strong ? <>Nothing points clearly to one solution, so each option shows what it assumes. Confirm the need with {client.name} before you price it.</> : undefined}/>
    {aiOrdered && <p><span className="st-stamp ai-ordered"><Sparkles size={13} aria-hidden="true"/> {AI_ORDERED}</span></p>}
    <div className="sol28-pick" role="group" aria-label="Solutions">
      {ids.map(id => { const tt = templateById(id)!; const mine = inProject.includes(id); return <button key={id} type="button" aria-pressed={id === t.id} className={'st-opt' + (id === t.id ? ' on' : '') + (mine ? ' sel' : '')} onClick={() => setFocus(id)}>
        {mine ? <Check size={14} aria-label="This project’s solution"/> : <span className="sol28-dot" style={{ background: tt.hue }} aria-hidden="true"/>}{nameFor(id)}</button>; })}
      <button type="button" className="st-opt more" onClick={() => setPicking(true)}><Plus size={14} aria-hidden="true"/> Another template</button>
    </div>
    <div className="sol28-show" key={t.id}>
      <div className="sol28-copy">
        <p className={'sol28-fit' + (isRecommended ? ' strong' : '')}>{fit}</p>
        <h2>{frame.name}</h2>
        <p className="st-what">For {client.name}, {frame.outcome.charAt(0).toLowerCase() + frame.outcome.slice(1)}</p>
        {reason && <p className="sol28-reason"><Check size={14} aria-hidden="true"/> {reason}</p>}
        {weak && <div className="p27-weak"><p>{weak.assumption}</p>
          <Disclosure title="What it would need"><p><strong>Needs:</strong> {weak.customization.join('; ')}.</p><p><strong>Limits:</strong> {weak.limits.join(' ')}</p></Disclosure></div>}
        <div className="st-actions">
          <button type="button" className={btn('experience')} onClick={() => setFull(true)}><Play size={15} aria-hidden="true"/> Experience the solution</button>
          <button type="button" className={btn('why')} onClick={() => { setWhy(true); setSeen(s => ({ ...s, [t.id]: { ...s[t.id], why: true } })); }}>Why this solution?</button>
        </div>
      </div>
      <div className="st-preview" key={'pv-' + t.id}>
        <AppPreview t={t} client={demoClientFor(client)} clientName={client.name} caps={c} windowRef={win}/>
        <button type="button" className="st-preview-hit" onClick={() => setFull(true)} aria-label={'Experience the ' + frame.name}><span className="st-preview-hint" aria-hidden="true"><Play size={14}/> Experience the solution</span></button>
      </div>
    </div>
    {inProject.length > 1 && <p className="p27-combo" role="note"><Layers size={16} aria-hidden="true"/> This project was set up with {inProject.length} solutions before each project held one. They stay as they are; any other solution for {client.name} starts its own project.</p>}
    <Dock note={separate ? <span className="muted">Each project holds one solution. {nameFor(current!)} stays in this project.</span> : undefined}>
      <button className="btn-primary lg" onClick={confirm}>{separate ? <>Start a separate project <ArrowUpRight size={18}/></> : !current ? <>Continue with {frame.name} <ArrowRight size={18}/></> : reviewOf(state, p)?.next === 'solutions' ? <>Confirm the revised solution <ArrowRight size={18}/></> : <>Continue <ArrowRight size={18}/></>}</button>
    </Dock>
    <Experience open={full} onClose={() => setFull(false)} t={t} client={demoClientFor(client)} clientName={client.name} caps={c} saved={saved} origin={() => win.current?.getBoundingClientRect()}
      onSave={sb => editP(x => { x.playground = { ...x.playground, [t.id]: sb }; })} onRun={() => setSeen(s => ({ ...s, [t.id]: { ...s[t.id], ran: true } }))}/>
    <Explore open={why} onClose={() => setWhy(false)} client={client} t={t} caps={c} problem={p.problem} aiCaps={w ? p.aiCaps : undefined}
      onCaps={next => { if (w) changeScope(w.id, () => 'Changed in “Why this solution?”', x => { x.config.capabilities = next; }); else setCaps(s => ({ ...s, [t.id]: next })); }}
      onAlternative={id => { setWhy(false); setAdded(a => [...new Set([...a, id])]); setFocus(id); }}/>
    <Dialog open={picking} onClose={() => setPicking(false)} title="Choose any template" closable className="tpl28">
      <p className="fine">Any catalogue template, even without evidence. It’s labelled as your choice. Each project holds one solution, so a different one starts its own project for {client.name}.</p>
      <ul className="p27-tpl">{templates.map(tt => <li key={tt.id}><button type="button" onClick={() => { setAdded(a => [...new Set([...a, tt.id])]); setFocus(tt.id); setPicking(false); }}>
        <span className="swatch" style={{ background: tt.hue }} aria-hidden="true"/><span><strong>{tt.name}</strong><small>{tt.tagline}</small></span>{ids.includes(tt.id) && <Check size={15} aria-label="Shown"/>}</button></li>)}</ul>
    </Dialog>
    <span hidden>{state.name}</span>
  </section>;
}

/* ---------- A5 · Scope of work ---------- */

function consequence(t: Template, before: Config, after: Config, e: Estimate) {
  const out: string[] = [];
  const hours = (c: Config) => buildHours(t, c.capabilities) + customConnectors(t, c).length * customConnectorHours;
  const dh = hours(after) - hours(before);
  if (dh) out.push((dh > 0 ? '+' : '−') + Math.abs(dh) + ' h build');
  const had = requiredIntegrations(t, before.capabilities).map(i => i.id);
  const added = requiredIntegrations(t, after.capabilities).filter(i => !had.includes(i.id));
  if (added.length) out.push('needs ' + added.map(i => i.name).join(', '));
  const dm = economics(t, after.capabilities, e).monthlyCost - economics(t, before.capabilities, e).monthlyCost;
  if (Math.abs(dm) >= 0.5) out.push((dm > 0 ? '+' : '−') + usdc(Math.abs(dm)) + '/mo to run');
  return out.join(' · ');
}

function Scope(x: PW) {
  const { state, p, client, works, w, t, edit, editP, changeScope, go } = x;
  const [flash, setFlash] = useFlash(8000);
  const [view, setView] = useState<View>('business');
  const c = w.config;
  const apply = (describe: (b: Config, a: Work) => string, fn: (wk: Work) => void) => {
    const text = changeScope(w.id, (b, a) => { const d = describe(b, a); const q = consequence(t, b, a.config, a.estimate); return d + (q ? ' · ' + q : ''); }, fn);
    if (text) setFlash(text);
  };
  const toggleCap = (id: string, on: boolean) => {
    const cap = t.capabilities.find(y => y.id === id);
    if (!cap || cap.core) return;
    apply(() => (on ? 'Added ' : 'Removed ') + cap.name, wk => { wk.config.capabilities = on ? [...new Set([...wk.config.capabilities, id])] : wk.config.capabilities.filter(y => y !== id); });
    if (!on && p.aiCaps?.includes(id)) editP(x => { x.aiCaps = (x.aiCaps ?? []).filter(y => y !== id); });
  };
  /** An accepted AI suggestion: switched on like any change, and remembered as the model's suggestion. */
  const acceptCap = (id: string) => { toggleCap(id, true); editP(x => { x.aiCaps = [...new Set([...(x.aiCaps ?? []), id])]; }); };
  const last = [...(p.changes ?? [])].reverse().find(y => !y.undone && y.workId === w.id);
  const undo = () => { if (!last) return; edit(s => {
    const entry = s.projects?.find(y => y.id === p.id)?.changes?.find(y => y.id === last.id);
    const wk = entry && s.work.find(y => y.id === entry.workId);
    if (!entry || !wk) return;
    wk.config = structuredClone(entry.before);
    syncEffort(wk);
    entry.undone = true;
  }); setFlash(''); };
  const rules = rulesFor(t, c.capabilities);
  const v = ruleValues(t, c.capabilities, c.rules);
  const needed = requiredIntegrations(t, c.capabilities);
  const caps = enabledCapabilities(t, c.capabilities);
  const criteria = acceptanceCriteria(t, w);
  const value = t.value.sentence({ ...defaultValue(t), ...w.estimate.value });
  const current = p.designed?.scope === scopeFingerprint(state, p);
  const unknown = works.flatMap(y => { const yt = templateById(y.templateId)!; return requiredIntegrations(yt, y.config.capabilities).filter(i => !y.config.systems?.[i.id]).map(i => i.name); });
  /** During a revision review the solution is confirmed before the scope. */
  const first = reviewBlocks(state, p, 'scope');
  const confirm = () => { if (first) { go('discover', first); return; } editP((y, s) => { y.designed = { at: now(), scope: scopeFingerprint(s, y) }; }); go('sell', 'economics'); };
  // Confirming waits until the whole scope has been shown (scrolled to its end); a changed scope must be shown again.
  const shown = useReadToEnd(scopeFingerprint(state, p));
  const gated = !first && !shown.reached;
  const [nudged, setNudged] = useState(0);
  const alternatives = rankedFor(client).recommended.filter(m => m.template.id !== t.id);
  const layers = layersFor(t, client, c.capabilities);
  return <section className="p27-page scope27">
    <Headline title={<>Agree what {framingFor(t, c.capabilities).name} will do</>} lede={<>Expected outcome for {client.name}: {value} <small className="muted nowrap">(estimate to confirm)</small></>}/>
    {flash && <div className="change-flash" role="status" aria-live="polite"><Check size={15} aria-hidden="true"/><span>{flash}</span><small>Requirements, tests and estimate updated</small>
      {last && <button type="button" className="btn-link sm" onClick={undo}><Undo2 size={13}/> Undo</button>}</div>}
    <h2 className="p27-sub">What it does</h2>
    <CapabilitySuggestions p={p} w={w} t={t} client={client} toggleCap={(id) => acceptCap(id)}/>
    {t.capabilities.filter(y => y.core).map(cap => <Toggle key={cap.id} checked label={cap.name} detail={cap.detail} onChange={() => {}} locked="Always included"/>)}
    {t.capabilities.filter(y => !y.core).map(cap => <Toggle key={cap.id} checked={c.capabilities.includes(cap.id)} label={cap.name} detail={<>{cap.detail} <span className="muted">+{cap.hours} h{cap.needs ? ' · needs ' + t.integrations.find(i => i.id === cap.needs)?.name.toLowerCase() : ''}{c.capabilities.includes(cap.id) && p.aiCaps?.includes(cap.id) ? ' · ' + AI_SUGGESTED : ''}</span></>} onChange={on => toggleCap(cap.id, on)}/>)}
    {rules.length > 0 && <><h2 className="p27-sub">Business rules</h2>
      <div className="rule-list">{rules.map(r => <RuleField key={r.id + v[r.id]} rule={r} value={v[r.id]} onCommit={n => apply(() => `${r.label} ${ruleText(r, n)} (was ${ruleText(r, v[r.id])})`, wk => { wk.config.rules = { ...wk.config.rules, [r.id]: n }; })}/>)}</div></>}
    <h2 className="p27-sub">What it needs from {client.name}</h2>
    {needed.length ? <><ConnectsHub w={w} t={t} name={framingFor(t, c.capabilities).name}/><Systems w={w} t={t} client={client} apply={apply}/></> : <p className="muted">No external systems. Nothing to connect.</p>}
    <p className="fine">No credentials or access now. You’ll request access in Implementation, once {client.name} approves.</p>
    <Disclosure title={`Done means (${criteria.length})`}>
      <ul className="p27-criteria">{criteria.map(y => <li key={y.id}><Check size={14} aria-hidden="true"/><span>{y.text}<small>{y.source}</small></span></li>)}</ul>
      <p className="fine">Each line becomes a test in Implementation. Deployment waits until every one passes.</p>
    </Disclosure>
    <Disclosure title="Responsibilities and limits">
      {caps.some(y => y.consequential) && <Toggle checked={c.approval} label="A person approves before it books, sends or changes anything" detail={c.approval ? caps.filter(y => y.consequential).map(y => y.name).join(', ') + ' wait for confirmation.' : 'Actions run unconfirmed. Tests will block deployment.'}
        onChange={on => apply(() => on ? 'A person confirms consequential actions' : 'Consequential actions run unconfirmed', wk => { wk.config.approval = on; })}/>}
      <h3>{client.name} still</h3><ul className="plain">{humanResponsibilities(t, w, client.name).map(y => <li key={y}>{y}</li>)}</ul>
      <h3>It won’t</h3><ul className="plain">{t.limitations.map(y => <li key={y} className="limit">{y}</li>)}</ul>
    </Disclosure>
    <Disclosure title={`Custom requirements (${p.requirements?.length ?? 0})`}>
      <Requirements {...x} toggleCap={toggleCap}/>
    </Disclosure>
    <Disclosure title="Ask for a change in your own words">
      <Ask client={client} t={t} caps={c.capabilities} toggleCap={toggleCap} alternatives={alternatives} value={value} onAsked={() => {}} onAlternative={() => go('discover', 'solutions')}/>
    </Disclosure>
    <Disclosure title="How it fits together">
      <SolutionDiagram t={t} caps={c.capabilities} clientName={client.name} view={view} onView={setView} onToggle={toggleCap}/>
      <ol className="xo-layers" aria-label="Three layers">
        <li><Layers size={16} aria-hidden="true"/><div><strong>Core engine · {t.name}</strong><small>{layers.core.map(y => y.name).join(' · ')}</small></div></li>
        <li><Layers size={16} aria-hidden="true"/><div><strong>Industry pack · {layers.pack.label}</strong><small>{layers.pack.extensions.length ? layers.pack.extensions.map(y => y.name).join(' · ') : 'No industry extensions; the core applies as is.'}</small></div></li>
        <li><Layers size={16} aria-hidden="true"/><div><strong>{client.name}’s configuration</strong><small>{[...layers.own.map(y => y.name), ...rules.map(r => r.label + ' ' + ruleText(r, v[r.id]))].join(' · ') || 'Defaults so far'}</small></div></li>
      </ol>
    </Disclosure>
    {p.designed && !current && <p className="notice"><CircleAlert size={15}/> Changed since you confirmed it on {fmtDate(p.designed.at)}. Confirming again updates the proposal and the tests that depend on it.</p>}
    {shown.end}
    <Dock note={gated ? <span key={nudged} id="scope-gate" className={'rte34-hint' + (nudged ? ' nudge' : '')}><ArrowDown size={14} aria-hidden="true"/> Scroll to the end of the scope to confirm it</span> : works.length > 1 ? <span className="muted">Confirms all {works.length} solutions{unknown.length ? ` · ${unknown.length} system${unknown.length === 1 ? '' : 's'} still to confirm` : ''}</span> : unknown.length ? <span className="muted">{unknown.join(', ')} still to confirm</span> : current && <span className="muted">Confirmed {fmtDate(p.designed!.at)}</span>}>
      <button className={'btn-primary lg' + (gated ? ' rte34-wait' : ' rte34-ready')} aria-disabled={gated || undefined} aria-describedby={gated ? 'scope-gate' : undefined} onClick={() => gated ? setNudged(n => n + 1) : confirm()}>{first ? 'Review the solution first' : 'Confirm scope'} <ArrowRight size={18}/></button>
    </Dock>
  </section>;
}

/** What it connects to: the assistant at the centre, each system's state as the line style. Static; the list below it is the control. */
function ConnectsHub({ w, t, name }: { w: Work; t: Template; name: string }) {
  const list = requiredIntegrations(t, w.config.capabilities);
  const gap = 64, rows = Math.ceil(list.length / 2), W = 740, H = rows * gap + 8, cx = W / 2, cy = H / 2;
  const clip = (s: string, n: number) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  const nodes = list.map((i, n) => {
    const left = n % 2 === 0, count = left ? Math.ceil(list.length / 2) : Math.floor(list.length / 2);
    const sys = w.config.systems?.[i.id];
    const state = sys === 'none' ? 'none' : sys ? 'set' : 'open';
    return { i, left, y: cy + (Math.floor(n / 2) - (count - 1) / 2) * gap, state, label: sys === 'none' ? 'They don’t have one' : sys ? clip(sys.replace(/^custom:/, ''), 24) : 'To confirm' };
  });
  const still = reduceMotion();
  const route = (n: typeof nodes[number]) => { const a = n.left ? cx - 118 : cx + 118, b = n.left ? 188 : W - 188, m = (a + b) / 2; return `M${a} ${cy} C${m} ${cy} ${m} ${n.y} ${b} ${n.y}`; };
  return <figure className="hub">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} connects to ${nodes.map(n => n.i.name + ' (' + n.label.toLowerCase() + ')').join(', ')}`}>
      <defs><linearGradient id="hub-ember" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f47a4f"/><stop offset=".6" stopColor="#cf3f14"/><stop offset="1" stopColor="#b8330c"/></linearGradient></defs>
      {nodes.map((n, k) => <path key={'l-' + n.i.id} className={'hub-line ' + n.state} d={route(n)} pathLength={n.state === 'set' ? 1 : undefined} style={{ ['--i' as string]: k }}/>)}
      {!still && nodes.map((n, k) => n.state === 'set' && <circle key={'p-' + n.i.id} className="hub-pulse" r="4" style={{ ['--i' as string]: k }}><animateMotion dur="900ms" begin={`${300 + k * 90}ms`} fill="freeze" path={route(n)}/></circle>)}
      <g className="hub-core"><rect x={cx - 118} y={cy - 28} width="236" height="56" rx="16"/><text x={cx} y={cy - 4} textAnchor="middle">The assistant</text><text className="sub" x={cx} y={cy + 14} textAnchor="middle">{clip(name, 36)}</text></g>
      {nodes.map((n, k) => { const x = n.left ? 4 : W - 188; return <g key={n.i.id} className={'hub-node ' + n.state} style={{ ['--i' as string]: k }}><rect x={x} y={n.y - 24} width="184" height="48" rx="12"/><text x={x + 14} y={n.y - 4}>{clip(n.i.name, 22)}</text><text className="sub" x={x + 14} y={n.y + 14}>{n.label}</text></g>; })}
    </svg>
    <figcaption><span className="hub-key set" aria-hidden="true"/>Confirmed<span className="hub-key open" aria-hidden="true"/>To confirm</figcaption>
  </figure>;
}

function Systems({ w, t, client, apply }: { w: Work; t: Template; client: Client; apply: (d: (b: Config, a: Work) => string, fn: (wk: Work) => void) => void }) {
  const c = w.config;
  const [other, setOther] = useState<string[]>([]);
  const caps = enabledCapabilities(t, c.capabilities);
  const setSystem = (id: string, name: string, value: string) => apply(() => `${name}: ${value === 'none' ? 'not used' : value ? value.replace(/^custom:/, '') : 'to confirm'}`, wk => applySystemAnswer(wk, id, value));
  return <ul className="sys-rows">{requiredIntegrations(t, c.capabilities).map(i => {
    const sys = c.systems?.[i.id];
    const known = knownSystems(i);
    const custom = isCustomSystem(i, sys);
    const choice = sys === 'none' ? 'none' : sys && !custom ? known.find(k => k.toLowerCase() === sys.toLowerCase()) ?? '' : custom || other.includes(i.id) ? 'other' : '';
    return <li key={i.id}>
      <div className="grow"><strong>{i.name}</strong><small>Access it will ask for: {i.scope.toLowerCase()}</small></div>
      <select aria-label={'Which ' + i.name.toLowerCase() + ' ' + client.name + ' uses'} value={choice} onChange={e => { const v = e.target.value; if (v === 'other') setOther(o => [...o, i.id]); else { setOther(o => o.filter(y => y !== i.id)); setSystem(i.id, i.name, v); } }}>
        <option value="">To confirm</option>{known.map(k => <option key={k} value={k}>{k}</option>)}<option value="other">Another system…</option><option value="none">They don’t have one</option>
      </select>
      {choice === 'other' && <input className="sys-other" aria-label={'Name of their ' + i.name.toLowerCase()} defaultValue={custom ? sys : ''} placeholder="System name" maxLength={60} onBlur={e => { const v = e.target.value.trim(); if (v && v !== sys) setSystem(i.id, i.name, 'custom:' + v); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}/>}
      {custom && <p className="hint warn">No documented connector for {sys}: custom engineering, about {customConnectorHours} h (estimate), built against their API.</p>}
      {sys === 'none' && <p className="hint">Without one, {caps.filter(y => y.needs === i.id).map(y => y.name).join(', ') || 'what needs it'} can’t run. Turn it off above, or plan for {client.name} to add one.</p>}
    </li>; })}</ul>;
}

function RuleField({ rule, value, onCommit }: { rule: Rule; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Number(text.replace(/[,$%\s]/g, ''));
    if (!Number.isFinite(n) || text.trim() === '') { setText(String(value)); return; }
    const c = Math.min(rule.max, Math.max(rule.min, Math.round(n)));
    setText(String(c));
    if (c !== value) onCommit(c);
  };
  return <label className="rule-sentence"><span>{rule.label}</span>
    <span className="num-input">{rule.unit === '$' && <span className="affix">$</span>}<input inputMode="decimal" value={text} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}/>{rule.unit !== '$' && <span className="affix">{rule.unit}</span>}</span>
    <small>{rule.detail}</small></label>;
}

function Requirements({ p, client, works, w, editP, go, toggleCap }: PW & { toggleCap: (id: string, on: boolean) => void }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Requirement['kind']>('requirement');
  const list = p.requirements ?? [];
  function add(e: FormEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    editP(x => { x.requirements = [...(x.requirements ?? []), { id: crypto.randomUUID(), text: v, kind, source: 'agency', confirmed: false }]; });
    setText('');
  }
  // M42 A4, A6 (D32): requirements suggested from the agency's own notes, and clearer wording for the ones listed.
  const notes = [client.note, p.problem, p.process, ...clientDocuments(client).map(f => f.text)];
  const notesKey = JSON.stringify([contextKey(client), p.problem, p.process]);
  const fromNotes = useProjectAi(p.id, 'requirements', notesKey, { when: notes.some(n => n?.trim()) });
  const wording = useProjectAi(p.id, 'scope-wording', list.map(r => r.id + ':' + r.text).join('|'), { when: list.length > 0 });
  const dismissed = useDismissed();
  const have = new Set(list.map(r => r.text.trim().toLowerCase()));
  const proposed = (fromNotes.answer?.requirements ?? []).filter(r => !have.has(r.text.trim().toLowerCase()) && !dismissed.has('req:' + r.text));
  const reworded = (wording.answer?.lines ?? []).filter(l => list.some(r => r.id === l.id && r.text === l.text) && !dismissed.has('word:' + l.id + l.suggested));
  return <div className="reqs">
    {fromNotes.loading && <p className="fine" role="status">Checking notes and documents for requirements…</p>}
    {(fromNotes.incomplete || fromNotes.answer?.incomplete) && <p role="status" className="fine">Some sections could not be checked. Review the original sources for missing requirements. <button type="button" className="btn-link" onClick={fromNotes.retry}>Check again</button></p>}
    {proposed.length > 0 && <AiSuggestions title="From your notes" note="Check each quote against its source before accepting.">
      {proposed.map(r => <AiItem key={r.text} label={r.text} detail={<>{r.sourceName && r.sourceName + ' · '}{r.kind === 'constraint' ? 'Constraint' : 'Requirement'} · “{r.quote}”</>}
        onAccept={() => editP(x => { x.requirements = [...(x.requirements ?? []), { id: crypto.randomUUID(), text: r.text, kind: r.kind, source: r.source ?? 'note', sourceName: r.sourceName, confirmed: false, by: 'ai' }]; })}
        onDismiss={() => dismissed.add('req:' + r.text)}>{r.text}</AiItem>)}
    </AiSuggestions>}
    {reworded.length > 0 && <AiSuggestions title="Clearer wording for the client" note="Same meaning and numbers; the proposal uses the wording you accept.">
      {reworded.map(l => <AiItem key={l.id} label={l.suggested} acceptLabel="Use this wording" detail={<>Now: {l.text}</>}
        onAccept={() => editP(x => { const y = x.requirements?.find(z => z.id === l.id); if (y) { y.text = l.suggested; y.by = 'ai'; } })}
        onDismiss={() => dismissed.add('word:' + l.id + l.suggested)}>{l.suggested}</AiItem>)}
    </AiSuggestions>}
    {list.length ? <ul className="req-list">{list.map(r => { const f = assessRequirement(r.text, works); return <li key={r.id} className={r.confirmed ? 'confirmed' : ''}>
      <button type="button" role="checkbox" aria-checked={r.confirmed} aria-label={'Confirmed by ' + client.name} className="req-check" onClick={() => editP(x => { const y = x.requirements?.find(z => z.id === r.id); if (y) y.confirmed = !y.confirmed; })}>{r.confirmed && <Check size={12}/>}</button>
      <span className="grow">{r.text}{r.sourceName && <small className="fine">{r.sourceName}</small>}<small className={'feas feas-' + f.status}>{f.label}</small>{r.by === 'ai' && <small className="ai-by">{AI_WRITTEN}</small>}
        {f.status === 'extension' && f.capability?.workId === w.id && <button type="button" className="btn-link sm" onClick={() => toggleCap(f.capability!.id, true)}><Plus size={13}/> Add {f.capability.name}</button>}
        {f.status === 'other' && <button type="button" className="btn-link sm" onClick={() => go('discover', 'solutions')}>Look at solutions</button>}
      </span>
      <button type="button" className="icon-btn" aria-label={'Remove ' + r.text} onClick={() => editP(x => { x.requirements = x.requirements?.filter(z => z.id !== r.id); })}><X size={13}/></button>
    </li>; })}</ul> : <p className="muted">None yet. Add anything {client.name} needs that isn’t above, or something it must never do.</p>}
    <form className="req-form" onSubmit={add} noValidate>
      <input value={text} maxLength={200} onChange={e => setText(e.target.value)} placeholder="Answers must cite the source document" aria-label="Requirement or constraint"/>
      <select value={kind} onChange={e => setKind(e.target.value as Requirement['kind'])} aria-label="Type"><option value="requirement">Requirement</option><option value="constraint">Constraint</option></select>
      <button className="btn-ghost sm" disabled={!text.trim()}><Plus size={14}/> Add</button>
    </form>
    <p className="fine">Feasibility is matched against the template specifications by wording, then confirmed by the tests. Custom work is quoted separately; no price is invented for it.</p>
  </div>;
}

/** M42 A5 (D32): optional capabilities the model suggests from the client evidence; each is turned on only when accepted. */
function CapabilitySuggestions({ p, w, t, client, toggleCap }: { p: PW['p']; w: PW['w']; t: PW['t']; client: PW['client']; toggleCap: (id: string, on: boolean) => void }) {
  const ai = useProjectAi(p.id, 'configuration', [w.id, contextKey(client), p.problem ?? ''].join('|'));
  const dismissed = useDismissed();
  const off = t.capabilities.filter(cap => !cap.core && !w.config.capabilities.includes(cap.id) && ai.answer?.workId === w.id && ai.answer.capabilities.includes(cap.id) && !dismissed.has(cap.id));
  if (!off.length) return null;
  return <AiSuggestions title={'Worth adding for ' + client.name} note="Suggested from what we know about the client. Turning one on updates the scope, tests and estimate like any other change.">
    {off.map(cap => <AiItem key={cap.id} label={cap.name} acceptLabel="Add" detail={<>{cap.detail} · +{cap.hours} h</>} onAccept={() => toggleCap(cap.id, true)} onDismiss={() => dismissed.add(cap.id)}>{cap.name}</AiItem>)}
  </AiSuggestions>;
}

export { compatible, Eye };
