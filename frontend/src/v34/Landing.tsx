import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Info, Lightbulb, Lock, PenLine, Sparkles, X } from 'lucide-react';
import { pointProblem, wordsIn, possessive, type DemoClient, type IdeaCopy, type Point, type Para, type Template } from '@agentkit/domain';
import { api } from '../api/client';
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

export function PointCards({ points, editing, disabled, save }: { points: Point[]; editing?: boolean; disabled?: boolean; save: (i: number, patch: Para) => void }) {
  return <ol className="lp-points">{points.map((p, i) => <PointCard key={JSON.stringify(p)} p={p} n={i + 1} editing={editing} disabled={disabled} save={patch => save(i, patch)}/>)}</ol>;
}

function PointCard({ p, n, editing, disabled, save }: { p: Point; n: number; editing?: boolean; disabled?: boolean; save: (patch: Para) => void }) {
  const [open, setOpen] = useState(false);
  const [headline, setHeadline] = useState(p.headline);
  const [subtext, setSubtext] = useState(p.subtext);
  const [bold, setBold] = useState(p.bold);
  const patch = { headline: headline.trim(), subtext: subtext.trim(), bold: bold.trim() };
  const issue = pointProblem({ ...p, ...patch }, '');
  const changed = patch.headline !== p.headline || patch.subtext !== p.subtext || patch.bold !== p.bold;
  const style = { ['--i' as string]: n - 1 };
  if (open && editing) return <li className="lp-point editing" style={style}>
    <label className="ed2-field"><span>Headline ({wordsIn(headline)}/12)</span><input value={headline} maxLength={200} autoFocus onChange={e => setHeadline(e.target.value)}/></label>
    <label className="ed2-field"><span>What it means ({wordsIn(subtext)}/35)</span><textarea rows={3} maxLength={600} onSelect={e => {
      const el = e.currentTarget;
      if (el.selectionEnd > el.selectionStart) setBold(el.value.slice(el.selectionStart, el.selectionEnd).trim());
    }} value={subtext} onChange={e => setSubtext(e.target.value)}/></label>
    <label className="ed2-field"><span>Bold phrase</span><input value={bold} onChange={e => setBold(e.target.value)}/><small>Select words above or type the phrase here.</small></label>
    <small>Source excerpt — {p.evidence.excerpt}</small>
    {issue && <p role="status" className="field-error">{issue}</p>}
    <div className="actions"><button type="button" className="btn-ghost sm" disabled={disabled || !changed || Boolean(issue)} onClick={() => { save(patch); setOpen(false); }}>Save</button>
      <button type="button" className="btn-link sm" onClick={() => { setHeadline(p.headline); setSubtext(p.subtext); setBold(p.bold); setOpen(false); }}>Cancel</button></div>
  </li>;
  return <li className="lp-point" style={style}>
    <div className="lp-point-text">
      <h2>{p.headline}</h2>
      {p.subtext && <p><Bolded text={p.subtext} bold={p.bold}/></p>}
      {/\d/.test(p.headline + p.subtext) && <a href={p.evidence.url}>Source for {p.topic}</a>}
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
  /** The primary action in the pinned bar; absent in a project, where the project bar holds it. */
  primary?: { label: string; onClick: () => void; busy?: boolean };
  /** Locked: the three previews open the sign-up dialog. Unlocked: their content. */
  more: { locked: true; unlock: () => void } | { locked: false; content: MoreContent };
  stamp?: ReactNode;
  /** The floating bar's first line. */
  ready?: string;
};

