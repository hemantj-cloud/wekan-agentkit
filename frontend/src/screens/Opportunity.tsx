import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Bot, Check, ChevronDown, Database, Eye, Pencil, Server, User } from 'lucide-react';
import { buildHours, defaultCapabilities, defaultValue, enabledCapabilities, framingFor, requiredIntegrations, templateById, templates, type Template } from '@agentkit/domain';
import { advise, type AdvisorReply } from '@agentkit/domain';
import { startersFor } from '@agentkit/domain';
import { Demo } from './Demo';
import { SolutionDiagram, type View } from './Diagram';
import { isObserved, sourceLabel, type Evidence, type Match } from '@agentkit/domain';
import { demoClientFor, optionsFor, rankedFor, type Client, type Progress, type Section } from '@agentkit/domain';
import type { Estimate } from '@agentkit/domain';
import { suggestedQuestionsFor } from '@agentkit/domain';
import { WalkthroughVideo } from './Video';
import { Dock, reduceMotion } from './ui';

/** How the solution is referred to in sentences, e.g. “Medline’s quote & proposal desk”. Extensions reframe it. */
export function surfaceNoun(t: Template, caps?: string[]) {
  return framingFor(t, caps ?? defaultCapabilities(t)).noun;
}

export function TemplatePicker({ onPick, current, label = 'Use this solution' }: { onPick: (t: Template) => void; current?: string; label?: string }) {
  const [chosen, setChosen] = useState(current ?? '');
  return <div className="picker">
    <div role="radiogroup" aria-label="Solutions">{templates.map(t => <label key={t.id} className={'option' + (chosen === t.id ? ' selected' : '')}>
      <input type="radio" name="template" checked={chosen === t.id} onChange={() => setChosen(t.id)}/>
      <span className="swatch" style={{ background: t.hue }} aria-hidden="true"/>
      <span className="option-text"><strong>{t.name}</strong><small>{t.tagline}</small></span></label>)}</div>
    <button className="btn-primary" disabled={!chosen} onClick={() => { const t = templateById(chosen); if (t) onPick(t); }}>{label} <ArrowRight size={16}/></button>
  </div>;
}

export { optionsFor, rankedFor };

export type DetailProps = {
  client: Client; t: Template; caps: string[]; onCaps: (ids: string[]) => void; estimate: Estimate;
  progress: Progress; onProgress: (p: Progress) => void; cta?: ReactNode; onAlternative?: (id: string) => void; onEconomics?: () => void;
  /** The agency's own wording of the problem, when refined. */
  problem?: string; onProblem?: (text: string) => void;
};

const sectionTitle: Record<Section, string> = {
  problem: 'What problem are we solving?', how: 'How does the solution work?', try: 'Experience the solution', understand: 'Understand the solution', ask: 'Explore further',
};

