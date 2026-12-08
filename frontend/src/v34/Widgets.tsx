import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { SuccessMark } from './Craft';
import { ArrowUpRight, Baby, BedDouble, CalendarCheck, CalendarX2, Check, CheckCircle2, Clock, HeartPulse, ListChecks, PencilLine, PhoneCall, ShieldCheck, UserRound, Users, X } from 'lucide-react';
import type { Chip, DemoContext, DemoState, Widget } from '@agentkit/domain';
import { insuranceProfile, parseEnquiryValues } from '@agentkit/domain';

/* Widgets drawn inside the simulated application. They only render state and send actions; the scripts decide what happens. */

type Run = (c: Chip) => void;
type Source = { title: string; excerpt: string; url?: string; checked?: string };

/** Small figures for cover categories. Shapes only, no faces or text. */
export function CoverArt({ kind }: { kind: string }) {
  const adult = (x: number, s = 1, tone = 'var(--art-a)') => <g transform={`translate(${x} ${40 - 30 * s}) scale(${s})`}><circle cx="9" cy="6" r="5.4" fill="var(--art-skin)"/><path d="M0 30v-8a9 9 0 0 1 18 0v8z" fill={tone}/></g>;
  const elder = (x: number, tone = 'var(--art-b)') => <g transform={`translate(${x} 11)`}><circle cx="9" cy="6" r="5.4" fill="var(--art-skin)"/><path d="M4 3.4a5.6 5.6 0 0 1 10 0" stroke="var(--art-hair)" strokeWidth="2.4" fill="none" strokeLinecap="round"/><path d="M0 29v-7a9 9 0 0 1 18 0v7z" fill={tone}/></g>;
  return <svg className="cover-art" viewBox="0 0 64 42" aria-hidden="true">
    <ellipse cx="32" cy="40" rx="27" ry="2.2" fill="var(--art-ground)"/>
    {kind === 'self' || kind === 'individual' ? adult(23) : null}
    {kind === 'family' ? <>{adult(9)}{adult(37, 1, 'var(--art-b)')}{adult(24, .62, 'var(--art-c)')}</> : null}
    {kind === 'parents' ? <>{elder(12)}{elder(34, 'var(--art-a)')}</> : null}
    {kind === 'senior' ? <>{elder(16)}{elder(32, 'var(--art-a)')}</> : null}
  </svg>;
}

/** The next calendar date for a weekday label such as "Tue", counted from today. Only for display in the sandbox. */
function dateOf(day: string) {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const want = names.indexOf(day);
  const d = new Date();
  if (want < 0) return undefined;
  d.setDate(d.getDate() + ((want - d.getDay() + 7) % 7 || 7));
  return { dow: day, date: d.getDate(), month: d.toLocaleString('en-GB', { month: 'short' }) };
}
const initials = (name: string) => name.split(/[ ,]/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');

/** Free times as a calendar: pick a day, then a time. Selecting a time asks for confirmation before anything is booked. */
export function Calendar({ w, spent, chosen, run }: { w: Extract<Widget, { type: 'slots' }>; spent: boolean; chosen?: string; run: Run }) {
  const days = [...new Set(w.slots.map(s => s.label.split(' ')[0]))];
  const picked = spent ? w.slots.find(s => chosen?.startsWith(s.label)) : undefined;
  const [day, setDay] = useState(picked?.label.split(' ')[0] ?? days[0]);
  const strip: string[] = [];
  for (let d = new Date(), i = 0; strip.length < 5 && i < 9; i++) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) strip.push(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]); }
  const [name, role] = (w.advisor ?? w.title.replace(/^.*· /, '')).split(', ');
  return <div className="sw sw-cal v28">
    <header className="sw-cal-head"><span className="sw-person" aria-hidden="true">{initials(name)}</span><div><strong>{name}</strong><small>{role ? role[0].toUpperCase() + role.slice(1) + ' · ' : ''}sample advisor</small></div><span className="sw-cal-mode"><PhoneCall size={13} aria-hidden="true"/>20 min · phone</span></header>
    <div className="sw-week" role="tablist" aria-label="Days">{strip.map(d => { const has = days.includes(d); const date = dateOf(d); return <button key={d} type="button" role="tab" aria-selected={day === d} disabled={!has} className={(day === d ? 'on' : '') + (has ? ' has' : '')} onClick={() => setDay(d)}><small>{d}</small><strong>{date?.date}</strong><i aria-hidden="true"/></button>; })}</div>
    <div className="sw-day" role="group" aria-label={'Times on ' + day}>{w.slots.filter(s => s.label.startsWith(day + ' ')).map(s =>
      <button key={s.action} type="button" disabled={spent} className={picked === s ? 'chosen' : ''} onClick={() => run({ label: s.label + ' · ' + s.detail, action: s.action })}><strong>{s.label.split(' ').slice(1).join(' ')}</strong><span>IST</span></button>)}</div>
    <small className="sw-cal-note">Sample calendar · times are illustrative</small>
  </div>;
}

