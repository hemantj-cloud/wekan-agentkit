import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, CirclePause, CirclePlay, Box, RotateCcw, UserCheck } from 'lucide-react';
import { deskCopy, framingFor, guideFor, type Template } from '@agentkit/domain';
import { act, resume, type DemoClient, type DemoContext, type Trace } from '@agentkit/domain';
import { configKey, fresh, heroOf, isPlayground, tracesOf, type PlaygroundData, type Sandbox, type SandboxContext } from '@agentkit/domain';
import { Chat, labelFor } from './Demo';
import { Inspector } from './Inspector';
import { reduceMotion } from './ui';
import { track } from '@agentkit/domain';
import { storyFor } from '@agentkit/domain';

/* Every template's sandbox is a staff desk: one conversation with approval cards (Phase 2b, M45). */
export { configKey, fresh, heroOf, tracesOf, savedTraces, hasRun, type PlaygroundData } from '@agentkit/domain';

export type PlaygroundProps = {
  t: Template; client: DemoClient; caps: string[]; assistantName: string; approval: boolean; rules?: Record<string, number>;
  /** Saved work; reused only while the configuration it was made with is unchanged. */
  saved?: Sandbox; onSave?: (s: Sandbox) => void;
  /** Called after every successful run. */
  onRun?: () => void;
  onExplore?: () => void;
  /** The technical view, controlled so the page can keep it and the explore overlay apart. */
  tech?: boolean; onTech?: (open: boolean) => void; defaultTech?: boolean;
  /** Incrementing this number starts the guided walkthrough. */
  play?: number; autoplay?: boolean; onTourDone?: () => void;
  extra?: ReactNode; label?: string;
  /** Full-screen mode: one compact toolbar with the title, and the before-and-after band beneath the work. */
  cinematic?: boolean; title?: string;
};

