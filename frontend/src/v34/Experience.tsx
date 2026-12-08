import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight, ArrowUp, CalendarCheck, Check, CheckCircle2, CirclePause, CirclePlay, ClipboardList, Clock, Code2, Columns2, FileText, Filter,
  GitBranch, Hourglass, Lock, Mail, MessageSquareText, PhoneCall, RotateCcw, Search, ShieldCheck, Tag, UserRound, Users, X,
} from 'lucide-react';
import { framingFor, type Template } from '@agentkit/domain';
import { act, enquiryForm, guideFor, type Chip, type DemoClient, type DemoContext, type Msg, type Widget } from '@agentkit/domain';
import { ArtifactView, outcomeOf } from './Artifacts';
import { ProductEmblem } from './Stationery';
import { Hl, SceneArt, SuccessMark, type SceneCore, type SceneKind, type SceneResult } from './Craft';
import { Card, Quote, labelFor } from './Demo';
import { Inspector } from './Inspector';
import { EnquiryCard, summaryOf } from './Enquiry';
export { summaryOf } from './Enquiry';
import type { Sandbox } from '@agentkit/domain';
import { configKey, fresh, initialData, sandboxTour, SandboxBody, tracesOf, type PlaygroundData } from './Playground';
import { failedStep, type SandboxContext } from '@agentkit/domain';
import { scenarioOf, track } from '@agentkit/domain';
import { sceneFor, storyFor, valueFor, type Story, type Value, type Visual } from '@agentkit/domain';
import { reduceMotion } from './ui';
import { brandFor, brandStyle } from '@agentkit/domain';
import { Calendar, ConfirmInline, ConfirmModal, DoneCard, OptionCards, PolicyCard, ProfilePanel } from './Widgets';

/**
 * Three environments around one persistent sandbox: the context, the product itself, then the outcome and the comparison.
 * The way out of the product appears only once the session reaches a meaningful completion.
 */
type Act = 'scene' | 'try' | 'outcome' | 'compare';

type Props = {
  open: boolean; onClose: () => void; t: Template; client: DemoClient; clientName: string; caps: string[];
  saved?: Sandbox; onSave: (s: Sandbox) => void; onRun?: () => void;
  /** Where the preview sat, so the application can expand from it. */
  origin?: () => DOMRect | undefined;
};

export function Experience(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);
  const name = framingFor(props.t, props.caps).name;
  return <dialog ref={ref} className="xp-dialog" aria-label={name + ' for ' + props.clientName} onCancel={e => { e.preventDefault(); props.onClose(); }}>
    {props.open && <ExperienceInner {...props}/>}
  </dialog>;
}

const assistantFor = (clientName: string) => clientName + ' assistant';
/** The same spring as `--spring` in studio.css; WAAPI cannot read custom properties. */
const springEase = 'linear(0, .009, .035 2.1%, .141 4.4%, .723 12.9%, .938 16.7%, 1.017 20.5%, 1.043 24.5%, 1.035 28.4%, 1.007 36%, .997 41.2%, 1 63.4%, 1)';

