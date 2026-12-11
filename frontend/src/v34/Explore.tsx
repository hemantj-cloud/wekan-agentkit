import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Cog, Database, Eye, FileCheck2, Hourglass, Info, Lightbulb, Lock, MessageCircleQuestion, RotateCcw, Sparkles, TrendingUp, X, Zap } from 'lucide-react';
import { enabledCapabilities, framingFor, requiredIntegrations, type Template } from '@agentkit/domain';
import { SolutionDiagram, type View } from './Diagram';
import { findingsFor, sourceLabel } from '@agentkit/domain';
import { Comparison } from './Experience';
import { Glyph } from './Craft';
import { baseFacts, rankedFor, type Client } from '@agentkit/domain';
import { Ask, Understand } from './Opportunity';
import { signalFor, storyFor, valueFor } from '@agentkit/domain';
import { Disclosure, reduceMotion } from './ui';
import { AI_LABEL, byAI } from './aiLabel';
import { AI_SUGGESTED } from '@agentkit/domain';

type Props = {
  /** Capabilities on because the agency accepted an AI suggestion. */
  aiCaps?: string[];
  open: boolean; onClose: () => void; onExplored?: () => void; client: Client; t: Template; caps: string[]; onCaps: (ids: string[]) => void;
  problem?: string; rules?: Record<string, number>; onAlternative?: (id: string) => void;
};

/** Sections play their explanation when they first come into view; before that they wait in their opening pose. */
function useReveal(root: React.RefObject<HTMLElement>, open: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!open || !el) return;
    const parts = [...el.querySelectorAll<HTMLElement>('.why-reveal')];
    if (reduceMotion() || typeof IntersectionObserver !== 'function') { parts.forEach(p => p.classList.add('seen')); return; }
    el.classList.add('armed');
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { root: el, threshold: .22 });
    parts.forEach(p => io.observe(p));
    return () => io.disconnect();
  }, [open]);
}

/**
 * “Why this solution?”: an explanation you watch and touch rather than read. The opportunity as cause and effect, the
 * evidence it rests on, the difference it makes (played), how it works, then requirements and questions. The assistant
 * answers only from this solution’s configuration, and any change it suggests is a button the agency presses.
 */