export function OpportunityDetail({ client, t, caps, onCaps, estimate, progress, onProgress, cta, onAlternative, onEconomics, problem, onProblem }: DetailProps) {
  const { all, recommended } = useMemo(() => rankedFor(client), [client]);
  const match = all.find(m => m.template.id === t.id);
  const fits = recommended.some(m => m.template.id === t.id);
  const frame = framingFor(t, caps);
  const [view, setView] = useState<View>('business');
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const inlineCta = useRef<HTMLDivElement>(null);
  const update = (fn: (p: Progress) => Progress) => { const next = fn(progressRef.current); progressRef.current = next; onProgress(next); };
  const markDone = (s: Section) => {
    if (progressRef.current.done.includes(s)) return;
    update(p => ({ ...p, done: [...p.done, s], viewed: p.viewed.includes(s) ? p.viewed : [...p.viewed, s] }));
  };
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        const s = (e.target as HTMLElement).dataset.section as Section;
        if (e.isIntersecting && s && !progressRef.current.viewed.includes(s)) update(p => ({ ...p, viewed: [...p.viewed, s] }));
      }
    }, { threshold: 0.35 });
    for (const el of Object.values(refs.current)) if (el) io.observe(el);
    return () => io.disconnect();
  }, [t.id]);
  const toggleCap = (id: string, on: boolean) => onCaps(on ? [...new Set([...caps, id])] : caps.filter(x => x !== id));
  const interact = () => {
    const n = (progressRef.current.interactions ?? 0) + 1;
    update(p => ({ ...p, interactions: n }));
    if (n >= 2) markDone('try');
  };
  const values = { ...defaultValue(t), ...estimate.value };
  const register = (s: Section | 'video') => (el: HTMLElement | null) => { refs.current[s] = el; };
  const Head = ({ s, lede }: { s: Section; lede?: ReactNode }) => <header className="sec-head"><h2>{sectionTitle[s]}</h2>{lede && <p>{lede}</p>}</header>;

  return <div className="opp-detail" style={{ ['--hue' as string]: t.hue }}>
    <section className="sec sec-video" ref={register('video')}>
      <header className="sec-head with-cta"><div><h2>{client.name}’s {frame.noun}</h2><p>{frame.tagline}.</p></div>{cta && <div className="inline-cta" ref={inlineCta}>{cta}</div>}</header>
      <div data-avoid-dock><WalkthroughVideo t={t} caps={caps} label={frame.name}/></div>
    </section>

    <section className="sec sec-try" id="sec-try" data-section="try" ref={register('try')}>
      <Head s="try" lede={<>Ask it anything, or pick a prompt. Simulated with sample data.</>}/>
      <div data-avoid-dock><Demo key={t.id} variant="immersive" t={t} client={demoClientFor(client)} caps={caps} assistantName={client.name + ' assistant'} approval
        view={view} onView={setView} memoryKey={(client.id || client.website) + ':' + t.id} onInteract={interact} onTourDone={() => markDone('try')}/></div>
    </section>

    <section className="sec sec-problem" id="sec-problem" data-section="problem" ref={register('problem')}>
      <Head s="problem"/>
      <ProblemSection client={client} t={t} caps={caps} match={match} fits={fits} problem={problem} onProblem={text => { onProblem?.(text); markDone('problem'); }}/>
    </section>

    <section className="sec sec-how" id="sec-how" data-section="how" ref={register('how')}>
      <Head s="how" lede="Switch between the business view and the technical view. Toggle a capability to see what changes."/>
      <div data-avoid-dock><SolutionDiagram t={t} caps={caps} clientName={client.name} view={view} onView={setView} onToggle={toggleCap} onInteract={() => markDone('how')}/></div>
    </section>

    <section className="sec sec-understand" id="sec-understand" data-section="understand" ref={register('understand')}>
      <Head s="understand"/>
      <Understand client={client} t={t} caps={caps} toggleCap={toggleCap} opened={progress.opened ?? []}
        onOpen={id => { const opened = [...new Set([...(progressRef.current.opened ?? []), id])]; update(p => ({ ...p, opened })); if (opened.length >= 2) markDone('understand'); }}/>
    </section>

    <section className="sec sec-ask" id="sec-ask" data-section="ask" ref={register('ask')}>
      <Head s="ask" lede="Ask a question, challenge an assumption or change the solution. Changes carry through to the demo, diagram and economics."/>
      <Ask client={client} t={t} caps={caps} toggleCap={toggleCap} alternatives={recommended.filter(m => m.template.id !== t.id)} value={t.value.sentence(values)} onAsked={() => markDone('ask')} onAlternative={onAlternative} onEconomics={onEconomics}/>
    </section>

    {cta && <Dock inline={inlineCta}>{cta}</Dock>}
  </div>;
}

