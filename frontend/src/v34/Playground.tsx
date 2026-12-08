import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, CirclePause, CirclePlay, Box, Play, RotateCcw, UserCheck, X } from 'lucide-react';
import { framingFor, isOn, playgroundKind, ruleValues, rulesFor, type Template } from '@agentkit/domain';
import { act, resume, startDemo, tourFor, type DemoClient, type DemoContext, type DemoState, type Trace, type TraceStep } from '@agentkit/domain';
import { Chat, Quote, labelFor } from './Demo';
import { Inspector } from './Inspector';
import type { Sandbox } from '@agentkit/domain';
import {
  approveWorkflow, briefingDefaults, briefingQuestions, costCentres, documentDefaults, draftQuote, executeRequest, failedStep, formatMetric, metricsFor, openCase, priceQuote, quoteCustomers, quoteDefaults, quoteTotals,
  requestDefaults, requestPresets, resumeRuns, reviewQuote, reviewRequest, runBriefing, runDocuments, runWorkflow, scheduleBriefing, submitRequest, withSeats, workflowDefaults,
  parseFields, type DocItem, type BriefingInput, type BriefingRun, type DocumentInput, type DocumentRun, type QuoteInput, type QuoteRun, type RequestInput, type RequestRun, type SandboxContext, type WorkflowInput, type WorkflowRun,
} from '@agentkit/domain';
import { NumberInput, Segmented, reduceMotion } from './ui';
import { track, type SessionLog } from '@agentkit/domain';
import { storyFor } from '@agentkit/domain';

type ChatData = { kind: 'chat'; chat: DemoState };
type WorkflowData = { kind: 'workflow'; input: WorkflowInput; run?: WorkflowRun; log?: SessionLog };
type DocumentData = { kind: 'document'; input: DocumentInput; run?: DocumentRun; log?: SessionLog };
type ApprovalData = { kind: 'approval'; mode: 'request' | 'quote'; request: RequestInput; requestRun?: RequestRun; quote: QuoteInput; quoteRun?: QuoteRun; log?: SessionLog };
type BriefData = { kind: 'intelligence'; input: BriefingInput; run?: BriefingRun; log?: SessionLog };
export type PlaygroundData = ChatData | WorkflowData | DocumentData | ApprovalData | BriefData;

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

export const configKey = (t: Template, client: DemoClient, caps: string[], approval: boolean, assistantName: string, rules?: Record<string, number>) =>
  [t.id, client.name, client.kind, [...caps].sort().join(','), approval, assistantName.trim(), JSON.stringify(ruleValues(t, caps, rules))].join('|');

export function fresh(x: SandboxContext, assistantName: string): PlaygroundData {
  const kind = playgroundKind(x.t);
  if (kind === 'workflow') return { kind, input: workflowDefaults(x) };
  if (kind === 'document') return { kind, input: documentDefaults(x) };
  if (kind === 'approval') return { kind, mode: isOn(x.t, x.caps, 'quote') ? 'quote' : 'request', request: requestDefaults(), quote: quoteDefaults(x) };
  if (kind === 'intelligence') return { kind, input: briefingDefaults(x) };
  return { kind: 'chat', chat: startDemo({ ...x, assistantName: assistantName.trim() || 'Assistant' }) };
}

/** Every run in a playground's saved work, oldest first. */
export function tracesOf(d?: PlaygroundData): Trace[] {
  if (!d) return [];
  if (d.kind === 'chat') return d.chat.traces;
  if (d.kind === 'approval') return [...(d.requestRun?.traces ?? []), ...(d.quoteRun?.traces ?? [])].sort((a, b) => a.id - b.id);
  return d.run?.traces ?? [];
}
export const savedTraces = (s?: Sandbox) => tracesOf(s?.data as PlaygroundData | undefined);

/** The run that produced the playground's main result, if it has one: what to acknowledge and which traces made it. */
export function heroOf(d?: PlaygroundData): { label: string; traces: Trace[] } | undefined {
  if (!d) return undefined;
  if (d.kind === 'approval') {
    if (d.mode === 'quote' && d.quoteRun?.status === 'drafted') return { label: 'Quotation ' + d.quoteRun.number + ' drafted', traces: d.quoteRun.traces };
    if (d.mode === 'request' && d.requestRun && ['approved', 'executed'].includes(d.requestRun.status)) return { label: 'Request ' + (d.requestRun.status === 'executed' ? 'approved and carried out' : 'approved'), traces: d.requestRun.traces };
    return undefined;
  }
  if (d.kind === 'chat') {
    const last = d.chat.traces.at(-1);
    return last && !last.failed && last.steps.some(s => s.status === 'ok' && s.kind !== 'model') ? { label: last.response || 'Answer ready', traces: [last] } : undefined;
  }
  const run = d.run;
  if (!run || run.trace.failed || ['failed', 'empty'].includes(run.status)) return undefined;
  const label = d.kind === 'workflow' ? 'Follow-ups prepared' : d.kind === 'document' ? 'Checklist validated' : 'Briefing ready';
  return { label, traces: run.traces };
}
/** True once the person has run something themselves in this playground. */
export const hasRun = (s?: Sandbox) => savedTraces(s).some(t => !t.failed);

