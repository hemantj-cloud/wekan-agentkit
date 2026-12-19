import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, BookOpen, Check, Info, Lightbulb, Lock, PenLine, PhoneCall, Receipt, Smartphone, Sparkles, Store, HeartPulse, X } from 'lucide-react';
import { possessive, type DemoClient, type FindingIcon, type IdeaCopy, type Point, type Template } from '@agentkit/domain';
import { Walkthrough } from './Walkthrough';
import { Dialog, reduceMotion } from './ui';
import { GoogleMark } from './GoogleMark';

/**
 * The onboarding landing: the reading line, what we understand about the client, the idea page and the sign-up dialog.
 * Every line comes from the content object (`Point[]`, `IdeaCopy`); nothing here is written per client.
 */

/** A line with its one bold phrase. */
export function Bolded({ text, bold }: { text: string; bold?: string }) {
  const at = bold ? text.indexOf(bold) : -1;
  if (!bold || at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<strong>{bold}</strong>{text.slice(at + bold.length)}</>;
}

/* ---------- Reading the website ---------- */

const verbs = ['Reading', 'Scanning', 'Understanding', 'Connecting', 'Shaping the idea'];
const VERB_MS = 700, SLOW_MS = 10_000;

/** “Reading northwind.com…”: the verb changes every 700ms and keeps cycling until the read is done. */
export function ReadingLine({ host }: { host: string }) {
  const still = reduceMotion();
  const [i, setI] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_MS);
    if (still) return () => clearTimeout(slowTimer);
    const id = window.setInterval(() => setI(n => (n + 1) % verbs.length), VERB_MS);
    return () => { clearInterval(id); clearTimeout(slowTimer); };
  }, [still]);
  return <>
    <h1 className="lp-reading"><span className="sr-only">Reading {host}</span>
      <span className="lp-reading-line" aria-hidden="true"><span className="lp-verb" key={i}>{verbs[i]}</span> {host}<span className="lp-dots"><i>.</i><i>.</i><i>.</i></span></span></h1>
    <p className="lp-slow" aria-live="polite">{slow ? 'Bigger sites take a little longer.' : ''}</p>
  </>;
}

/* ---------- What we understand ---------- */

const pointIcon: Record<FindingIcon, typeof Store> = { business: Store, service: HeartPulse, quote: Receipt, catalogue: BookOpen, booking: PhoneCall, team: Smartphone, note: PenLine };

/**
 * The points, numbered, one under the other. While editing, each opens in place; Save stays off until something changes.
 * `labelAi`: the page's stamp doesn't cover every point, so each one the model wrote says so itself.
 */
export function PointCards({ points, editing, disabled, labelAi, save }: { points: Point[]; editing?: boolean; disabled?: boolean; labelAi?: boolean; save: (i: number, patch: { headline: string; subtext: string }) => void }) {
  return <ol className="lp-points">{points.map((p, i) => <PointCard key={i + p.headline} p={p} n={i + 1} editing={editing} disabled={disabled} labelAi={labelAi} save={patch => save(i, patch)}/>)}</ol>;
}