function ProblemSection({ client, t, caps, match, fits, problem, onProblem }: { client: Client; t: Template; caps: string[]; match?: Match; fits: boolean; problem?: string; onProblem?: (text: string) => void }) {
  const frame = framingFor(t, caps);
  const reasons = match?.reasons ?? [];
  const unique = reasons.filter((e, i) => reasons.findIndex(x => x.label === e.label) === i);
  const observed = unique.filter(isObserved);
  const told = unique.filter(e => !isObserved(e));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(problem ?? frame.problem);
  const site = client.site;
  function save(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    onProblem?.(text === frame.problem ? '' : text);
    setEditing(false);
  }
  return <div className="problem-grid">
    <div className="problem-card">
      {editing ? <form className="refine" onSubmit={save}>
        <label className="mini-field"><span>The problem, in your words</span><textarea autoFocus rows={4} maxLength={600} value={draft} onChange={e => setDraft(e.target.value)}/></label>
        <div className="actions"><button className="btn-primary" disabled={!draft.trim()}>Save</button><button type="button" className="btn-ghost" onClick={() => { setDraft(problem ?? frame.problem); setEditing(false); }}>Cancel</button>
          {problem && <button type="button" className="btn-link sm" onClick={() => { onProblem?.(''); setDraft(frame.problem); setEditing(false); }}>Use the original</button>}</div>
      </form> : <>
        <p className="problem-line">{problem || frame.problem}</p>
        <button type="button" className="btn-link sm refine-btn" onClick={() => { setDraft(problem || frame.problem); setEditing(true); }}><Pencil size={13}/> {problem ? 'Edit your version' : 'Refine the problem'}</button>
      </>}
      <div className="change"><ArrowRight size={16} aria-hidden="true"/><p>{frame.outcome}</p></div>
    </div>
    <div className="facts">
      <h3><Eye size={15}/> Why we think so</h3>
      {observed.length ? <EvidenceList client={client} items={observed}/> : <p className="muted">{site?.status === 'read' ? 'Nothing on the homepage points to this directly.' : 'We couldn’t read the website, so nothing here is observed.'}</p>}
      {told.length > 0 && <><h3><User size={15}/> What you told us</h3><EvidenceList client={client} items={told} source={false}/></>}
      {!fits && <p className="caution">We haven’t found strong evidence that {client.name} needs this. Confirm the need with them first.</p>}
    </div>
  </div>;
}

function EvidenceList({ client, items, source = true }: { client: Client; items: Evidence[]; source?: boolean }) {
  return <ul className="evidence">{items.slice(0, 4).map((e, i) => <li key={i}><Check size={14} aria-hidden="true"/><span><strong>{e.label}</strong>{(e.source === 'site' || e.source === 'note' || e.source === 'file') && e.quote && <q>{e.quote.replace(/^“|”$/g, '')}</q>}{source && <small>{sourceLabel(e, client.site)}</small>}</span></li>)}</ul>;
}

type QA = { id: string; q: string; a: ReactNode };

function Understand({ client, t, caps, toggleCap, opened, onOpen }: { client: Client; t: Template; caps: string[]; toggleCap: (id: string, on: boolean) => void; opened: string[]; onOpen: (id: string) => void }) {
  const enabled = enabledCapabilities(t, caps);
  const frame = framingFor(t, caps);
  const needed = requiredIntegrations(t, caps);
  const hours = buildHours(t, caps);
  const level = hours <= 26 ? 1 : hours <= 40 ? 2 : 3;
  const starter = startersFor({ t, client: demoClientFor(client), caps, assistantName: client.name + ' assistant', approval: true })[0]?.label;
  const items: QA[] = [
    { id: 'does', q: 'What does it do?', a: <><p>{frame.outcome}</p><div className="use-flow"><span className="uf"><User size={15}/>{t.users}</span><ArrowRight size={14}/><span className="uf"><Bot size={15}/>{t.surfaceLabel.split(' · ')[0]}</span>{starter && <><ArrowRight size={14}/><span className="uf quote">“{starter}”</span></>}</div><ul className="pill-list">{enabled.map(c => <li key={c.id}>{c.name}</li>)}</ul></> },
    { id: 'systems', q: `What does ${client.name} need to provide?`, a: <><ul className="sys-grid">{needed.map(i => <li key={i.id} className="on"><Database size={15}/><div><strong>{i.name}</strong><small>{i.examples}</small><small className="scope">Access: {i.scope}</small></div></li>)}</ul><ul className="plain">{t.prerequisites.map(x => <li key={x}>{x}</li>)}</ul></> },
    { id: 'mcp', q: 'What does it depend on?', a: <><div className="mcp-mini"><span><Bot size={15}/>AI assistant</span><i/><span className="mid"><Server size={15}/>MCP server<small>lists the allowed tools</small></span><i/><span><Database size={15}/>{client.name}’s systems</span></div><p>The assistant reaches {client.name}’s systems only through the tools listed on an MCP server hosted on NitroStack, with the inputs and permissions defined there. It also depends on a model provider and on each connected system being available.</p></> },
    { id: 'custom', q: 'What can be customised?', a: <><ul className="cap-toggles">{t.capabilities.filter(c => !c.core).map(c => { const on = enabled.some(e => e.id === c.id); return <li key={c.id}><button type="button" role="switch" aria-checked={on} className={'cap-switch' + (on ? ' on' : '')} onClick={() => toggleCap(c.id, !on)}><span className="knob" aria-hidden="true"/>{c.name}</button><small>{c.detail}</small></li>; })}</ul><p className="muted">Name, tone and approved answers are set during the build. Changes here update the demo, diagram and economics.</p></> },
    { id: 'limits', q: 'What are the limitations?', a: <ul className="plain">{t.limitations.map(x => <li key={x}>{x}</li>)}</ul> },
    { id: 'effort', q: 'How much work is it to build?', a: <><div className="difficulty" aria-label={['', 'Light', 'Moderate', 'Substantial'][level] + ' effort'}>{[1, 2, 3].map(n => <i key={n} className={n <= level ? 'on' : ''}/>)}<strong>{['', 'Light', 'Moderate', 'Substantial'][level]}</strong><span>about {hours} hours · {needed.length} connection{needed.length === 1 ? '' : 's'}</span></div><ol className="steps-list">{t.build.map(x => <li key={x}>{x}</li>)}</ol></> },
  ];
  return <div className="qa">{items.map(item => <details key={item.id} className="qa-item" onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) onOpen(item.id); }}>
    <summary><span>{item.q}</span>{opened.includes(item.id) && <Check size={14} className="seen-tick" aria-label="Opened"/>}<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className="qa-body">{item.a}</div>
  </details>)}</div>;
}