function ExperienceInner({ onClose, t, client, clientName, caps, saved, onSave, onRun, origin }: Props) {
  const x: SandboxContext = useMemo(() => ({ t, client, caps, approval: true }), [t, client.name, client.kind, caps.join(',')]);
  const assistant = assistantFor(clientName);
  const ctx: DemoContext = useMemo(() => ({ t, client, caps, assistantName: assistant, approval: true }), [x, assistant]);
  const key = configKey(t, client, caps, true, assistant);
  const [data, setDataRaw] = useState<PlaygroundData>(() => initialData(x, assistant, saved, key));
  const dataRef = useRef(data);
  const setData = (raw: PlaygroundData) => { const next = track(dataRef.current, raw); dataRef.current = next; setDataRaw(next); onSave({ key, data: next }); };
  const [stage, setStage] = useState<Act>(tracesOf(data).length ? 'try' : 'scene');
  const [tech, setTech] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const [tour, setTour] = useState<{ playing: boolean; step: number } | null>(null);
  const frame = framingFor(t, caps);
  const scene = sceneFor(t, caps, clientName);
  const story = storyFor(t, caps);
  const brand = brandFor(client);
  const appRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const from = useRef<DOMRect | undefined>(undefined);

  // The application expands from where the preview sat.
  useLayoutEffect(() => {
    const at = origin?.();
    const el = appRef.current;
    if (stage !== 'try' || !at || !el || reduceMotion() || !el.animate) return;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return;
    el.animate([
      { transform: `translate(${at.left - to.left}px, ${at.top - to.top}px) scale(${at.width / to.width}, ${at.height / to.height})`, opacity: 0.9 },
      { transform: 'none', opacity: 1 },
    ], { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }, [stage === 'try']);

  // The result moves from where it sat in the product to the centre of the outcome scene.
  useLayoutEffect(() => {
    const el = artRef.current, at = from.current;
    if (stage !== 'outcome' || !el || !at || reduceMotion() || !el.animate) return;
    const to = el.getBoundingClientRect();
    if (!to.width) return;
    // The scene scrolls, which would clip the result while it travels in from outside the column.
    const host = el.closest('.xp-outcome');
    host?.classList.add('flying');
    const done = () => host?.classList.remove('flying');
    const frames = [
      { transform: `translate(${at.left + at.width / 2 - (to.left + to.width / 2)}px, ${at.top + at.height / 2 - (to.top + to.height / 2)}px) scale(${Math.min(1.2, at.width / to.width)})` },
      { transform: 'none' },
    ];
    let anim: Animation;
    try { anim = el.animate(frames, { duration: 620, easing: springEase }); }
    catch { anim = el.animate(frames, { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    anim.onfinish = done; anim.oncancel = done;
    from.current = undefined;
  }, [stage]);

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

  const chatSteps = useMemo(() => guideFor(ctx), [ctx]);
  const steps: { label: string; caption: string }[] = data.kind === 'chat' ? chatSteps : sandboxTour(x);
  useEffect(() => {
    if (!tour?.playing) return;
    if (tour.step >= steps.length) { setTour(null); return; }
    const id = window.setTimeout(() => {
      if (dataRef.current.kind === 'chat') {
        const s = chatSteps[tour.step];
        const label = s.action.startsWith('enquiry:') ? summaryOf(enquiryForm(ctx), Object.fromEntries(enquiryForm(ctx).map(f => [f.id, f.value]))) : labelFor(dataRef.current.chat.messages, s.action) ?? s.label;
        apply(cur => cur.kind === 'chat' ? { ...cur, chat: act(ctx, cur.chat, { action: s.action, label }) } : cur, true);
      } else apply(cur => sandboxTour(x)[tour.step].apply(cur), true);
      setTour({ playing: true, step: tour.step + 1 });
    }, tour.step === 0 ? 650 : reduceMotion() ? 900 : 1900);
    return () => clearTimeout(id);
  }, [tour]);

  const outcome = outcomeOf(t, caps, data, client);
  const scenario = scenarioOf({ t, caps, client }, data);
  // A short acknowledgement when the session first reaches a completion, not when it reopens already complete.
  const known = useRef(outcome?.key);
  const [cheer, setCheer] = useState(false);
  // Attention moves to the way out once: the product dims briefly while the button is highlighted, then everything returns.
  // Nothing is focused or blocked, and exploring continues.
  const [spot, setSpot] = useState(false);
  useEffect(() => {
    if (!outcome || outcome.key === known.current) { known.current = outcome?.key; return; }
    const first = known.current === undefined;
    known.current = outcome.key;
    setCheer(true);
    if (first && !reduceMotion()) setSpot(true);
    const id = window.setTimeout(() => setCheer(false), 2600);
    const off = window.setTimeout(() => setSpot(false), 1100);
    return () => { clearTimeout(id); clearTimeout(off); };
  }, [outcome?.key]);

  const begin = () => setStage('try');
  function restart() { setTour(null); setTech(false); setFailNext(false); setData(fresh(x, assistant)); setStage('try'); }
  function playTour() {
    if (tour && !tour.playing) { setTour({ ...tour, playing: true }); setStage('try'); return; }
    setFailNext(false); setData(fresh(x, assistant)); setStage('try'); setTour({ playing: true, step: 0 });
  }
  function toOutcome() {
    setTour(null); setTech(false);
    const app = appRef.current;
    const seen = (el?: Element | null) => { const r = el?.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight ? el : undefined; };
    const source = seen([...(app?.querySelectorAll('.sw-ticket') ?? [])].at(-1)) ?? seen(app?.querySelector('.pp-appt.booked')) ?? [...(app?.querySelectorAll('.cs-log .cs-bot .sw') ?? [])].at(-1) ?? app?.querySelector('.app-sandbox');
    from.current = source?.getBoundingClientRect();
    setStage('outcome');
  }
  const touring = Boolean(tour);
  const traces = tracesOf(data);
  const failed = failedStep(traces.at(-1));
  const value = valueFor(t, caps);
  const context = t.id === 'leads' && client.kind === 'insurance' ? 'You’re exploring health insurance for your family.'
    : t.id === 'leads' ? `You’re a customer arranging a visit with ${clientName}.`
    : t.id === 'knowledge' && caps.includes('policy') ? 'You’re an advisor helping a customer understand health cover.'
    : t.id === 'knowledge' && caps.includes('data') ? 'You’re a sales rep answering a customer’s stock question.'
    : t.id === 'knowledge' ? 'You’re an employee looking for an answer in company documents.'
    : t.id === 'shopify' ? 'You’re a shopper choosing a product.' : scene.detail;
  const inProduct = stage === 'scene' || stage === 'try';

  const close = <button type="button" className="tool-icon" onClick={onClose} aria-label="Close" title="Close"><X size={17}/></button>;
  const inTools = (el: EventTarget | null) => el instanceof Element && Boolean(el.closest('.xp-tools'));
  const tools = <div className="xp-tools">
    {tour?.playing ? <button type="button" className="tool-text" onClick={() => setTour({ ...tour, playing: false })}><CirclePause size={15} aria-hidden="true"/> Pause</button>
      : <button type="button" className="tool-text" onClick={playTour}><CirclePlay size={15} aria-hidden="true"/> {tour ? 'Resume' : 'Guided walkthrough'}</button>}
    {touring && <button type="button" className="tool-text" onClick={() => setTour(null)}>Take over</button>}
    <button type="button" className={'tool-text' + (tech ? ' on' : '')} aria-pressed={tech} onClick={() => setTech(!tech)}><Code2 size={15} aria-hidden="true"/> Technical view</button>
    <span className="xp-tools-sep" aria-hidden="true"/>
    <button type="button" className="tool-icon" onClick={restart} aria-label="Restart" title="Restart"><RotateCcw size={16}/></button>
    {close}
  </div>;

  return <div className={'xp xp-refined v28 v33 act-' + stage + (tech ? ' with-tech' : '') + (spot ? ' spotlight' : '')} style={{ ['--hue' as string]: t.hue }}>
    {(stage === 'outcome' || stage === 'compare') && <div className="xp-tools xp-float">{close}</div>}
    <div className="xp-body">
      <div className="xp-main">
        <div className="xp-stage">
          <div className="xp-app-slot" onPointerDownCapture={e => { if (tour && !inTools(e.target)) setTour(null); }} onKeyDownCapture={e => { if (tour && !inTools(e.target)) setTour(null); }} ref={el => { if (el) el.toggleAttribute('inert', stage !== 'try'); }} aria-hidden={stage !== 'try'}>
            <AppWindow ref={appRef} t={t} client={client} clientName={clientName} caps={caps} tools={stage === 'try' ? tools : undefined}>
              {data.kind === 'chat'
                ? <ChatStage ctx={ctx} d={data} run={input => apply((d, fail) => d.kind === 'chat' ? { ...d, chat: act(ctx, d.chat, input, { fail }) } : d)}/>
                : <div className="app-sandbox"><SandboxBody x={x} d={data} set={setData} apply={apply} opts={opts}/>
                  {failed && <p className="pg-failure" role="alert">{failed.system ?? 'A connected system'} didn’t respond, so the run stopped there and nothing was changed. Run it again to retry.</p>}</div>}
            </AppWindow>
          </div>
          {tour && stage === 'try' && steps.length > 0 && <p className="xp-caption" role="status"><span>{Math.min(steps.length, tour.step + 1)} / {steps.length}</span>{steps[Math.max(0, Math.min(steps.length, tour.step) - 1)]?.caption ?? steps[0].caption}</p>}
          {stage === 'scene' && <div className="xp-intro-veil">
            <div className="xp-intro" role="dialog" aria-modal="true" aria-labelledby="xp-intro-title">
              <button type="button" className="xp-intro-close" onClick={onClose} aria-label="Close"><X size={16}/></button>
              <SceneArt {...sceneArtFor(t, caps, client, frame.name)}/>
              <span className="xp-client-name">{clientName} · {frame.name}</span>
              <h2 id="xp-intro-title">{context}</h2>
              <p>{value.intro}</p>
              <button type="button" className="btn-primary xp-cta" onClick={begin} autoFocus>Let’s begin <ArrowRight size={18}/></button>
            </div>
          </div>}
          {stage === 'outcome' && <div className="xp-outcome imp31">
            <h2>{outcome ? (outcome.impact ? outcome.headline : value.happened) : 'Nothing is complete yet.'}</h2>
            <div className="imp31-artifact" ref={artRef}><ArtifactView x={x} d={data} outcome/></div>
            {outcome ? <p className="imp31-value"><Hl>{(outcome.impact ?? value.impact)[0]}</Hl>{(outcome.impact ?? value.impact)[1]}</p> : <p className="imp31-value">Go back to the product to finish the scenario.</p>}
            <button type="button" className="btn-primary" onClick={() => setStage('compare')} autoFocus>See the comparison <ArrowRight size={17}/></button>
          </div>}
          {stage === 'compare' && <div className="xp-outcome v28 compare v30 v34">
            <div className="xp-result-title"><span className="tx34-eyebrow">Before and after</span><h2>What changes for {clientName}.</h2></div>
            <Comparison story={story} value={value} clientName={clientName} run/>
            <footer className="xp-foot xp-done v34">
              <button type="button" className="btn-ghost" onClick={begin}>Back to product</button>
              <button type="button" className="btn-primary" onClick={onClose}>Close</button>
            </footer>
          </div>}
        </div>
        {stage === 'try' && <footer className="xp-foot">
          {stage === 'try' && <>
            <span className="xp-sandbox-note">Simulation · supported scenarios, no live AI or external actions</span>
            {tour && <span className="xp-tour-status">{tour.playing ? 'Walkthrough' : 'Paused'} · {Math.min(steps.length, tour.step + 1)} / {steps.length}</span>}
            <div className={'xp-next' + (outcome ? ' ready' : '') + (cheer ? ' cheer' : '')} aria-live="polite">
              {!outcome && scenario.finish[0] && !tour && <span className="xp-scenario">Goal: {scenario.finish[0].label}</span>}
              {outcome && <><span className="xp-next-done"><SuccessMark key={outcome.key} size={18}/>{outcome.label}</span>
                <button type="button" className="btn-primary xp-impact" onClick={toOutcome}>See the business impact <ArrowRight size={16}/></button></>}
            </div>
          </>}
        </footer>}
      </div>
      {tech && inProduct && <Inspector t={t} caps={caps} traces={traces} failNext={failNext} onFailNext={setFailNext} onClose={() => setTech(false)}/>}
    </div>
  </div>;
}

/* ---------- The application frame ---------- */

type WindowProps = { t: Template; client: DemoClient; clientName: string; caps: string[]; children: ReactNode; tools?: ReactNode };
const AppWindow = forwardRef<HTMLDivElement, WindowProps>(function AppWindow({ t, client, clientName, caps, children, tools }, ref) {
  const frame = framingFor(t, caps);
  const brand = brandFor(client);
  const surface = t.surface === 'website' ? (client.host || 'website') : t.surface === 'chatgpt' ? 'ChatGPT app' : t.surface === 'console' ? clientName + ' · console' : clientName + ' · internal';
  return <div className={'app-frame' + (brand ? ' branded' : '')} ref={ref} style={brandStyle(client)}>
    <div className={'app-chrome' + (tools ? ' with-tools' : '')}><i/><i/><i/><span className="app-url">{t.surface === 'website' ? <Lock size={11} aria-hidden="true"/> : null}{surface}</span><span className="app-tag">{brand ? 'Independent solution preview · sample data' : 'Proposed solution · sample data'}</span>{tools}</div>
    <div className="app-body" aria-label={frame.name + ' (sandbox)'}>{children}</div>
  </div>;
});

/** The application in its starting state, or as it was left, without interaction. Used for previews. */
export function AppPreview({ t, client, clientName, caps, saved, windowRef, end }: { t: Template; client: DemoClient; clientName: string; caps: string[]; saved?: Sandbox; windowRef?: React.Ref<HTMLDivElement>; end?: boolean }) {
  const x: SandboxContext = { t, client, caps, approval: true };
  const assistant = assistantFor(clientName);
  const ctx: DemoContext = { t, client, caps, assistantName: assistant, approval: true };
  const data = useMemo(() => saved ? initialData(x, assistant, saved, configKey(t, client, caps, true, assistant)) : fresh(x, assistant), [t.id, caps.join(','), client.name, saved]);
  return <div className="app-preview" ref={el => el?.setAttribute('inert', '')}>
    <AppWindow ref={windowRef} t={t} client={client} clientName={clientName} caps={caps}>
      {data.kind === 'chat' ? <ChatStage ctx={ctx} d={data} run={() => undefined} preview={end ? 'end' : 'start'}/> : <div className="app-sandbox"><SandboxBody x={x} d={data} set={() => undefined} apply={() => undefined} opts={f => ({ fail: f })}/></div>}
    </AppWindow>
  </div>;
}

/** A literal icon for a starter prompt, by what it asks for. */
function starterIcon(label: string) {
  const s = label.toLowerCase();
  if (/compare|difference|versus/.test(s)) return Columns2;
  if (/wait|how long|hours|when/.test(s)) return Clock;
  if (/advisor|talk|call|speak|person/.test(s)) return PhoneCall;
  if (/family|people|team|staff/.test(s)) return Users;
  if (/book|appointment|visit|slot/.test(s)) return CalendarCheck;
  if (/price|cost|quote/.test(s)) return Tag;
  if (/find|search|stock|recommend|which|look/.test(s)) return Search;
  return MessageSquareText;
}

function iconFor(step: string) {
  const s = step.toLowerCase();
  if (/question|enquiry|request|email the/.test(s)) return MessageSquareText;
  if (/collect|information|details|documents?/.test(s)) return ClipboardList;
  if (/qualif|filter/.test(s)) return Filter;
  if (/route|approver|advisor|right person/.test(s)) return GitBranch;
  if (/price|pricing/.test(s)) return Tag;
  if (/find|search|open|check|browse|export/.test(s)) return Search;
  if (/approv|validat|consent/.test(s)) return ShieldCheck;
  if (/send|reply|mail/.test(s)) return Mail;
  if (/book|calendar|time/.test(s)) return CalendarCheck;
  if (/quot|draft|slide|sheet|brief|report/.test(s)) return FileText;
  return CheckCircle2;
}

/**
 * One drawn comparison, shown at the end of the experience and in “Why this solution?”: today’s process as separate slips
 * of work with a wait at every hand-off, against one assistant-handled flow from the same first step to the result, the
 * person who stays responsible and one closing line. The counts come from the template’s own steps. Illustrative; no
 * savings are claimed. It plays once and stands still under reduced motion.
 */
export function Comparison({ story, value, clientName, closing = true, run = false }: { story: Story; value: Value & Visual; clientName: string; closing?: boolean; run?: boolean }) {
  const Start = iconFor(story.before[0]);
  const n = story.before.length;
  const folded = story.before.slice(1);
  const [lead, ...rest] = value.gain.split(/(?<=\.)\s+/);
  return <section className={'tx34' + (run ? ' run' : '')} aria-label="How the process changes" style={{ ['--n' as string]: n }}>
    <div className="tx34-lane before">
      <header className="tx34-head">
        <span className="tx34-kicker">Today</span>
        <strong>Conventional process</strong>
        <p className="tx34-stats"><span><b>{n}</b> steps</span><span className="wait"><b>{n - 1}</b> hand-offs</span></p>
      </header>
      <ol className="tx34-slips">{story.before.map((s, i) => { const Icon = iconFor(s); return <li key={s} style={{ ['--i' as string]: i }}>
        {i > 0 && <span className="tx34-wait" aria-hidden="true"><Hourglass size={12}/></span>}
        <span className="tx34-slip"><span className="tx34-num" aria-hidden="true">{i + 1}</span><Icon size={17} aria-hidden="true"/><b>{s}</b></span></li>; })}</ol>
    </div>
    <div className="tx34-lane after">
      <header className="tx34-head">
        <span className="tx34-kicker">With the assistant</span>
        <strong>With the proposed solution</strong>
        <p className="tx34-stats"><span><b>1</b> flow</span></p>
      </header>
      <ol className="tx34-flow">
        <li className="start"><span className="tx34-node"><Start size={18} aria-hidden="true"/><b>{story.before[0]}</b></span></li>
        <li className="via"><span className="tx34-band"><i className="tx34-pulse" aria-hidden="true"/><span className="tx34-via"><Sparkle/> Handled by the assistant</span>
          <span className="tx34-folded"><span className="sr-only">{'In the same flow: ' + folded.join(', ')}</span>{folded.map((f, i) => <span key={f} style={{ ['--i' as string]: i }} aria-hidden="true">{f}</span>)}</span></span></li>
        <li className="result"><span className="tx34-node result"><SuccessMark size={26}/><b>{value.result}</b></span></li>
      </ol>
    </div>
    <p className="tx34-person"><span className="tx34-avatar" aria-hidden="true"><UserRound size={15}/></span><span><strong>Human checkpoint.</strong> {value.person}</span></p>
    {closing && <p className="tx34-gain"><span>{lead}</span>{rest.length > 0 && <span><Hl>{rest.join(' ')}</Hl></span>}</p>}
    <p className="tx34-note">Illustrative, not a measurement of {clientName}’s current workflow.</p>
  </section>;
}

const Sparkle = () => <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2c.6 3.2 2.4 5 5.6 5.6-3.2.6-5 2.4-5.6 5.6-.6-3.2-2.4-5-5.6-5.6 3.2-.6 5-2.4 5.6-5.6Z" fill="currentColor"/></svg>;

/** The picture for the opening dialog, chosen from the template and the client: who arrives, what the solution is, what they leave with. */
function sceneArtFor(t: Template, caps: string[], client: DemoClient, frameName: string): { who: SceneKind; core: SceneCore; result: SceneResult; label: string } {
  const insured = client.kind === 'insurance';
  const core: SceneCore = insured ? 'shield' : 'spark';
  if (t.id === 'leads') return insured
    ? { who: 'family', core, result: 'advisor', label: 'A family, their health cover and the right advisor, connected by the assistant' }
    : { who: 'customer', core, result: caps.includes('consult') ? 'advisor' : 'appointment', label: 'A customer’s enquiry becomes a booked time through ' + frameName };
  if (t.id === 'knowledge') return { who: 'question', core, result: 'answer', label: 'A question becomes a cited answer through ' + frameName };
  if (t.id === 'shopify') return { who: 'shopper', core, result: 'cart', label: 'A shopper’s question becomes a ready cart through ' + frameName };
  if (t.id === 'reactivation') return { who: 'list', core, result: 'messages', label: 'A customer list becomes prepared follow-ups through ' + frameName };
  if (t.id === 'briefing') return { who: 'data', core, result: 'briefing', label: 'Business data becomes a weekly briefing through ' + frameName };
  if (t.id === 'requests') return { who: 'request', core, result: caps.includes('quote') ? 'quote' : 'decision', label: 'A request becomes a decision through ' + frameName };
  return { who: 'documents', core, result: 'checklist', label: 'A set of documents becomes a validated checklist through ' + frameName };
}

/* ---------- The conversational product ---------- */

type ChatData = Extract<PlaygroundData, { kind: 'chat' }>;
type Run = (input: { action?: string; text?: string; label?: string }) => void;

const insuranceStarters: Chip[] = [{ label: 'Find cover for my family', action: 'ins:start' }, { label: 'Compare cover types', action: 'ins:compare' }, { label: 'How waiting periods work', action: 'ins:waiting' }, { label: 'Talk to an advisor', action: 'ins:book' }];

function ChatStage({ ctx, d, run, preview }: { ctx: DemoContext; d: ChatData; run: Run; preview?: 'start' | 'end' }) {
  const msgs = d.chat.messages;
  const log = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>();
  const count = useRef(msgs.length);
  // New messages scroll into view; on opening, a conversation that hasn't started stays at its beginning.
  useEffect(() => {
    const el = log.current;
    const grew = msgs.length > count.current;
    count.current = msgs.length;
    if (!el || preview === 'start' || (!grew && !msgs.some(m => m.from === 'user'))) return;
    el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion() || preview || !grew ? 'auto' : 'smooth' });
  }, [msgs.length]);
  const isLeads = ctx.t.id === 'leads';
  const profiled = isLeads && ctx.client.kind === 'insurance';
  const started = msgs.some(m => m.from === 'user');
  const last = msgs.at(-1);
  const internal = ctx.t.surface === 'internal' || ctx.t.surface === 'console';
  const confirm = !preview && last?.from === 'bot' && !last.spent && last.widget?.type === 'confirm' ? last.widget : undefined;
  const drafting = !preview && msgs.some(m => m.from === 'bot' && !m.spent && m.widget?.type === 'enquiry') ? draft : undefined;
  const starters = profiled ? insuranceStarters : msgs[0]?.chips ?? [];
  function submit(e: FormEvent) { e.preventDefault(); if (!text.trim()) return; run({ text: text.trim() }); setText(''); }
  const send = (c: Chip) => { setSheet(false); run({ action: c.action, label: c.label }); };
  return <div className={'cs' + (preview ? ' preview' : '') + (profiled ? ' profiled' : '')}>
    <header className="cs-head">
      <span className="cs-avatar" aria-hidden="true">{ctx.client.name.charAt(0).toUpperCase()}</span>
      <div><strong>{ctx.assistantName}</strong><small>{isLeads ? (ctx.client.kind === 'insurance' ? 'Health insurance enquiries' : 'Enquiries and bookings') : internal ? 'For ' + (ctx.caps.includes('policy') ? 'advisors and service teams' : 'staff') : 'Shopping assistant'}</small></div>
      {profiled && <button type="button" className="cs-profile-toggle" aria-expanded={sheet} onClick={() => setSheet(!sheet)}><UserRound size={14} aria-hidden="true"/> Your enquiry</button>}
      <span className="cs-live demo-status"><i aria-hidden="true"/>Sandbox</span>
    </header>
    <div className="cs-main">
      <div className="cs-col">
        <div className="cs-log" ref={log} role="log" aria-live="polite" aria-label="Conversation">
          {msgs.map((m, i) => <ChatItem key={m.id} ctx={ctx} m={m} run={run} last={m === last} showChips={!(m === msgs[0] && (!started))} chosen={msgs.slice(i + 1).find(u => u.from === 'user')?.text} onDraft={profiled ? setDraft : undefined}/>)}
          {!started && starters.length > 0 && <div className="cs-starters">{starters.map((c, i) => { const Icon = starterIcon(c.label); return <button key={c.action} type="button" style={{ ['--i' as string]: i }} onClick={() => send(c)}><Icon size={15} aria-hidden="true"/><span>{c.label}</span><ArrowRight size={15} aria-hidden="true"/></button>; })}</div>}
        </div>
        <form className="cs-composer" onSubmit={submit}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder={isLeads ? (profiled ? 'Ask about cover, or tell me what’s changed' : 'Or type a message') : ctx.caps.includes('policy') ? 'Ask about cover, waiting periods or exclusions' : ctx.t.id === 'shopify' ? 'Ask for a recommendation' : 'Ask a question'} aria-label="Type a message"/>
          <button aria-label="Send message" disabled={!text.trim()}><ArrowUp size={16}/></button>
        </form>
      </div>
      {profiled && <div className={'cs-side' + (sheet ? ' open' : '')}><ProfilePanel ctx={ctx} memory={d.chat.memory} draft={drafting} run={send} onClose={sheet ? () => setSheet(false) : undefined}/></div>}
    </div>
    {confirm && <ConfirmModal key={last!.id} w={confirm} run={c => run({ action: c.action, label: c.label })}/>}
  </div>;
}

function ChatItem({ ctx, m, run, last, showChips, chosen, onDraft }: { ctx: DemoContext; m: Msg; run: Run; last: boolean; showChips: boolean; chosen?: string; onDraft?: (v: Record<string, string>) => void }) {
  if (m.from === 'user') return <div className="cs-user"><p>{m.text}</p></div>;
  return <div className="cs-bot">
    {m.text && <p>{m.text}</p>}
    {m.widget && <StageWidget ctx={ctx} w={m.widget} spent={Boolean(m.spent)} chosen={chosen} onDraft={onDraft} run={c => run({ action: c.action, label: c.label })}/>}
    {last && showChips && m.chips && m.chips.length > 0 && <div className="cs-chips">{m.chips.map(c => <button key={c.action + c.label} type="button" data-action={c.action} onClick={() => run({ action: c.action, label: c.label })}>{c.label}</button>)}</div>}
  </div>;
}

/** The product's own widgets, drawn as business objects rather than chat bubbles. */
function StageWidget({ ctx, w, spent, run, chosen, onDraft }: { ctx: DemoContext; w: Widget; spent: boolean; run: (c: Chip) => void; chosen?: string; onDraft?: (v: Record<string, string>) => void }) {
  if (w.type === 'enquiry') return <EnquiryCard ctx={ctx} initial={Object.keys(w.values ?? {}).length ? w.values : undefined} disabled={spent} onDraft={onDraft} run={input => run({ action: input.action!, label: input.label! })}/>;
  if (w.type === 'slots') return <Calendar w={w} spent={spent} chosen={chosen} run={run}/>;
  if (w.type === 'confirm') return <ConfirmInline w={w} spent={spent} chosen={chosen}/>;
  if (w.type === 'done') return <DoneCard w={w}/>;
  if (w.type === 'options') return <OptionCards w={w} spent={spent} chosen={chosen} run={run}/>;
  if (w.type === 'policy') return <PolicyCard w={w}/>;
  if (w.type === 'sources') return <div className="sw sw-cites"><small className="sw-eyebrow">Sources</small><ol>{w.sources.map((s, i) => <li key={s.title}><b aria-hidden="true">{i + 1}</b><div><strong>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</strong><span>{s.excerpt}</span>{s.checked && <small className="sw-source-date">Public source · checked {s.checked}</small>}</div></li>)}</ol></div>;
  if (w.type === 'compare') return <div className="sw sw-table"><table><thead><tr>{w.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{w.rows.map(([label, ...cells]) => <tr key={label}><th scope="row">{label}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>;
  if (w.type === 'quote') return <Quote w={w}/>;
  return <div className="sw sw-card"><Card w={w} spent={spent} run={run}/></div>;
}