/** Recomputes saved results against a changed configuration, keeping the inputs. */
export function rerun(x: SandboxContext, d: PlaygroundData): PlaygroundData {
  if (d.kind === 'workflow' && d.run) return { ...d, input: { ...d.input, ...ruleInputs(x) }, run: runWorkflow(x, { ...d.input, ...ruleInputs(x) }) };
  if (d.kind === 'document' && d.run) return { ...d, run: runDocuments(x, d.input) };
  if (d.kind === 'intelligence' && d.run) return { ...d, run: runBriefing(x, d.input) };
  if (d.kind === 'approval') {
    const mode = isOn(x.t, x.caps, 'quote') ? d.mode : 'request';
    return { ...d, mode, requestRun: d.requestRun && submitRequest(x, d.request), quoteRun: mode === 'quote' && d.quoteRun ? priceQuote(x, d.quote) : undefined };
  }
  return d;
}
const ruleInputs = (x: SandboxContext) => { const v = ruleValues(x.t, x.caps, x.rules); return { minMonths: v.minMonths ?? 6, maxMonths: v.maxMonths ?? 18 }; };

type TourStep = { label: string; caption: string; apply: (d: PlaygroundData) => PlaygroundData };

/** The walkthrough's sample answers for a document: every required field filled with a plausible sample value. */
function completeItem(i: DocItem): DocItem {
  const fields = parseFields(i.text);
  const value = (k: string) => /date/i.test(k) ? new Date().toISOString().slice(0, 10) : /^signed$/i.test(k) ? 'yes' : /signed by|name/i.test(k) ? 'Jordan Lee' : /phone/i.test(k) ? '555-0199' : /medication/i.test(k) ? 'None' : 'Provided (sample)';
  return { ...i, text: i.required.map(k => k + ': ' + (fields.find(([f]) => f.toLowerCase() === k.toLowerCase())?.[1] || value(k))).concat(fields.filter(([f]) => !i.required.some(k => k.toLowerCase() === f.toLowerCase())).map(([f, v]) => f + ': ' + v)).join('\n') };
}
/** A renewed document: expiry dates moved two years out. */
const renewItem = (i: DocItem): DocItem => ({ ...completeItem(i), text: completeItem(i).text!.replace(/^((?:Expires|Valid until):\s*)\d{4}-\d{2}-\d{2}$/gim, (_, k) => k + new Date(Date.now() + 730 * 864e5).toISOString().slice(0, 10)) });

export function sandboxTour(x: SandboxContext): TourStep[] {
  const on = (cap: string) => isOn(x.t, x.caps, cap);
  const kind = playgroundKind(x.t);
  if (kind === 'workflow') return [
    { label: 'Run workflow', caption: 'The trigger finds customers who haven’t come back and removes anyone without consent.', apply: d => d.kind === 'workflow' ? { ...d, run: runWorkflow(x, d.input) } : d },
    { label: 'Widen the window to 24 months', caption: 'Adjusting the audience finds more people; consent is checked again.', apply: d => { if (d.kind !== 'workflow') return d; const input = { ...d.input, maxMonths: Math.max(d.input.maxMonths, 24) }; return { ...d, input, run: runWorkflow(x, input) }; } },
    ...(on('send') && x.approval ? [{ label: 'Approve and send', caption: 'Nothing is sent until a person approves the batch.', apply: (d: PlaygroundData) => d.kind === 'workflow' && d.run ? { ...d, run: approveWorkflow(x, d.run) } : d }] : []),
  ];
  if (kind === 'document') return [
    { label: 'Process documents', caption: 'Each document is stored, read and checked against the checklist.', apply: d => d.kind === 'document' ? { ...d, run: runDocuments(x, d.input) } : d },
    { label: 'Add what’s missing', caption: 'The new starter supplies the missing details, and the checklist is checked again.', apply: d => { if (d.kind !== 'document') return d; const input = { items: d.input.items.map(completeItem) }; return { ...d, input, run: runDocuments(x, input) }; } },
    ...(!(on('escalate') && x.approval) ? [{ label: 'Upload the renewed document', caption: 'A document that expires soon is replaced, so the checklist is complete.', apply: (d: PlaygroundData) => { if (d.kind !== 'document') return d; const input = { items: d.input.items.map(renewItem) }; return { ...d, input, run: runDocuments(x, input) }; } }] : []),
    ...(on('escalate') && x.approval ? [{ label: 'Open a case for staff', caption: 'Missing and expiring documents go to a person with the context attached.', apply: (d: PlaygroundData) => d.kind === 'document' && d.run ? { ...d, run: openCase(x, d.run) } : d }] : []),
  ];
  if (kind === 'intelligence') return [
    { label: 'Give me this week’s briefing', caption: 'The briefing reads each dataset and compares it with the week before.', apply: d => d.kind === 'intelligence' ? { ...d, input: { ...d.input, question: 'summary' }, run: runBriefing(x, { ...d.input, question: 'summary' }) } : d },
    { label: 'Anything unusual?', caption: 'Unusual days are flagged against the trailing week, as signals to review.', apply: d => d.kind === 'intelligence' ? { ...d, input: { ...d.input, question: 'unusual' }, run: runBriefing(x, { ...d.input, question: 'unusual' }) } : d },
    ...(on('schedule') ? [{ label: 'Send this every Monday', caption: 'The briefing arrives every week without anyone preparing it.', apply: (d: PlaygroundData) => d.kind === 'intelligence' && d.run ? { ...d, run: scheduleBriefing(x, d.run) } : d }] : []),
  ];
  if (kind === 'approval' && on('quote')) return [
    { label: 'Adjust the quantities', caption: 'The rep sets what the customer asked for.', apply: d => d.kind === 'approval' ? { ...d, mode: 'quote', quote: d.quote.seats !== undefined ? withSeats(d.quote, d.quote.seats + 2) : { ...d.quote, lines: d.quote.lines.map((l, i) => i === 0 ? { ...l, qty: l.qty + 1 } : l) } } : d },
    { label: 'Price the quote', caption: 'The desk prices each line from the price book and checks the discount rules.', apply: d => d.kind === 'approval' ? { ...d, mode: 'quote', quoteRun: priceQuote(x, d.quote) } : d },
    { label: 'Approve as the sales manager', caption: 'A discount above the rep’s limit waits for the sales manager.', apply: d => d.kind === 'approval' && d.quoteRun ? { ...d, quoteRun: reviewQuote(x, d.quoteRun, 'approve') } : d },
    { label: 'Create quotation draft', caption: 'The quotation is drafted for review. Nothing is sent to the customer.', apply: d => d.kind === 'approval' && d.quoteRun ? { ...d, quoteRun: draftQuote(x, d.quoteRun) } : d },
  ];
  return [
    { label: 'Submit with OPS-99', caption: 'Validation catches a wrong cost centre before it reaches anyone.', apply: d => d.kind === 'approval' ? { ...d, mode: 'request', request: { ...d.request, costCentre: 'OPS-99' }, requestRun: submitRequest(x, { ...d.request, costCentre: 'OPS-99' }) } : d },
    { label: 'Submit with OPS-12', caption: 'The complete request routes to the right approver.', apply: d => d.kind === 'approval' ? { ...d, request: { ...d.request, costCentre: 'OPS-12' }, requestRun: submitRequest(x, { ...d.request, costCentre: 'OPS-12' }) } : d },
    { label: 'Approve as Dana Wells', caption: 'The approver decides; the requester sees the status without chasing.', apply: d => d.kind === 'approval' && d.requestRun ? { ...d, requestRun: reviewRequest(x, d.requestRun, 'approve') } : d },
    ...(on('execute') ? [{ label: 'Run the approved action', caption: 'Approved work is carried out without a second hand-off.', apply: (d: PlaygroundData) => d.kind === 'approval' && d.requestRun ? { ...d, requestRun: executeRequest(x, d.requestRun) } : d }] : []),
  ];
}