function Ask({ client, t, caps, toggleCap, alternatives, value, onAsked, onAlternative, onEconomics }: { client: Client; t: Template; caps: string[]; toggleCap: (id: string, on: boolean) => void; alternatives: Match[]; value: string; onAsked: () => void; onAlternative?: (id: string) => void; onEconomics?: () => void }) {
  const [log, setLog] = useState<{ q: string; r: AdvisorReply }[]>([]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const questions = suggestedQuestionsFor(enabledCapabilities(t, caps).map(c => c.id));
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }, [log.length]);
  function ask(q: string) {
    const question = q.trim();
    if (!question) return;
    setLog(l => [...l, { q: question, r: advise({ t, caps, clientName: client.name, alternatives, value }, question) }]);
    setText('');
    onAsked();
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text); };
  return <div className="ask">
    {log.length > 0 && <div className="ask-log" aria-live="polite">
      {log.map((x, i) => <div key={i} className="ask-turn">
        <p className="ask-q">{x.q}</p>
        <div className="ask-a"><p>{x.r.text}</p>
          {x.r.points && <ul className="plain">{x.r.points.map(p => <li key={p}>{p}</li>)}</ul>}
          {x.r.actions && x.r.actions.length > 0 && <div className="chip-row">{x.r.actions.map(a => { const on = enabledCapabilities(t, caps).some(c => c.id === a.capability); const applied = a.on === on; return <button key={a.capability} type="button" className="chip" disabled={applied} onClick={() => toggleCap(a.capability, a.on)}>{applied ? <><Check size={13}/> Applied</> : a.label}</button>; })}</div>}
          {x.r.link === 'alternative' && x.r.alternative && onAlternative && <button type="button" className="btn-link" onClick={() => onAlternative(x.r.alternative!)}>Look at {templateById(x.r.alternative)?.name} <ArrowRight size={14}/></button>}
          {x.r.link === 'economics' && onEconomics && <button type="button" className="btn-link" onClick={onEconomics}>Open the economics <ArrowRight size={14}/></button>}
        </div>
      </div>)}
      <div ref={end}/>
    </div>}
    <div className="chip-row suggestions">{questions.map(q => <button key={q} type="button" className="chip" onClick={() => ask(q)}>{q}</button>)}</div>
    <form className="ask-box" onSubmit={submit}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Ask a question or suggest a change" aria-label="Ask about this solution" maxLength={300}/>
      <button className="send" aria-label="Ask" disabled={!text.trim()}><ArrowUp size={16}/></button>
    </form>
    <p className="fine">Scripted helper: it answers from this template’s specification and what we found. It isn’t a live AI model.</p>
  </div>;
}