/** The record of a decision, once it is made. The decision itself is shown only in the focused dialog. */
export function ConfirmInline({ w, spent, chosen }: { w: Extract<Widget, { type: 'confirm' }>; spent: boolean; chosen?: string }) {
  if (!spent) return null;
  const confirmed = chosen === w.confirm.label;
  const state = confirmed ? 'Confirmed' : chosen === w.cancel.label ? 'Not confirmed · nothing changed' : 'Superseded';
  return <div className={'sw sw-pending spent' + (confirmed ? ' confirmed' : '')}><strong>{confirmed ? <SuccessMark size={16}/> : null}{state}</strong><span>{w.lines.map(([, v]) => v).join(' · ')}</span></div>;
}

/** The decision dialog for a consequential sandbox action. Escape or Not now leaves everything unchanged. */
export function ConfirmModal({ w, run }: { w: Extract<Widget, { type: 'confirm' }>; run: Run }) {
  const ok = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { ok.current?.focus({ preventScroll: true }); }, []);
  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); run(w.cancel); return; }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLButtonElement>('button')];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
  }
  return <div className="app-modal-scrim" onKeyDown={keys}>
    <div className="app-modal sw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="app-confirm-title" ref={box}>
      <button type="button" className="app-modal-x" aria-label="Not now" onClick={() => run(w.cancel)}><X size={16}/></button>
      <span className="app-modal-icon" aria-hidden="true">{/cancel/i.test(w.title) ? <CalendarX2 size={20}/> : <CalendarCheck size={20}/>}</span>
      <h3 id="app-confirm-title">{w.title}</h3>
      <dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="app-modal-note">This changes only the sandbox. No real calendar or person is contacted.</p>
      <div className="sw-actions"><button type="button" className="app-btn" ref={ok} onClick={() => run(w.confirm)}>{w.confirm.label}</button><button type="button" className="app-btn ghost" onClick={() => run(w.cancel)}>{w.cancel.label}</button></div>
    </div>
  </div>;
}