export function Playground({ t, client, caps, assistantName, approval, rules, saved, onSave, onRun, onExplore, tech: techProp, onTech, defaultTech, play: playSignal, autoplay, onTourDone, extra, label, cinematic, title }: PlaygroundProps) {
  const x: SandboxContext = useMemo(() => ({ t, client, caps, approval, rules }), [t, client.name, client.kind, client.host, caps.join(','), approval, JSON.stringify(rules ?? {})]);
  const ctx: DemoContext = useMemo(() => ({ t, client, caps, assistantName: assistantName.trim() || 'Assistant', approval, rules }), [x, assistantName]);
  const key = configKey(t, client, caps, approval, assistantName, rules);
  const [data, setDataRaw] = useState<PlaygroundData>(() => initialData(x, assistantName, saved, key));
  const dataRef = useRef(data);
  const setData = (raw: PlaygroundData) => { const next = track(dataRef.current, raw); dataRef.current = next; setDataRaw(next); onSave?.({ key, data: next }); };
  const [ownTech, setOwnTech] = useState(Boolean(defaultTech));
  const tech = techProp ?? ownTech;
  const setTech = (v: boolean) => { setOwnTech(v); onTech?.(v); };
  const [failNext, setFailNext] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [tour, setTour] = useState<{ playing: boolean; step: number } | null>(null);
  const lastKey = useRef(key);

  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setTour(null);
    setData(fresh(x, assistantName));
    setUpdated(true);
    const off = window.setTimeout(() => setUpdated(false), 2200);
    return () => clearTimeout(off);
  }, [key]);

  /** Applies a sandbox action, consuming the simulated failure if one was armed. */
  function apply(fn: (d: PlaygroundData, fail: boolean) => PlaygroundData, fromTour = false) {
    if (!fromTour) setTour(null);
    const before = tracesOf(dataRef.current).length;
    const next = fn(dataRef.current, failNext && !fromTour);
    const added = tracesOf(next).slice(before);
    if (failNext && !fromTour && added.some(tr => tr.failed)) setFailNext(false);
    setData(next);
    if (added.some(tr => !tr.failed)) onRun?.();
  }

  const steps = useMemo(() => guideFor(ctx), [ctx]);
  useEffect(() => {
    if (!tour?.playing) return;
    if (tour.step >= steps.length) { setTour({ playing: false, step: tour.step }); onTourDone?.(); return; }
    const id = window.setTimeout(() => {
      const s = steps[tour.step];
      // A self-approved confirmation drops out of the guide when nothing is waiting for it.
      if (!s.action.startsWith('confirm:') || dataRef.current.chat.memory['pending:' + s.action.slice(8)])
        apply(cur => ({ ...cur, chat: act(ctx, cur.chat, { action: s.action, label: labelFor(cur.chat.messages, s.action) ?? s.label }) }), true);
      setTour({ playing: true, step: tour.step + 1 });
    }, tour.step === 0 ? 500 : reduceMotion() ? 900 : 1700);
    return () => clearTimeout(id);
  }, [tour]);
  function play() {
    if (tour && !tour.playing && tour.step > 0 && tour.step < steps.length) { setTour({ ...tour, playing: true }); return; }
    setData(fresh(x, assistantName)); setTour({ playing: true, step: 0 });
  }
  const lastPlay = useRef(playSignal);
  useEffect(() => { if (playSignal !== undefined && playSignal !== lastPlay.current) { lastPlay.current = playSignal; play(); } }, [playSignal]);
  useEffect(() => { if (autoplay) play(); }, []);
  function reset() { setTour(null); setData(fresh(x, assistantName)); }

  const caption = tour && tour.step > 0 ? steps[Math.min(tour.step, steps.length) - 1]?.caption : '';
  const traces = tracesOf(data);
  const name = framingFor(t, caps).name;

  const body = <Chat ctx={ctx} state={data.chat} shown={data.chat.messages.length} typing={false} placeholder={deskCopy(t).placeholder || 'Type a message'}
    run={input => apply((d, fail) => ({ ...d, chat: act(ctx, d.chat, input, { fail }) }))} onInspect={tech ? undefined : () => setTech(true)}/>;
  const hero = heroOf(data);
  const reveal = useReveal(cinematic ? hero : undefined);
  const touring = Boolean(tour && (tour.playing || (tour.step > 0 && tour.step < steps.length)));

  if (cinematic) return <section className={'pg pg-cine pg-' + data.kind + (tech ? ' with-xi' : '') + (reveal.phase === 'focus' ? ' pg-focus' : '')} aria-label={'Sandbox: ' + name} style={{ ['--hue' as string]: t.hue }}>
    <header className="pg-bar pg-tool">
      <div className="pg-title"><strong>{title ?? name}</strong><span className="pg-sandbox"><Box size={13} aria-hidden="true"/>{label ?? 'Sandbox · sample data'}</span></div>
      {tour ? <span className="tour-progress" aria-live="polite">{tour.step >= steps.length && !tour.playing ? 'Walkthrough complete' : `Step ${Math.max(1, tour.step)} of ${steps.length}`}{caption && <span className="pg-caption"> · {caption}</span>}</span>
        : updated ? <span className="updated" role="status">Updated to the new configuration</span> : <span/>}
      <div className="pg-tools">
        {tour?.playing ? <button type="button" className="tool-text" onClick={() => setTour({ ...tour, playing: false })}><CirclePause size={15} aria-hidden="true"/> Pause</button>
          : <button type="button" className="tool-text" onClick={play}><CirclePlay size={15} aria-hidden="true"/> {tour && tour.step > 0 && tour.step < steps.length ? 'Resume' : 'Guided walkthrough'}</button>}
        {touring && <button type="button" className="tool-text" onClick={() => setTour(null)}>Try it yourself</button>}
        <button type="button" className={'tool-text' + (tech ? ' on' : '')} aria-pressed={tech} onClick={() => setTech(!tech)}>Technical view</button>
        <button type="button" className="tool-icon" onClick={reset} aria-label="Restart" title="Restart"><RotateCcw size={16}/></button>
        {extra}
      </div>
    </header>
    <div className="pg-body">
      <div className="pg-main">{body}</div>
      {tech && <Inspector t={t} caps={caps} traces={traces} failNext={failNext} onFailNext={setFailNext} onClose={() => setTech(false)}/>}
    </div>
    <StoryBand t={t} caps={caps} name={name} hero={hero} phase={reveal.phase}/>
  </section>;

  return <section className={'pg pg-' + data.kind + (tech ? ' with-xi' : '')} aria-label={'Sandbox: ' + name} style={{ ['--hue' as string]: t.hue }}>
    <header className="pg-bar">
      <span className="pg-sandbox"><Box size={14} aria-hidden="true"/>{label ?? 'Sandbox · sample data'}</span>
      {tour ? <span className="tour-progress" aria-live="polite">{tour.step >= steps.length && !tour.playing ? 'Walkthrough complete' : `Step ${Math.max(1, tour.step)} of ${steps.length}`}{caption && <span className="pg-caption"> · {caption}</span>}</span>
        : updated ? <span className="updated" role="status">Updated to the new configuration</span> : null}
      <span className="spacer"/>
      {tour?.playing ? <button type="button" className="btn-ghost sm" onClick={() => setTour({ ...tour, playing: false })}><CirclePause size={15}/> Pause</button>
        : <button type="button" className="btn-ghost sm" onClick={play}><CirclePlay size={15}/> {tour && tour.step >= steps.length ? 'Replay walkthrough' : tour && tour.step > 0 ? 'Resume walkthrough' : 'Play guided walkthrough'}</button>}
      {onExplore && <button type="button" className="btn-ghost sm" onClick={() => { setTech(false); onExplore(); }}>Explore this solution</button>}
      <button type="button" className={'btn-ghost sm' + (tech ? ' on' : '')} aria-pressed={tech} onClick={() => setTech(!tech)}>Technical view</button>
      <button type="button" className="btn-ghost sm icon" onClick={reset} aria-label="Restart demo" title="Restart demo"><RotateCcw size={15}/></button>
      {extra}
    </header>
    <div className="pg-body">
      <div className="pg-main">{body}</div>
      {tech && <Inspector t={t} caps={caps} traces={traces} failNext={failNext} onFailNext={setFailNext} onClose={() => setTech(false)}/>}
    </div>
  </section>;
}