function PointCard({ p, n, editing, disabled, labelAi, save }: { p: Point; n: number; editing?: boolean; disabled?: boolean; labelAi?: boolean; save: (patch: { headline: string; subtext: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [headline, setHeadline] = useState(p.headline);
  const [subtext, setSubtext] = useState(p.subtext);
  const Icon = pointIcon[p.icon] ?? PenLine;
  const changed = headline.trim() !== p.headline.trim() || subtext.trim() !== p.subtext.trim();
  const yours = p.by === 'edited' ? 'Edited by you' : p.by === 'manual' || p.by === 'excerpt' ? 'Added by you' : '';
  const style = { ['--i' as string]: n - 1 };
  if (open) return <li className="lp-point editing" style={style}>
    <label className="ed2-field"><span>Headline</span><input value={headline} maxLength={120} autoFocus onChange={e => setHeadline(e.target.value)}/></label>
    <label className="ed2-field"><span>What it means</span><textarea rows={3} maxLength={300} value={subtext} onChange={e => setSubtext(e.target.value)}/></label>
    <div className="actions"><button type="button" className="btn-ghost sm" disabled={!changed || !headline.trim()} onClick={() => { save({ headline: headline.trim(), subtext: subtext.trim() }); setOpen(false); }}>Save</button>
      <button type="button" className="btn-link sm" onClick={() => { setHeadline(p.headline); setSubtext(p.subtext); setOpen(false); }}>Cancel</button></div>
  </li>;
  return <li className="lp-point" style={style}>
    <span className="lp-tile" aria-hidden="true"><Icon size={22}/><b>{n}</b></span>
    <div className="lp-point-text">
      <h2>{p.headline}</h2>
      {p.subtext && <p><Bolded text={p.subtext} bold={p.bold}/></p>}
      {yours ? <small className="chip-yours">{yours}</small> : labelAi && p.by === 'ai' && <small className="st-stamp">Summarised by AI</small>}
    </div>
    {editing && <button type="button" className="btn-link sm lp-point-edit" disabled={disabled} aria-label={'Edit: ' + p.headline} onClick={() => setOpen(true)}><PenLine size={13} aria-hidden="true"/> Edit</button>}
  </li>;
}

/* ---------- The idea page ---------- */

export type MoreContent = { worth: ReactNode; scope: ReactNode; technical: ReactNode; ideas: ReactNode };

type IdeaProps = {
  copy: IdeaCopy; by: 'ai' | 'rules'; t: Template; demo: DemoClient; clientName: string; caps: string[];
  /** How many other ideas there are for this client. */
  moreIdeas: number;
  /** The primary action under the hero and in the floating bar; absent in a project, where the project bar holds it. */
  primary?: { label: string; onClick: () => void; busy?: boolean };
  /** Locked: the four previews open the sign-up dialog. Unlocked: their content. */
  more: { locked: true; unlock: () => void } | { locked: false; content: MoreContent };
  stamp?: ReactNode;
  /** The floating bar's first line. */
  ready?: string;
};

/** The idea as a landing page: hero with the walkthrough, the problem, the solution, how it works, before and after, its limits and what's next. */
export function IdeaLanding({ copy, by, t, demo, clientName, caps, moreIdeas, primary, more, stamp, ready = 'Your first AI solution is ready' }: IdeaProps) {
  const name = clientName || 'your client';
  const hero = useRef<HTMLButtonElement>(null);
  const [floating, setFloating] = useState(false);
  useEffect(() => {
    const el = hero.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setFloating(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [Boolean(primary)]);
  const estimates = copy.beforeAfter.some(r => r.isEstimate);
  const counted = copy.beforeAfter.some(r => !r.isEstimate);
  return <article className="lp-idea" style={{ ['--hue' as string]: t.hue }}>
    <section className="lp-hero" aria-labelledby="lp-title">
      <p className="lp-pill"><span className="lp-dot" aria-hidden="true"/>{copy.aiType} for {name}</p>
      <h1 id="lp-title">{copy.headline}</h1>
      <p className="lp-lede">{copy.description}</p>
      {(by === 'ai' || stamp) && <div className="lp-stamps">{by === 'ai' && <span className="st-stamp"><Sparkles size={12} aria-hidden="true"/> Written by AI from {possessive(name)} website</span>}{stamp}</div>}
      {primary && <button ref={hero} type="button" className="btn-primary lg lp-primary" disabled={primary.busy} aria-busy={primary.busy} onClick={primary.onClick}>{primary.label} <ArrowRight size={18} aria-hidden="true"/></button>}
      <figure className="lp-video">
        <p className="notice lp-sim"><Info size={16} aria-hidden="true"/> Simulation for visual understanding only. This is a mock-up, not the real product.</p>
        <Walkthrough key={t.id} t={t} client={demo} clientName={name} caps={caps}/>
      </figure>
    </section>

    <section className="lp-sec" aria-labelledby="lp-problem">
      <div className={'lp-problem' + (copy.problem.stat ? ' with-stat' : '')}>
        <div>
          <p className="lp-label bad">The problem</p>
          <h2 id="lp-problem">{copy.problem.headline}</h2>
          <p className="lp-sub"><Bolded text={copy.problem.subtext} bold={copy.problem.bold}/></p>
        </div>
        {copy.problem.stat && <aside className="lp-stat" aria-label="A published figure">
          <strong>{copy.problem.stat.value}</strong><p>{copy.problem.stat.text}</p><small>{copy.problem.stat.source}</small></aside>}
      </div>
    </section>

    <div className="lp-bridge" aria-hidden="true"><span/><b>With the {copy.aiType} <ArrowDown size={14}/></b></div>

    <section className="lp-sec" aria-labelledby="lp-solution">
      <p className="lp-label ok">The solution</p>
      <h2 id="lp-solution">{copy.solution.headline}</h2>
      <p className="lp-sub"><Bolded text={copy.solution.subtext} bold={copy.solution.bold}/></p>
    </section>

    <section className="lp-sec lp-wash" aria-labelledby="lp-how">
      <p className="lp-label">How it works</p>
      <h2 id="lp-how">One request at {name}, step by step</h2>
      <ol className="lp-steps">{copy.steps.map((s, i) => <li key={i} className={'k-' + s.kind}>
        <span className="lp-num" aria-hidden="true">{i + 1}</span>
        <div><small>{s.actor}</small><p>{s.text}</p></div></li>)}</ol>
      <p className="fine">An example scene with sample details, not a real request.</p>
    </section>

    <section className="lp-sec" aria-labelledby="lp-ba">
      <p className="lp-label">Before and after</p>
      <h2 id="lp-ba">What changes for {name}</h2>
      <div className="lp-table-wrap"><table className="lp-ba">
        <thead><tr><td/><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>{copy.beforeAfter.map(r => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.before}</td>
          <td><strong>{r.after}</strong>{r.isEstimate && <span className="chip-estimate">Estimate</span>}</td></tr>)}</tbody>
      </table></div>
      <p className="fine">{[counted && 'Numbers without a label are counted from how the solution works.', estimates && `Estimates come from how this kind of solution works, not from ${possessive(name)} own figures.`].filter(Boolean).join(' ')}</p>
    </section>

    <section className="lp-sec lp-wash" aria-labelledby="lp-limits">
      <h2 id="lp-limits" className="sr-only">What it does, and what it doesn’t</h2>
      <div className="lp-limits">
        <div><p className="lp-label ok">It does</p><ul>{copy.does.map(x => <li key={x}><Check size={16} aria-hidden="true"/>{x}</li>)}</ul></div>
        <div><p className="lp-label">It doesn’t</p><ul className="no">{copy.doesnt.map(x => <li key={x}><X size={16} aria-hidden="true"/>{x}</li>)}</ul></div>
      </div>
    </section>

    <section className="lp-sec" aria-labelledby="lp-more">
      <h2 id="lp-more">More on this idea</h2>
      <p className="lp-sub">What it’s worth to {name}, the work involved{moreIdeas ? `, and ${moreIdeas} more idea${moreIdeas === 1 ? '' : 's'} for them` : ''}.</p>
      {more.locked ? <>
        <ul className="lp-locked">
          {[['worth', `What it’s worth to ${name}`], ['scope', 'Scope of work'], ['tech', 'How it works, technically'], ...(moreIdeas ? [['ideas', `${moreIdeas} more idea${moreIdeas === 1 ? '' : 's'} for ${name}`]] : [])].map(([k, label]) =>
            <li key={k}><span className={'lp-blur b-' + k} aria-hidden="true"><i/><i/><i/><i/></span><strong><Lock size={14} aria-hidden="true"/> {label}</strong></li>)}
        </ul>
        <button type="button" className="btn-ghost lp-unlock" onClick={more.unlock}><Lock size={15} aria-hidden="true"/> Unlock for more details</button>
      </> : <div className="lp-open">
        <section aria-label={`What it’s worth to ${name}`}><h3>What it’s worth to {name}</h3>{more.content.worth}</section>
        <section aria-label="Scope of work"><h3>Scope of work</h3>{more.content.scope}</section>
        <section aria-label="How it works, technically"><h3>How it works, technically</h3>{more.content.technical}</section>
        {moreIdeas > 0 && <section aria-label={`More ideas for ${name}`}><h3>{moreIdeas} more idea{moreIdeas === 1 ? '' : 's'} for {name}</h3>{more.content.ideas}</section>}
      </div>}
    </section>

    {primary && <div className={'lp-float' + (floating ? ' on' : '')} aria-hidden={!floating}>
      <span className="lp-float-icon" aria-hidden="true"><Lightbulb size={18}/></span>
      <p><strong>{ready}</strong><small>{copy.aiType} · {name}</small></p>
      <button type="button" className="btn-primary" tabIndex={floating ? 0 : -1} disabled={primary.busy} onClick={primary.onClick}>{primary.label} <ArrowRight size={16} aria-hidden="true"/></button>
    </div>}
  </article>;
}

/* ---------- Sign-up ---------- */

/** One dialog for every way to sign up from the idea: Continue, Unlock and See other ideas. */
export function SignUpDialog({ open, onClose, copy, clientName, signIn, error }: { open: boolean; onClose: () => void; copy: IdeaCopy; clientName: string; signIn: () => void; error?: string }) {
  const result = copy.headline.replace(/^An /, '');
  return <Dialog open={open} onClose={onClose} title="Your first AI solution is ready" closable className="lp-signup">
    <div className="lp-signup-idea"><span className="lp-float-icon" aria-hidden="true"><Lightbulb size={18}/></span>
      <p><strong>{result.charAt(0).toUpperCase() + result.slice(1)}</strong><small>For {clientName}</small></p><Check size={18} className="lp-tick" aria-label="Ready"/></div>
    <p className="lp-signup-sub">Now make it client-ready.</p>
    <button type="button" className="btn-google xl lp-google" onClick={signIn}><GoogleMark/> Continue with Google</button>
    {error && <p className="field-error" role="alert">{error}</p>}
    <p className="fine">No credit card needed.</p>
  </Dialog>;
}