/** The idea as a landing page: hero with the walkthrough, the problem, the solution, how it works, before and after, its limits and what's next. */
export function IdeaLanding({ copy, by, t, demo, clientName, caps, moreIdeas, primary, more, stamp, ready = 'Your first AI solution is ready' }: IdeaProps) {
  const name = clientName || 'your client';
  return <article className="lp-idea" style={{ ['--hue' as string]: t.hue }}>
    <section className="lp-hero" aria-labelledby="lp-title">
      <h1 id="lp-title">{copy.headline}</h1>
      <p className="lp-lede">{copy.description}</p>
      {(by === 'ai' || stamp) && <div className="lp-stamps">{by === 'ai' && <span className="st-stamp"><Sparkles size={12} aria-hidden="true"/> Written by AI from {possessive(name)} website</span>}{stamp}</div>}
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
          {copy.evidence && <details className="fine"><summary>Website evidence</summary><a href={copy.evidence.url}>{copy.evidence.excerpt}</a></details>}
        </div>
        {copy.problem.stat && <aside className="lp-stat" aria-label="A published figure">
          <strong>{copy.problem.stat.value}</strong><p>{copy.problem.stat.text}</p><small>{copy.problem.stat.source}</small></aside>}
      </div>
    </section>

    <section className="lp-sec" aria-labelledby="lp-solution">
      <p className="lp-label ok">The solution</p>
      <h2 id="lp-solution">{copy.solution.headline}</h2>
      <p className="lp-sub"><Bolded text={copy.solution.subtext} bold={copy.solution.bold}/></p>
    </section>

    <section className="lp-sec" aria-labelledby="lp-what">
      <h2 id="lp-what">What if…</h2>
      {copy.whatIf.map(q => <div key={q.category}><h3>{q.question}</h3>
        <p className="lp-sub"><Bolded text={q.answer} bold={q.bold}/></p></div>)}
    </section>

    <section className="lp-sec lp-wash" aria-labelledby="lp-how">
      <h2 id="lp-how">How it works</h2>
      <p className="fine">A simulated request at {name} with fictional details.</p>
      <ol className="lp-scene">{copy.steps.map(s => <li key={s.text}>{s.text}</li>)}</ol>
    </section>

    <section className="lp-sec" aria-labelledby="lp-ba">
      <p className="lp-label">Before and after</p>
      <h2 id="lp-ba">What changes for {name}</h2>
      <div className="lp-table-wrap"><table className="lp-ba">
        <thead><tr><td/><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>{copy.beforeAfter.map(r => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.before}</td>
          <td><strong>{r.after}</strong></td></tr>)}</tbody>
      </table></div>
      <p className="fine">Counts from the example above, from the start to the end of the scene. Each sentence counts as one action.</p>
    </section>

    <section className="lp-sec lp-wash" aria-labelledby="lp-limits">
      <h2 id="lp-limits">What it does, and what it doesn’t</h2>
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
          {[['worth', 'What it’s worth'], ['scope', 'Scope of work'], ['ideas', 'Other ideas']].map(([k, label]) =>
            <li key={k}><span className={'lp-blur b-' + k} aria-hidden="true"><i/><i/><i/><i/></span><strong><Lock size={14} aria-hidden="true"/> {label}</strong></li>)}
        </ul>
        <button type="button" className="btn-ghost lp-unlock" onClick={more.unlock}><Lock size={15} aria-hidden="true"/> Unlock the details</button>
      </> : <div className="lp-open">
        <section aria-label={`What it’s worth to ${name}`}><h3>What it’s worth to {name}</h3>{more.content.worth}</section>
        <section aria-label="Scope of work"><h3>Scope of work</h3>{more.content.scope}</section>
        <section aria-label="How it works, technically"><h3>How it works, technically</h3>{more.content.technical}</section>
        {moreIdeas > 0 && <section aria-label={`More ideas for ${name}`}><h3>{moreIdeas} more idea{moreIdeas === 1 ? '' : 's'} for {name}</h3>{more.content.ideas}</section>}
      </div>}
    </section>

    {primary && <div className="lp-float on">
      <span className="lp-float-icon" aria-hidden="true"><Lightbulb size={18}/></span>
      <p><strong>{ready}</strong></p>
      <button type="button" className="btn-primary" disabled={primary.busy} onClick={primary.onClick}>{primary.label} <ArrowRight size={16} aria-hidden="true"/></button>
    </div>}
  </article>;
}

/* ---------- Sign-up ---------- */

/** One dialog for every way to sign up from the idea: Continue, Unlock and See other ideas. */
export function SignUpDialog({ open, onClose, signIn, error, flush }: { open: boolean; onClose: () => void; signIn: () => void; error?: string; flush?: () => Promise<void> }) {
  return <Dialog open={open} onClose={onClose} title="Your first AI solution is ready" closable cycleFocus className="lp-signup">
    <p className="lp-signup-sub">Now make it client-ready.</p>
    <button type="button" className="btn-google xl lp-google" onClick={signIn}><GoogleMark/> Continue with Google</button>
    {open && <EmailForm flush={flush}/>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <p className="fine">No credit card needed.</p>
  </Dialog>;
}

function EmailForm({ flush }: { flush?: () => Promise<void> }) {
  const [step, setStep] = useState<'closed' | 'email' | 'code'>('closed');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  async function submit(verify: boolean) {
    if (busy) return;
    const ctl = new AbortController();
    request.current = ctl;
    setBusy(true);
    setMessage('');
    try {
      if (verify) await flush?.();
      await api('/auth/email/' + (verify ? 'verify' : 'start'), { method: 'POST', body: verify ? { email, code } : { email }, signal: ctl.signal });
      if (verify) window.location.assign('/start/opportunities');
      else { setCode(''); setStep('code'); setMessage('Check your email for a code. It expires in ten minutes.'); }
    } catch (error) {
      if (!ctl.signal.aborted) setMessage((error as Error).message);
    } finally { setBusy(false); }
  }
  if (step === 'closed') return <button className="btn-link" onClick={() => setStep('email')}>Use email instead</button>;
  return <form className="lp-email" onSubmit={e => { e.preventDefault(); void submit(step === 'code'); }}>
    <label className="ed2-field">Email<input autoFocus type="email" autoComplete="email" maxLength={254} required readOnly={step === 'code' || busy} value={email} onChange={e => setEmail(e.target.value)}/></label>
    {step === 'code' && <label className="ed2-field">Verification code<input autoFocus inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value)}/></label>}
    <p role="status">{message}</p>
    <button className="btn-primary" disabled={busy}>{step === 'email' ? 'Send code' : 'Verify code'}</button>
    {step === 'code' && <button className="btn-link" type="button" disabled={busy} onClick={() => submit(false)}>Resend code</button>}
    <button className="btn-link" type="button" disabled={busy} onClick={() => { setStep('closed'); setCode(''); setMessage(''); }}>Cancel</button>
  </form>;
}