/** A finished action. A booked consultation is drawn as an appointment; anything else as a record. */
export function DoneCard({ w }: { w: Extract<Widget, { type: 'done' }> }) {
  const line = (k: string) => w.lines.find(([key]) => key === k)?.[1];
  const when = line('Consultation') ?? line('When');
  const cancelled = /cancel/i.test(w.title);
  if (when && !cancelled) {
    const [day, time] = when.split(' · ')[0].split(' ');
    const date = dateOf(day);
    const rest = w.lines.filter(([k]) => !['Consultation', 'When', 'Advisor', 'With'].includes(k));
    return <div className="sw sw-ticket">
      <div className="sw-ticket-date" aria-hidden="true"><small>{date?.dow ?? day}</small><strong>{date?.date ?? ''}</strong><small>{date?.month ?? ''}</small></div>
      <div className="sw-ticket-main">
        <header><SuccessMark size={20}/><strong>{w.title}</strong></header>
        <p className="sw-ticket-when">{[time + (when.includes('IST') ? ' IST' : ''), ...when.split(' · ').slice(1).filter(p => p !== 'IST')].join(' · ')}</p>
        <p className="sw-ticket-who"><span className="sw-person sm" aria-hidden="true">{initials(line('Advisor') ?? line('With') ?? '?')}</span>{line('Advisor') ?? line('With')}</p>
        {rest.length > 0 && <details className="sw-ticket-more"><summary>What the {line('Advisor') ? 'advisor' : 'team'} will see</summary><dl>{rest.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details>}
        <small className="sw-ticket-note">{w.note}</small>
      </div>
    </div>;
  }
  return <div className={'sw sw-done' + (cancelled ? ' cancelled' : '')}><header>{cancelled ? <CalendarX2 size={16} aria-hidden="true"/> : <SuccessMark size={18}/>}<strong>{w.title}</strong></header><dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><small>{w.note}</small></div>;
}

function SourceLine({ sources, onOpen }: { sources: Source[]; onOpen?: () => void }) {
  return <footer className="sw-srcline"><span>Sources</span>{sources.map((s, i) => <a key={s.title} href={s.url} target="_blank" rel="noreferrer" title={s.excerpt}><b>{i + 1}</b>{s.title.replace(/^Star Health · /, '')}<ArrowUpRight size={11} aria-hidden="true"/></a>)}{onOpen && <button type="button" onClick={onOpen}>What the sources say</button>}</footer>;
}

/** Cover categories as selectable cards. Choosing one records a preference for the advisor; it is never a recommendation. */
export function OptionCards({ w, spent, chosen, run }: { w: Extract<Widget, { type: 'options' }>; spent: boolean; chosen?: string; run: Run }) {
  const picked = w.options.find(o => chosen?.toLowerCase().includes(o.title.toLowerCase()))?.id ?? w.chosen;
  return <div className="sw sw-options">
    <div className="sw-option-grid">{w.options.map(o => <article key={o.id} className={'sw-option' + (o.fit ? ' fit' : '') + (picked === o.id ? ' picked' : '')}>
      <CoverArt kind={o.art}/>
      <h4>{o.title}</h4>
      {o.fit && <span className="sw-fit">{o.fit}</span>}
      <ul>{o.points.map(p => <li key={p}><Check size={13} aria-hidden="true"/>{p}</li>)}</ul>
      <button type="button" className={'app-btn ' + (picked === o.id ? '' : 'ghost')} disabled={spent || picked === o.id} aria-pressed={picked === o.id} onClick={() => run({ label: 'I’m interested in ' + o.title.toLowerCase(), action: o.action.action })}>{picked === o.id ? <><Check size={14} aria-hidden="true"/> Your preference</> : 'I’m interested in this'}</button>
    </article>)}</div>
    <p className="sw-option-note">{w.note}</p>
    <SourceLine sources={w.sources}/>
  </div>;
}

const policyIcons: Record<string, typeof Clock> = { clock: Clock, heart: HeartPulse, list: ListChecks, baby: Baby, users: Users, shield: ShieldCheck, bed: BedDouble };

/** Grounded policy information. The points that relate to what the customer said are marked; the caveat is always shown. */
export function PolicyCard({ w, children }: { w: Extract<Widget, { type: 'policy' }>; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="sw sw-policy">
    <header><ShieldCheck size={16} aria-hidden="true"/><strong>{w.title}</strong><small>Public guidance</small></header>
    <ul>{w.points.map(p => { const Icon = policyIcons[p.icon] ?? ListChecks; return <li key={p.label} className={p.you ? 'you' : ''}><span className="sw-policy-icon" aria-hidden="true"><Icon size={15}/></span><div><strong>{p.label}{p.you && <em>Relates to you</em>}</strong><span>{p.detail}</span></div></li>; })}</ul>
    <p className="sw-caveat">{w.caveat}</p>
    <SourceLine sources={w.sources} onOpen={() => setOpen(true)}/>
    {open && <SourceSheet sources={w.sources} onClose={() => setOpen(false)}/>}
    {children}
  </div>;
}

function SourceSheet({ sources, onClose }: { sources: Source[]; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { const back = document.activeElement as HTMLElement | null; close.current?.focus({ preventScroll: true }); return () => back?.focus?.({ preventScroll: true }); }, []);
  return <div className="app-modal-scrim" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="app-modal sw-sources-sheet" role="dialog" aria-modal="true" aria-labelledby="app-sources-title">
      <button type="button" className="app-modal-x" aria-label="Close" ref={close} onClick={onClose}><X size={16}/></button>
      <h3 id="app-sources-title">What the sources say</h3>
      <ol>{sources.map((s, i) => <li key={s.title}><b aria-hidden="true">{i + 1}</b><div><strong>{s.title}</strong><p>{s.excerpt}</p>{s.url && <a href={s.url} target="_blank" rel="noreferrer">Open the public page <ArrowUpRight size={12} aria-hidden="true"/></a>}{s.checked && <small>Checked {s.checked}. A summary of public guidance, not policy wording.</small>}</div></li>)}</ol>
    </div>
  </div>;
}

/** The customer's enquiry as the advisor will receive it. While the form is being answered it shows the choices as a draft;
 *  only what was sent is the enquiry, and only that counts towards completion. */
export function ProfilePanel({ ctx, memory, draft, run, onClose }: { ctx: DemoContext; memory: DemoState['memory']; draft?: Record<string, string>; run: Run; onClose?: () => void }) {
  const f = parseEnquiryValues(String(memory.enquiry || ''));
  const sent = f.cover ? insuranceProfile(f) : [];
  const chosen = draft ? insuranceProfile(draft).filter(([, v]) => !v.startsWith('Not specified')) : [];
  const drafting = chosen.length > 0 && JSON.stringify(chosen) !== JSON.stringify(sent.filter(([, v]) => !v.startsWith('Not specified')));
  const rows = drafting ? chosen : sent;
  const prev = useRef<Record<string, string>>({});
  const changed = new Set(rows.filter(([k, v]) => prev.current[k] !== undefined && prev.current[k] !== v).map(([k]) => k));
  useEffect(() => { prev.current = Object.fromEntries(rows); });
  const booked = memory.bookingStatus === 'booked' && memory.booking ? JSON.parse(String(memory.booking)) as [string, string][] : undefined;
  const at = booked?.find(([k]) => k === 'Consultation')?.[1].split(' · ')[0];
  const who = booked?.find(([k]) => k === 'Advisor')?.[1];
  const date = at ? dateOf(at.split(' ')[0]) : undefined;
  const pending = Object.keys(memory).some(k => k.startsWith('pending:'));
  return <aside className="pp" aria-label="Your enquiry">
    <header><span className="pp-avatar" aria-hidden="true"><UserRound size={16}/></span><div><strong>Your enquiry</strong><small>{drafting ? 'Draft · not sent yet' : booked ? 'Consultation booked' : f.cover ? String(memory.score || 'In progress') : 'Fills in as you go'}</small></div>{onClose && <button type="button" className="pp-x" aria-label="Close your enquiry" onClick={onClose}><X size={15}/></button>}</header>
    {rows.length ? <dl className={'pp-rows' + (drafting ? ' draft' : '')}>{rows.map(([k, v]) => <div key={k} className={changed.has(k) ? 'changed' : ''}><dt>{k}</dt><dd key={v}>{v}</dd></div>)}</dl>
      : <p className="pp-empty">Who needs cover, the amount and your city appear here as you choose them. Nothing about your health is asked.</p>}
    {sent.length > 0 && !drafting && <button type="button" className="pp-link" disabled={pending} onClick={() => run({ label: 'Edit my requirements', action: 'ins:edit' })}><PencilLine size={13} aria-hidden="true"/> Edit requirements</button>}
    <section className={'pp-appt' + (booked ? ' booked' : memory.bookingStatus === 'cancelled' ? ' cancelled' : '')}>
      <small>Appointment</small>
      {booked ? <>
        <div className="pp-appt-row"><span className="pp-date" aria-hidden="true"><small>{date?.dow}</small><strong>{date?.date}</strong></span><div><strong>{at?.split(' ')[1]} IST · phone</strong><span>{who}</span></div></div>
        <div className="pp-actions"><button type="button" disabled={pending} onClick={() => run({ label: 'Change my appointment', action: 'ins:reschedule' })}>Change</button><button type="button" disabled={pending} onClick={() => run({ label: 'Cancel my appointment', action: 'ins:cancel-booking' })}>Cancel</button></div>
      </> : memory.bookingStatus === 'cancelled' ? <p>Cancelled. Your requirements are kept.</p> : <p>{f.cover ? 'None yet.' : 'None yet. You can arrange a call once your requirements are in.'}</p>}
    </section>
    <p className="pp-foot">{ctx.client.name} · sandbox session only</p>
  </aside>;
}