export type RevealPhase = 'idle' | 'ack' | 'exec' | 'focus' | 'compare' | 'stable';

/**
 * Plays the success reveal once per mount, when a run first produces the playground's main result: acknowledge it,
 * show the steps that ran, focus the result, then compare with today's process and settle. Saved results open settled.
 */
function useReveal(hero?: { label: string; traces: Trace[] }): { phase: RevealPhase } {
  const id = hero ? hero.traces.at(-1)?.id ?? 0 : 0;
  const first = useRef(id);
  const played = useRef(false);
  const [phase, setPhase] = useState<RevealPhase>(id ? 'stable' : 'idle');
  useEffect(() => {
    if (!id) { setPhase('idle'); return; }
    if (id === first.current || played.current || reduceMotion()) { setPhase('stable'); return; }
    played.current = true;
    const at: [RevealPhase, number][] = [['ack', 0], ['exec', 650], ['focus', 1500], ['compare', 2300], ['stable', 3300]];
    const timers = at.map(([p, ms]) => window.setTimeout(() => setPhase(p), ms));
    return () => timers.forEach(clearTimeout);
  }, [id]);
  return { phase };
}

const took = (ms: number) => ms < 1 ? 'under 1 ms' : ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' s';

/** Today’s process against the same work with the solution, beneath the playground. Its height never changes. */
function StoryBand({ t, caps, name, hero, phase }: { t: Template; caps: string[]; name: string; hero?: { label: string; traces: Trace[] }; phase: RevealPhase }) {
  const story = storyFor(t, caps);
  const ran = hero?.traces.flatMap(tr => tr.steps).filter(s => s.status === 'ok') ?? [];
  const ms = hero?.traces.reduce((sum, tr) => sum + (tr.ms ?? 0), 0) ?? 0;
  const settled = phase === 'compare' || phase === 'stable';
  const Steps = ({ items }: { items: string[] }) => <ol>{items.map((x, i) => <li key={x} style={{ ['--i' as string]: i }}>{i > 0 && <ArrowRight size={13} aria-hidden="true"/>}<span>{x}</span></li>)}</ol>;
  return <div className={'pg-story phase-' + phase} aria-live="polite">
    {phase === 'ack' && hero ? <div className="ps-ack" role="status"><span className="ps-check" aria-hidden="true"><Check size={18} strokeWidth={2.6}/></span><strong>{hero.label}</strong></div>
      : phase === 'exec' ? <ol className="ps-exec" aria-label="What ran">{ran.slice(-5).map((s, i) => <li key={i} style={{ ['--i' as string]: i }}><Check size={13} aria-hidden="true"/>{s.business}</li>)}</ol>
      : <div className="ps-compare">
        <div className="ps-row before"><span className="ps-label">Today</span><Steps items={story.before}/></div>
        <div className={'ps-row after' + (settled ? ' shown' : '')}><span className="ps-label">With the {name}</span>{settled ? <Steps items={story.after}/> : <span className="ps-wait">{story.action}.</span>}</div>
        <p className="ps-human">{settled ? <><UserCheck size={14} aria-hidden="true"/><span>{story.human}</span><span className="ps-fact">{ran.length} step{ran.length === 1 ? '' : 's'} ran in {took(ms)}, measured in this browser.</span></> : <span className="ps-muted">Sandbox with sample data. Nothing reaches a real system.</span>}</p>
      </div>}
  </div>;
}

/** Saved work if it still fits this configuration, otherwise a fresh start. Saved work from a retired template kind is dropped. */
export function initialData(x: SandboxContext, assistantName: string, saved: Sandbox | undefined, key: string): PlaygroundData {
  const d = saved?.data;
  if (isPlayground(d) && saved!.key === key) { resume(d.chat); return d; }
  return fresh(x, assistantName);
}