/** A short, one-time transition while the matched opportunities are put together. */
function Assembling({ client, names, onDone }: { client: Client; names: string[]; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduceMotion()) { onDone(); return; }
    const ids = names.map((_, i) => window.setTimeout(() => setShown(i + 1), 420 + i * 380));
    const done = window.setTimeout(onDone, 520 + names.length * 380 + 650);
    return () => { ids.forEach(clearTimeout); clearTimeout(done); };
  }, []);
  return <div className="assembling" role="status" aria-live="polite">
    <p>Matching what we learned about {client.name} to {templates.length} solution templates</p>
    <div className="asm-cards">{names.map((n, i) => <span key={n} className={i < shown ? 'in' : ''}><i aria-hidden="true"/>{n}</span>)}</div>
  </div>;
}

/** The opportunity options and the selected one's story, used in onboarding and the workspace. */
export function Opportunities({ client, templateId, onTemplate, capsFor, onCaps, estimateFor, progressFor, onProgress, problemFor, onProblem, cta, onEconomics, heading, assembled = true, onAssembled }: {
  client: Client; templateId: string; onTemplate: (id: string) => void; capsFor: (t: Template) => string[]; onCaps: (t: Template, ids: string[]) => void;
  estimateFor: (t: Template) => Estimate; progressFor: (t: Template) => Progress; onProgress: (t: Template, p: Progress) => void;
  problemFor?: (t: Template) => string | undefined; onProblem?: (t: Template, text: string) => void;
  cta?: (t: Template) => ReactNode; onEconomics?: () => void; heading?: ReactNode; assembled?: boolean; onAssembled?: () => void;
}) {
  const { options, strong } = useMemo(() => optionsFor(client), [client]);
  const t = templateById(templateId);
  const top = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(assembled);
  const shown = t && !options.some(m => m.template.id === t.id) ? [...options, { template: t, score: 0, reasons: [], confidence: 'possible' } as Match] : options;
  const select = (id: string) => { if (id === templateId) return; onTemplate(id); requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' })); };
  if (!ready) return <Assembling client={client} names={options.map(m => framingFor(m.template, capsFor(m.template)).name)} onDone={() => { setReady(true); onAssembled?.(); }}/>;
  return <div className="opportunities">
    <div className="opp-top" ref={top}>
      {heading ?? <h1 className="opp-title">{strong ? <>We found {options.length === 1 ? 'one opportunity' : <em>{options.length} opportunities</em>} for {client.name}</> : <>The closest fits for {client.name}</>}</h1>}
      {!strong && <p className="lede">Nothing points clearly to one solution yet, so treat these as starting points and confirm the need with {client.name}.</p>}
      <div className="opp-options" role="radiogroup" aria-label="Opportunities">{shown.map((m, i) => { const f = framingFor(m.template, capsFor(m.template)); const on = m.template.id === templateId; return <button key={m.template.id} type="button" role="radio" aria-checked={on}
        className={'opp-option' + (on ? ' on' : '')} style={{ ['--hue' as string]: m.template.hue, ['--i' as string]: i }} onClick={() => select(m.template.id)}>
        <span className="oo-mark" aria-hidden="true">{on && <Check size={12}/>}</span>
        <span className="oo-text"><strong>{f.name}</strong><small>{f.tagline}</small></span>
      </button>; })}</div>
    </div>
    {t && <OpportunityDetail key={t.id} client={client} t={t} caps={capsFor(t)} onCaps={ids => onCaps(t, ids)} estimate={estimateFor(t)} progress={progressFor(t)} onProgress={p => onProgress(t, p)}
      problem={problemFor?.(t)} onProblem={text => onProblem?.(t, text)} cta={cta?.(t)} onEconomics={onEconomics} onAlternative={id => select(id)}/>}
  </div>;
}

export const emptyProgress = (): Progress => ({ viewed: [], done: [] });