export function Explore({ open, onClose, onExplored, client, t, caps, onCaps, problem, onAlternative, aiCaps = [] }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const article = useRef<HTMLElement>(null);
  const [assistant, setAssistant] = useState(false);
  const [replay, setReplay] = useState(0);
  const read = useRef(false);
  const markRead = () => { if (!read.current) { read.current = true; onExplored?.(); } };
  const [view, setView] = useState<View>('business');
  const [opened, setOpened] = useState<string[]>([]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setAssistant(false); read.current = false; d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  useReveal(article, open);
  const { all, recommended } = useMemo(() => rankedFor(client), [client]);
  const match = all.find(m => m.template.id === t.id);
  const frame = framingFor(t, caps);
  const story = storyFor(t, caps);
  const value = valueFor(t, caps);
  const needed = requiredIntegrations(t, caps);
  const enabled = enabledCapabilities(t, caps);
  const toggleCap = (id: string, on: boolean) => onCaps(on ? [...new Set([...caps, id])] : caps.filter(x => x !== id));
  const observed = (client.findings ?? findingsFor(baseFacts(client))).slice(0, 2);
  const reasons = (match?.reasons ?? []).filter((e, i, a) => a.findIndex(x => x.label === e.label) === i).slice(0, 3);
  const oneSource = observed.length > 0 && observed.every(f => f.source === observed[0].source && f.url === observed[0].url && byAI(f) === byAI(observed[0]));
  const oneReason = reasons.length > 0 && reasons.every(e => sourceLabel(e, client.site) === sourceLabel(reasons[0], client.site));

  return <dialog ref={ref} className="xo why" aria-labelledby="xo-title" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current) onClose(); }}>
    {open && <div className={'xo-inner' + (assistant ? ' with-assistant' : '')} style={{ ['--hue' as string]: t.hue }}>
      <header className="xo-head">
        <div><small>Why this solution?</small><h2 id="xo-title">{frame.name} for {client.name}</h2></div>
        <button type="button" className={'btn-ghost sm' + (assistant ? ' on' : '')} aria-expanded={assistant} aria-controls="why-assistant" onClick={() => { setAssistant(!assistant); markRead(); }}><MessageCircleQuestion size={15} aria-hidden="true"/> Ask about this solution</button>
        <button type="button" className="icon-btn" aria-label="Close" title="Close" onClick={onClose}><X size={18}/></button>
      </header>
      <div className="xo-body">
        <article className="xo-article" ref={article} onScroll={e => { if (e.currentTarget.scrollTop > 120) markRead(); }}>
          <section className="why-hero why-reveal" id="why-opp" aria-labelledby="why-opp-h">
            <h3 id="why-opp-h">{signalFor(t, caps, client.name)}</h3>
            <ol className="cause" aria-label="From today’s problem to what changes">
              <li className="cause-node problem s34"><span className="cause-ico g34" aria-hidden="true"><Glyph kind="waiting"/></span><b>Today</b><p>{problem || frame.problem}</p></li>
              <li className="cause-link" aria-hidden="true"><i/></li>
              <li className="cause-node solution s34 accent"><span className="cause-ico g34" aria-hidden="true"><Glyph kind="assistant"/></span><b>{frame.name}</b>
                <ul>{value.handles.map((h, i) => <li key={h} style={{ ['--i' as string]: i }}><Check size={14} aria-hidden="true"/>{h}</li>)}</ul></li>
              <li className="cause-link" aria-hidden="true"><i/></li>
              <li className="cause-node value s34 good"><span className="cause-ico g34" aria-hidden="true"><Glyph kind="growth"/></span><b>What changes</b><p>{value.value}</p></li>
            </ol>
            <p className="why-stamp"><Info size={14} aria-hidden="true"/> A possibility to discuss, not something {client.name} has said or asked for.</p>
          </section>

          <section className="xo-sec why-reveal" id="why-fit" aria-labelledby="why-fit-h">
            <h3 id="why-fit-h">Why it may fit {client.name}</h3>
            <div className="fit">
              <div className="fit-col">
                <h4><Glyph kind="site" size={26}/> What the website shows</h4>
                {observed.length ? <><ul className="why-obs">{observed.map((f, i) => <li key={f.text} className="s34" style={{ ['--i' as string]: i }}><strong>{f.title ?? f.text}</strong>{f.title && <span>{f.text}</span>}{!oneSource && <small>{f.url ? <a href={f.url} target="_blank" rel="noreferrer noopener">{f.source}</a> : f.source}{byAI(f) ? ' · ' + AI_LABEL : ''}</small>}</li>)}</ul>
                  {oneSource && <p className="why-src">{observed[0].url ? <a href={observed[0].url} target="_blank" rel="noreferrer noopener">{observed[0].source}</a> : observed[0].source}{byAI(observed[0]) ? ' · ' + AI_LABEL : ''}</p>}</>
                  : <p className="xo-fine">Nothing was read from the website. The opportunity rests on what you added.</p>}
              </div>
              <div className="fit-arrow" aria-hidden="true"><svg viewBox="0 0 72 24"><path className="fa-line" d="M4 12h58" pathLength={1}/><path className="fa-head" d="m54 5 8 7-8 7"/></svg></div>
              <div className="fit-col infer">
                <h4><Glyph kind="infer" size={26}/> What we infer</h4>
                {reasons.length ? <><ul className="why-reasons">{reasons.map((e, i) => <li key={i} className="s34" style={{ ['--i' as string]: i }}><span className="fit-n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><strong>{e.label}</strong>{!oneReason && <small>{sourceLabel(e, client.site)}</small>}</li>)}</ul>
                  {oneReason && <p className="why-src">{sourceLabel(reasons[0], client.site)}</p>}</>
                  : <p className="muted">No strong signal on the website. Confirm the need with {client.name} first.</p>}
              </div>
            </div>
            <p className="fit-note"><Info size={14} aria-hidden="true"/> Inferences, not confirmed requirements. They become requirements only once {client.name} confirms them.</p>
          </section>

          <section className="xo-sec why-reveal" id="why-change" aria-labelledby="why-change-h">
            <div className="why-sec-head">
              <h3 id="why-change-h">What changes for the business</h3>
              <button type="button" className="btn-ghost sm why-replay" onClick={() => { setReplay(n => n + 1); markRead(); }}><RotateCcw size={14} aria-hidden="true"/> Play it again</button>
            </div>
            <Comparison key={replay} story={story} value={value} clientName={client.name} closing={false} run/>
            <ol className="why-run" aria-label="What starts it, what runs and what it produces">
              <li className="s34" style={{ ['--i' as string]: 0 }}><span className="wr-ico g34" aria-hidden="true"><Glyph kind="trigger" size={36}/></span><small>What starts it</small><p>{story.trigger}</p></li>
              <li style={{ ['--i' as string]: 1 }} className="runs s34 accent"><span className="wr-ico g34" aria-hidden="true"><Glyph kind="runs" size={36}/></span><small>What runs</small><p>{story.logic}</p></li>
              <li style={{ ['--i' as string]: 2 }} className="makes s34 good"><span className="wr-ico g34" aria-hidden="true"><Glyph kind="produces" size={36}/></span><small>What it produces</small><p>{story.artifact}</p></li>
            </ol>
          </section>

          <section className="xo-sec why-wide why-reveal" id="why-how" aria-labelledby="why-how-h">
            <h3 id="why-how-h">How the solution works</h3>
            <p className="xo-lede">{view === 'business' ? frame.outcome : 'An AI assistant calls tools on an MCP server hosted by WeKan AI Studios; each tool reaches one connected system with only the access it needs.'}</p>
            <SolutionDiagram t={t} caps={caps} clientName={client.name} view={view} onView={setView} onToggle={toggleCap} artifact={story.artifact}/>
          </section>

          <section className="xo-sec why-more why-reveal" id="why-req" aria-labelledby="why-req-h">
            <h3 id="why-req-h">Requirements, integrations and limitations</h3>
            <Disclosure title="Systems it connects to" open>
              <ul className="sys-grid why-plugs">{needed.map((i, n) => <li key={i.id} className="on" style={{ ['--i' as string]: n }}><span className="plug-ico g34" aria-hidden="true"><Glyph kind="system" size={32}/></span><div><strong>{i.name}</strong><small>{i.examples}</small><small className="scope"><Lock size={12} aria-hidden="true"/> {i.scope}</small></div></li>)}</ul>
              <ul className="plain why-checks">{t.prerequisites.map(x => <li key={x}><Check size={14} aria-hidden="true"/>{x}</li>)}</ul>
            </Disclosure>
            <Disclosure title="Customization">
              <ul className="cap-toggles">{t.capabilities.filter(c => !c.core).map(c => { const on = enabled.some(e => e.id === c.id); return <li key={c.id}><button type="button" role="switch" aria-checked={on} className={'cap-switch' + (on ? ' on' : '')} onClick={() => toggleCap(c.id, !on)}><span className="knob" aria-hidden="true"/>{c.name}</button><small>{c.detail}{on && aiCaps.includes(c.id) ? ' · ' + AI_SUGGESTED : ''}</small></li>; })}</ul>
            </Disclosure>
            <Disclosure title="Limitations"><ul className="plain">{t.limitations.map(x => <li key={x}>{x}</li>)}</ul><p className="muted">{story.human}</p></Disclosure>
          </section>

          <section className="xo-sec why-more" id="why-faq" aria-labelledby="why-faq-h">
            <h3 id="why-faq-h">Frequently asked questions</h3>
            <Understand aiCaps={aiCaps} client={client} t={t} caps={caps} toggleCap={toggleCap} opened={opened} onOpen={id => setOpened(o => [...new Set([...o, id])])} only={['does', 'mcp', 'effort']}/>
          </section>
          <footer className="why-foot"><button type="button" className="btn-ghost" onClick={() => { markRead(); onClose(); }}><ArrowLeft size={16} aria-hidden="true"/> Back to opportunities</button></footer>
        </article>
        {assistant && <aside className="xo-assistant" id="why-assistant" aria-label="Ask about this solution">
          <header><strong>Ask about this solution</strong><button type="button" className="icon-btn" aria-label="Close assistant" title="Close assistant" onClick={() => setAssistant(false)}><X size={15}/></button></header>
          <p className="xo-fine">Answers come from this solution’s configuration. Suggested changes apply only when you press them.</p>
          <Ask client={client} t={t} caps={caps} toggleCap={toggleCap} alternatives={recommended.filter(m => m.template.id !== t.id)} value="" onAsked={() => undefined} onAlternative={onAlternative && (id => { onClose(); onAlternative(id); })}/>
        </aside>}
      </div>
    </div>}
  </dialog>;
}