export function Playground({ t, client, caps, assistantName, approval, rules, saved, onSave, onRun, onExplore, tech: techProp, onTech, defaultTech, play: playSignal, autoplay, onTourDone, extra, label, cinematic, title }: PlaygroundProps) {
  const x: SandboxContext = useMemo(() => ({ t, client, caps, approval, rules }), [t, client.name, client.kind, client.host, caps.join(','), approval, JSON.stringify(rules ?? {})]);
  const ctx: DemoContext = useMemo(() => ({ t, client, caps, assistantName: assistantName.trim() || 'Assistant', approval }), [x, assistantName]);
  const key = configKey(t, client, caps, approval, assistantName, rules);
  const [data, setDataRaw] = useState<PlaygroundData>(() => {
    const d = saved?.data as PlaygroundData | undefined;
    if (d && d.kind === (playgroundKind(t) === 'chat' ? 'chat' : playgroundKind(t))) {
      if (d.kind === 'chat') resume(d.chat); else resumeRuns(tracesOf(d));
      return saved!.key === key ? d : d.kind === 'chat' ? fresh(x, assistantName) : rerun(x, d);
    }
    return fresh(x, assistantName);
  });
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
    setData(dataRef.current.kind === 'chat' ? fresh(x, assistantName) : rerun(x, dataRef.current));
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
  const opts = (fail: boolean) => ({ fail });

  const chatSteps = useMemo(() => tourFor(t.id, ctx).filter(s => approval || !s.action.startsWith('confirm:')), [ctx, approval]);
  const steps: { label: string; caption: string }[] = data.kind === 'chat' ? chatSteps : sandboxTour(x);
  useEffect(() => {
    if (!tour?.playing) return;
    if (tour.step >= steps.length) { setTour({ playing: false, step: tour.step }); onTourDone?.(); return; }
    const id = window.setTimeout(() => {
      const d = dataRef.current;
      if (d.kind === 'chat') {
        const s = chatSteps[tour.step];
        apply(cur => cur.kind === 'chat' ? { ...cur, chat: act(ctx, cur.chat, { action: s.action, label: labelFor(cur.chat.messages, s.action) ?? s.label }) } : cur, true);
      } else apply(cur => sandboxTour(x)[tour.step].apply(cur), true);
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
  const failed = failedStep(traces.at(-1));
  const name = framingFor(t, caps).name;

  const body = <>
        {data.kind === 'chat' && <Chat ctx={ctx} state={data.chat} shown={data.chat.messages.length} typing={false} placeholder={t.surface === 'chatgpt' ? 'Ask ' + client.name + ' anything' : 'Type a message'}
          run={input => apply((d, fail) => d.kind === 'chat' ? { ...d, chat: act(ctx, d.chat, input, { fail }) } : d)} onInspect={tech ? undefined : () => setTech(true)}/>}
        {data.kind === 'workflow' && <WorkflowBody x={x} d={data} set={setData} apply={apply} opts={opts}/>}
        {data.kind === 'document' && <DocumentBody x={x} d={data} set={setData} apply={apply} opts={opts}/>}
        {data.kind === 'approval' && <ApprovalBody x={x} d={data} set={setData} apply={apply} opts={opts}/>}
        {data.kind === 'intelligence' && <BriefBody x={x} d={data} set={setData} apply={apply} opts={opts}/>}
        {failed && data.kind !== 'chat' && <p className="pg-failure" role="alert">{failed.system ?? 'A connected system'} didn’t respond, so the run stopped there and nothing was changed. Run it again to retry.</p>}
  </>;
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

export type BodyProps<D> = { x: SandboxContext; d: D; set: (d: PlaygroundData) => void; apply: (fn: (d: PlaygroundData, fail: boolean) => PlaygroundData) => void; opts: (fail: boolean) => { fail: boolean } };

/** The run's steps as a flow: planned nodes before the first run, then the status each one reached. */
function Flow({ x, plan, traces }: { x: SandboxContext; plan: [string, string?][]; traces: Trace[] }) {
  const latest = new Map<string, TraceStep>();
  for (const tr of traces) for (const s of tr.steps) latest.set(s.tool, s);
  const runId = traces.at(-1)?.id ?? 0;
  return <ol className="pg-flow" aria-label="Execution" key={runId}>
    <li className="pg-node trigger s-ok" style={{ ['--i' as string]: 0 }}><span className="pg-dot" aria-hidden="true"><Play size={10}/></span><span>Trigger</span></li>
    {plan.map(([cap, tool], i) => {
      const c = x.t.capabilities.find(k => k.id === cap);
      const name = tool ?? c?.tool ?? cap;
      const s = latest.get(name);
      const off = c && !isOn(x.t, x.caps, cap);
      const status = off ? 'off' : s?.status ?? 'idle';
      return <li key={cap + name} className={'pg-node s-' + status} style={{ ['--i' as string]: i + 1 }} title={c?.detail}>
        <span className="pg-dot" aria-hidden="true">{status === 'ok' ? <Check size={11}/> : status === 'failed' ? <X size={11}/> : null}</span>
        <span>{tool === 'extract_fields' ? 'Read fields' : tool === 'create_quote_draft' ? 'Create draft' : c?.name ?? name}</span>
        <small className="sr-only">{status}</small>
      </li>;
    })}
  </ol>;
}

const RunButton = ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) =>
  <button type="button" className="btn-run" onClick={onClick} disabled={disabled}><Play size={14} aria-hidden="true"/>{children}</button>;

function WorkflowBody({ x, d, set, apply, opts }: BodyProps<WorkflowData>) {
  const r = d.run;
  const input = (patch: Partial<WorkflowInput>) => set({ ...d, input: { ...d.input, ...patch } });
  return <div className="pg-split">
    <form className="pg-input" onSubmit={e => e.preventDefault()} aria-label="Trigger">
      <h3>Trigger</h3>
      <p className="pg-hint">Runs on a schedule; here you start it by hand.</p>
      <div className="pg-row2">
        <label className="mini-field"><span>Inactive at least</span><NumberInput value={d.input.minMonths} onChange={v => input({ minMonths: v })} min={1} max={36} suffix="months" label="Inactive at least, in months"/></label>
        <label className="mini-field"><span>At most</span><NumberInput value={d.input.maxMonths} onChange={v => input({ maxMonths: v })} min={1} max={36} suffix="months" label="Inactive at most, in months"/></label>
      </div>
      <label className="mini-field"><span>Offer</span><textarea rows={2} maxLength={200} value={d.input.offer} onChange={e => input({ offer: e.target.value })}/></label>
      <RunButton onClick={() => apply((cur, fail) => cur.kind === 'workflow' ? { ...cur, run: runWorkflow(x, cur.input, opts(fail)) } : cur)}>Run workflow</RunButton>
    </form>
    <div className="pg-output" tabIndex={0} role="region" aria-label="Output">
      <Flow x={x} plan={[['segment'], ['consent'], ['draft'], ['send'], ['track']]} traces={r?.traces ?? []}/>
      {!r ? <Idle>Run the workflow to see who it finds, who it excludes and what it drafts.</Idle> : r.status === 'failed' ? null : <div className="pg-result">
        <div className="pg-stats">
          <Stat n={r.matched.length} label="inactive in range"/><Stat n={r.eligible.length} label="can be contacted" tone="ok"/><Stat n={r.excluded.length} label="excluded by consent" tone="muted"/>
        </div>
        {r.draft && <div className="w w-draft"><small>Draft 1 of {r.eligible.length} · to {r.draft.to}</small><strong>{r.draft.subject}</strong><p>{r.draft.body}</p></div>}
        {r.excluded.length > 0 && <p className="pg-note">Excluded: {r.excluded.map(e => e.name + ' (' + e.reason.toLowerCase() + ')').join(', ')}.</p>}
        {r.status === 'held' && <Gate title={`Send ${r.eligible.length} emails`} detail="Held until a person approves the batch." onYes={() => apply((cur, fail) => cur.kind === 'workflow' && cur.run ? { ...cur, run: approveWorkflow(x, cur.run, opts(fail)) } : cur)} yes="Approve and send"/>}
        {r.status === 'queued' && <Done>{r.eligible.length} emails queued in the sandbox. Nothing was sent.</Done>}
        {r.status === 'drafted' && <p className="pg-note">Sending isn’t part of this configuration, so the drafts are ready to export.</p>}
        {r.status === 'empty' && <p className="pg-note">Nobody in the sample list matches this window. Widen it to find more people.</p>}
      </div>}
    </div>
  </div>;
}

function DocumentBody({ x, d, set, apply, opts }: BodyProps<DocumentData>) {
  const r = d.run;
  const edit = (id: string, text: string | undefined) => set({ ...d, input: { items: d.input.items.map(i => i.id === id ? { ...i, text } : i) } });
  return <div className="pg-split">
    <form className="pg-input" onSubmit={e => e.preventDefault()} aria-label="Documents">
      <h3>Documents received</h3>
      <p className="pg-hint">Sample uploads, shown as the text read from each file. Edit any field.</p>
      <div className="pg-docs">{d.input.items.map(i => <div key={i.id} className="pg-doc">
        {i.text !== undefined ? <label className="mini-field"><span>{i.label}</span><textarea rows={3} value={i.text} onChange={e => edit(i.id, e.target.value)} spellCheck={false}/></label>
          : <div className="pg-doc-missing"><span>{i.label}</span><button type="button" className="btn-link sm" onClick={() => edit(i.id, i.required.map(k => k + ': ').join('\n'))}>Add it</button></div>}
      </div>)}</div>
      <RunButton onClick={() => apply((cur, fail) => cur.kind === 'document' ? { ...cur, run: runDocuments(x, cur.input, opts(fail)) } : cur)}>Process documents</RunButton>
    </form>
    <div className="pg-output" tabIndex={0} role="region" aria-label="Output">
      <Flow x={x} plan={[['guide'], ['collect'], ['collect', 'extract_fields'], ['missing'], ['track'], ['escalate']]} traces={r?.traces ?? []}/>
      {!r ? <Idle>Process the documents to see what is read, what is missing and what expires soon.</Idle> : r.status === 'failed' ? null : <div className="pg-result">
        <p className="pg-headline"><strong>{r.done} of {r.total}</strong> complete</p>
        <ul className="pg-checks">{r.results.map(res => <li key={res.id} className={res.issues.length ? 'warn' : 'ok'}>
          <span className="pg-check-mark" aria-hidden="true">{res.issues.length ? '!' : <Check size={12}/>}</span>
          <div><strong>{res.label}</strong>{res.issues.length ? <small>{res.issues.join(' · ')}</small> : <small>{res.fields.map(([k, v]) => k + ': ' + v).join(' · ')}</small>}</div>
        </li>)}</ul>
        {r.status === 'held' && <Gate title="Open a case for staff" detail="The checklist and the problems found are attached." onYes={() => apply((cur, fail) => cur.kind === 'document' && cur.run ? { ...cur, run: openCase(x, cur.run, opts(fail)) } : cur)} yes="Open case"/>}
        {r.status === 'case' && <Done>Case {r.caseId} opened in the sandbox for the onboarding team.</Done>}
        {r.status === 'complete' && <Done>Everything is in and valid.</Done>}
      </div>}
    </div>
  </div>;
}

function ApprovalBody(p: BodyProps<ApprovalData>) {
  const { x, d, set } = p;
  const quote = isOn(x.t, x.caps, 'quote');
  return <div className="pg-approval">
    {quote && <div className="pg-mode"><Segmented label="What to try" value={d.mode} onChange={mode => set({ ...d, mode })} options={[{ value: 'quote', label: 'Quote' }, { value: 'request', label: 'Internal request' }]}/></div>}
    {d.mode === 'quote' && quote ? <QuoteBody {...p}/> : <RequestBody {...p}/>}
  </div>;
}

function RequestBody({ x, d, set, apply, opts }: BodyProps<ApprovalData>) {
  const r = d.requestRun;
  const input = (patch: Partial<RequestInput>) => set({ ...d, request: { ...d.request, ...patch } });
  const waiting = r?.route.find(a => a.status === 'waiting');
  const [note, setNote] = useState('');
  return <div className="pg-split">
    <form className="pg-input" onSubmit={e => e.preventDefault()} aria-label="Request">
      <h3>Request</h3>
      <Segmented label="Request type" value={d.request.type} onChange={type => set({ ...d, request: requestPresets.find(p => p.input.type === type)!.input })} options={requestPresets.map(p => ({ value: p.input.type, label: p.label }))}/>
      <label className="mini-field"><span>What’s needed</span><input value={d.request.item} onChange={e => input({ item: e.target.value })} maxLength={80}/></label>
      <div className="pg-row2">
        <label className="mini-field"><span>Amount</span><NumberInput value={d.request.amount} onChange={amount => input({ amount })} prefix="$" min={0} max={1e6} label="Amount"/></label>
        <label className="mini-field"><span>Cost centre</span><select value={d.request.costCentre} onChange={e => input({ costCentre: e.target.value })}>{costCentres.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </div>
      <label className="mini-field"><span>Reason</span><input value={d.request.justification} onChange={e => input({ justification: e.target.value })} maxLength={140}/></label>
      <RunButton onClick={() => apply((cur, fail) => cur.kind === 'approval' ? { ...cur, requestRun: submitRequest(x, cur.request, opts(fail)) } : cur)}>Submit request</RunButton>
    </form>
    <div className="pg-output" tabIndex={0} role="region" aria-label="Output">
      <Flow x={x} plan={[['intake'], ['validate'], ['route'], ['status'], ['execute']]} traces={r?.traces ?? []}/>
      {!r ? <Idle>Submit the request to see it validated and routed. Then approve or reject it as the approver.</Idle> : r.status === 'failed' ? null : <div className="pg-result">
        {r.status === 'invalid' && <div className="pg-errors" role="alert"><strong>Not submitted</strong><ul>{r.errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
        {r.route.length > 0 && <div className="w w-route"><small>{r.id} · approval route</small><ol>{r.route.map(a => <li key={a.name} className={a.status === 'waiting' ? 'active' : a.status === 'approved' ? 'done' : ''}><strong>{a.name} · {a.role}</strong><span>{a.status === 'next' ? 'Next' : a.status[0].toUpperCase() + a.status.slice(1)}</span></li>)}</ol></div>}
        {r.status === 'pending' && waiting && <div className="pg-review">
          <small>Reviewing as {waiting.name} · simulated</small>
          <label className="mini-field"><span>Note (optional)</span><input value={note} onChange={e => setNote(e.target.value)} maxLength={120}/></label>
          <div className="pg-gate-actions">
            <button type="button" className="btn-run" onClick={() => { apply((cur, fail) => cur.kind === 'approval' && cur.requestRun ? { ...cur, requestRun: reviewRequest(x, cur.requestRun, 'approve', note, opts(fail)) } : cur); setNote(''); }}>Approve</button>
            <button type="button" className="btn-ghost sm" onClick={() => { apply((cur, fail) => cur.kind === 'approval' && cur.requestRun ? { ...cur, requestRun: reviewRequest(x, cur.requestRun, 'reject', note, opts(fail)) } : cur); setNote(''); }}>Reject</button>
          </div>
        </div>}
        {r.status === 'approved' && (isOn(x.t, x.caps, 'execute') ? <Gate title="Run the approved action" detail={r.input.item} yes="Run it" onYes={() => apply((cur, fail) => cur.kind === 'approval' && cur.requestRun ? { ...cur, requestRun: executeRequest(x, cur.requestRun, opts(fail)) } : cur)}/> : <Done>{r.id} approved. The team completes it by hand.</Done>)}
        {r.status === 'executed' && <Done>Done in the sandbox: {r.input.item}. No real system was changed.</Done>}
        {r.status === 'rejected' && <p className="pg-note">{r.id} was rejected{r.note ? ': “' + r.note + '”' : ''}. The requester sees the reason.</p>}
      </div>}
    </div>
  </div>;
}

function QuoteBody({ x, d, set, apply, opts }: BodyProps<ApprovalData>) {
  const r = d.quoteRun;
  const q = d.quote;
  const input = (patch: Partial<QuoteInput>) => set({ ...d, quote: { ...q, ...patch } });
  const v = ruleValues(x.t, x.caps, x.rules);
  const live = quoteTotals({ ...q, lines: q.lines.filter(l => l.qty > 0) });
  const status = !r ? '' : r.status === 'drafted' ? r.number + ' · ready for review' : r.status === 'review' ? 'Waiting for approval' : r.status === 'ready' ? (r.route.length ? 'Discount approved' : 'Priced') : r.status === 'rejected' ? 'Discount rejected' : '';
  return <div className="pg-split">
    <form className="pg-input" onSubmit={e => e.preventDefault()} aria-label="Quote request">
      <h3>Quote request</h3>
      <label className="mini-field"><span>Customer</span><select value={q.customer} onChange={e => input({ customer: e.target.value })}>{quoteCustomers(x).map(c => <option key={c}>{c}</option>)}</select></label>
      {q.seats !== undefined && <label className="mini-field pg-seats"><span>Workstations needed <small>desks, chairs, drawers and assembly follow this</small></span><NumberInput value={q.seats} onChange={n => set({ ...d, quote: withSeats(q, n) })} min={0} max={500} label="Workstations needed"/></label>}
      <div className="pg-lines">{q.lines.map((l, i) => <div key={l.sku} className="pg-line">
        <div><strong>{l.item}</strong><small>{l.sku} · ${l.price.toFixed(2)} / {l.unit}</small></div>
        <NumberInput value={l.qty} onChange={qty => input({ lines: q.lines.map((x, j) => j === i ? { ...x, qty } : x) })} min={0} max={10000} label={'Quantity of ' + l.item}/>
      </div>)}</div>
      <label className="mini-field pg-range"><span>Discount <strong>{q.discount}%</strong> <small>rep limit {v.repLimit}% · maximum {v.maxDiscount}%</small></span>
        <input type="range" min={0} max={30} value={q.discount} onChange={e => input({ discount: Number(e.target.value) })}/></label>
      {q.seats !== undefined && <p className="pg-sample">Representative prices · sample data, not a real price list</p>}
      <p className="pg-hint">Total at this discount: ${live.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
      <RunButton onClick={() => apply((cur, fail) => cur.kind === 'approval' ? { ...cur, quoteRun: priceQuote(x, cur.quote, opts(fail)) } : cur)}>Price the quote</RunButton>
    </form>
    <div className="pg-output" tabIndex={0} role="region" aria-label="Output">
      <Flow x={x} plan={[['quote', 'search_price_book'], ['validate'], ['route'], ['quote', 'create_quote_draft']]} traces={r?.traces ?? []}/>
      {!r ? <Idle>Price the quote to see the price-book lines, the discount check and the approval it needs.</Idle> : r.status === 'failed' ? null : <div className="pg-result">
        {r.status === 'invalid' ? <div className="pg-errors" role="alert"><strong>Not priced</strong><ul>{r.errors.map(e => <li key={e}>{e}</li>)}</ul></div>
          : <Quote w={{ type: 'quote', title: r.number ? 'Quotation ' + r.number : 'Quotation · draft', customer: r.input.customer, lines: r.input.lines.filter(l => l.qty > 0), discount: r.input.discount || undefined, status, note: 'Prices from the sample price book. Nothing is sent to the customer.' }}/>}
        {r.status === 'review' && <div className="pg-review">
          <small>Reviewing as Dana Wells, sales manager · simulated</small>
          <p>{r.input.discount}% is above the {v.repLimit}% rep limit.</p>
          <div className="pg-gate-actions">
            <button type="button" className="btn-run" onClick={() => apply((cur, fail) => cur.kind === 'approval' && cur.quoteRun ? { ...cur, quoteRun: reviewQuote(x, cur.quoteRun, 'approve', opts(fail)) } : cur)}>Approve discount</button>
            <button type="button" className="btn-ghost sm" onClick={() => apply((cur, fail) => cur.kind === 'approval' && cur.quoteRun ? { ...cur, quoteRun: reviewQuote(x, cur.quoteRun, 'reject', opts(fail)) } : cur)}>Reject</button>
          </div>
        </div>}
        {r.status === 'ready' && <Gate title="Create quotation draft" detail="The rep confirms before the draft is created." yes="Create draft" onYes={() => apply((cur, fail) => cur.kind === 'approval' && cur.quoteRun ? { ...cur, quoteRun: draftQuote(x, cur.quoteRun, opts(fail)) } : cur)}/>}
        {r.status === 'drafted' && <Done>Quotation {r.number} drafted in the sandbox. Nothing was sent.</Done>}
        {r.status === 'rejected' && <p className="pg-note">The discount was rejected. Lower it and price again.</p>}
      </div>}
    </div>
  </div>;
}

function BriefBody({ x, d, set, apply, opts }: BodyProps<BriefData>) {
  const r = d.run;
  const metrics = metricsFor(x.client);
  const input = (patch: Partial<BriefingInput>) => set({ ...d, input: { ...d.input, ...patch } });
  const [chart, setChart] = useState<string>();
  const shown = r?.series.find(s => s.id === chart) ?? r?.series.find(s => r.flags.some(f => f.metric === s.id)) ?? r?.series[0];
  return <div className="pg-split">
    <form className="pg-input" onSubmit={e => e.preventDefault()} aria-label="Query">
      <h3>Datasets</h3>
      <fieldset className="pg-checks-in"><legend className="sr-only">Datasets</legend>{metrics.map(m => <label key={m.id}><input type="checkbox" checked={d.input.metrics.includes(m.id)} onChange={e => input({ metrics: e.target.checked ? [...d.input.metrics, m.id] : d.input.metrics.filter(id => id !== m.id) })}/>{m.label}</label>)}</fieldset>
      <Segmented label="Period" value={String(d.input.days) as '7' | '14' | '28'} onChange={v => input({ days: Number(v) as 7 | 14 | 28 })} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '28', label: '28 days' }]}/>
      <h3>Question</h3>
      <div className="pg-questions" role="radiogroup" aria-label="Question">{briefingQuestions.map(q => <button key={q.id} type="button" role="radio" aria-checked={d.input.question === q.id} className={'chip' + (d.input.question === q.id ? ' on' : '')} onClick={() => input({ question: q.id })}>{q.label}</button>)}</div>
      <RunButton onClick={() => apply((cur, fail) => cur.kind === 'intelligence' ? { ...cur, run: runBriefing(x, cur.input, opts(fail)) } : cur)}>Run query</RunButton>
    </form>
    <div className="pg-output" tabIndex={0} role="region" aria-label="Output">
      <Flow x={x} plan={[['connect', 'resources/read'], ['qa'], ['anomalies'], ['summary'], ['schedule']]} traces={r?.traces ?? []}/>
      {!r ? <Idle>Run the query to see the numbers, a chart and anything unusual.</Idle> : r.status === 'failed' ? null : r.status === 'empty' ? <p className="pg-note">Pick at least one dataset.</p> : <div className="pg-result">
        <div className="pg-kpis">{r.kpis.map(k => <button type="button" key={k.id} className={'pg-kpi' + (shown?.id === k.id ? ' on' : '') + (r.flags.some(f => f.metric === k.id) ? ' flag' : '')} onClick={() => setChart(k.id)} aria-pressed={shown?.id === k.id}>
          <small>{k.label}</small><strong>{formatMetric(k.unit, k.value)}</strong><span className={k.change < 0 ? 'neg' : 'pos'}>{k.unit === 'pct' ? (k.change >= 0 ? '+' : '−') + Math.abs(k.change).toFixed(1) + ' pts' : (k.change >= 0 ? '+' : '−') + Math.abs(Math.round(k.change)) + '%'}</span>
        </button>)}</div>
        {shown && <Chart s={shown} flags={r.flags.filter(f => f.metric === shown.id).map(f => f.date)} days={r.input.days}/>}
        <p className="pg-summary">{r.summary}</p>
        {r.status === 'done' && isOn(x.t, x.caps, 'schedule') && <button type="button" className="btn-ghost sm" onClick={() => apply((cur, fail) => cur.kind === 'intelligence' && cur.run ? { ...cur, run: scheduleBriefing(x, cur.run, opts(fail)) } : cur)}>Send this every Monday</button>}
        {r.status === 'scheduled' && <Done>Scheduled for Mondays at 08:00 in the sandbox. Nothing will be delivered.</Done>}
        <small className="w-source">Sample data generated for {x.client.name}, as of {r.series[0]?.dates.at(-1)}.</small>
      </div>}
    </div>
  </div>;
}

function Chart({ s, flags, days }: { s: BriefingRun['series'][number]; flags: string[]; days: number }) {
  const w = 600, h = 140, pad = 8;
  const max = Math.max(...s.values), min = Math.min(...s.values, 0);
  const px = (i: number) => pad + (i / (s.values.length - 1)) * (w - 2 * pad);
  const py = (v: number) => h - pad - ((v - min) / (max - min || 1)) * (h - 2 * pad);
  const points = s.values.map((v, i) => px(i) + ',' + py(v)).join(' ');
  return <figure className="pg-chart">
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${s.label}, daily, last ${s.values.length} days`} preserveAspectRatio="none">
      <rect x={px(s.values.length - days)} y="0" width={w - px(s.values.length - days)} height={h} className="pg-chart-now"/>
      <polyline points={points} fill="none"/>
      {s.values.map((v, i) => flags.includes(s.dates[i]) ? <circle key={i} cx={px(i)} cy={py(v)} r="5"/> : null)}
    </svg>
    <figcaption><span>{s.label} · daily</span><span>Shaded: this period · {s.dates[s.values.length - days]} to {s.dates.at(-1)}</span></figcaption>
  </figure>;
}

const Idle = ({ children }: { children: ReactNode }) => <p className="pg-idle">{children}</p>;
const Done = ({ children }: { children: ReactNode }) => <p className="pg-done" role="status"><Check size={14} aria-hidden="true"/>{children}</p>;
const Stat = ({ n, label, tone }: { n: number; label: string; tone?: 'ok' | 'muted' }) => <div className={'pg-stat' + (tone ? ' ' + tone : '')}><strong>{n}</strong><small>{label}</small></div>;
function Gate({ title, detail, yes, onYes }: { title: string; detail: string; yes: string; onYes: () => void }) {
  return <div className="pg-gate"><div><strong>{title}</strong><small>{detail}</small></div><button type="button" className="btn-run" onClick={onYes}>{yes}</button></div>;
}

/** Rules the agency can tune in Discover, listed for the explore overlay and the editor. */
export const rulesSummary = (t: Template, caps: string[], set?: Record<string, number>) => rulesFor(t, caps).map(r => ({ ...r, current: ruleValues(t, caps, set)[r.id] }));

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

/** The interactive body of a non-chat sandbox, for hosts that draw their own frame around it. */
export function SandboxBody({ x, d, set, apply, opts }: BodyProps<PlaygroundData>) {
  if (d.kind === 'workflow') return <WorkflowBody x={x} d={d} set={set} apply={apply} opts={opts}/>;
  if (d.kind === 'document') return <DocumentBody x={x} d={d} set={set} apply={apply} opts={opts}/>;
  if (d.kind === 'approval') return <ApprovalBody x={x} d={d} set={set} apply={apply} opts={opts}/>;
  if (d.kind === 'intelligence') return <BriefBody x={x} d={d} set={set} apply={apply} opts={opts}/>;
  return null;
}

/** Saved work if it still fits this configuration, recomputed if the configuration changed, otherwise a fresh start. */
export function initialData(x: SandboxContext, assistantName: string, saved: Sandbox | undefined, key: string): PlaygroundData {
  const d = saved?.data as PlaygroundData | undefined;
  if (d && d.kind === playgroundKind(x.t)) {
    if (d.kind === 'chat') resume(d.chat); else resumeRuns(tracesOf(d));
    return saved!.key === key ? d : d.kind === 'chat' ? fresh(x, assistantName) : rerun(x, d);
  }
  return fresh(x, assistantName);
}
