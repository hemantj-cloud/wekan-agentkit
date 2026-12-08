import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Armchair, ArrowRight, CalendarCheck, Check, HeartHandshake, Minus, Plus, User, Users } from 'lucide-react';
import { enquiryAction, enquiryForm, type DemoContext, type EnquiryField } from '@agentkit/domain';
import { CoverArt } from './Widgets';
type Run = (input: { action?: string; text?: string; label?: string }) => void;

const coverIcons: Record<string, typeof User> = { self: User, family: Users, parents: HeartHandshake, senior: Armchair };

export function summaryOf(fields: EnquiryField[], values: Record<string, string>) {
  return fields.filter(f => !f.when || f.when.in.includes(values[f.when.field])).map(f => {
    const v = values[f.id] ?? '';
    if (f.type === 'stepper') return v + ' people';
    const labels = v.split(',').filter(Boolean).map(x => f.options.find(o => o.value === x)?.label ?? x);
    return labels.join(', ');
  }).filter(Boolean).join(' · ');
}

/** The lead desk's structured enquiry: the questions come from the script, chosen for the kind of business. */
/** `onDraft` receives the choices as they are made, so the enquiry panel can show a draft. Only sending changes the sandbox state. */
export function EnquiryCard({ ctx, run, initial, disabled, onDraft }: { ctx: DemoContext; run: Run; initial?: Record<string, string>; disabled?: boolean; onDraft?: (values: Record<string, string>) => void }) {
  const fields = useMemo(() => enquiryForm(ctx), [ctx]);
  // A new enquiry starts empty: nothing is chosen for the customer. Only a counter starts at its minimum. Updates start from what was said.
  const [values, setValues] = useState<Record<string, string>>(() => initial ? { ...Object.fromEntries(fields.map(f => [f.id, f.value])), ...initial }
    : Object.fromEntries(fields.map(f => [f.id, f.type === 'stepper' ? String(f.min ?? 1) : ''])));
  const set = (id: string, v: string) => setValues(cur => ({ ...cur, [id]: v }));
  useEffect(() => { if (!disabled) onDraft?.(values); }, [values, disabled]);
  const shown = fields.filter(f => !f.when || f.when.in.includes(values[f.when.field]));
  const open = shown.filter(f => f.type !== 'multi' && !values[f.id]);
  function send(e: FormEvent) { e.preventDefault(); if (open.length) return; run({ action: enquiryAction(values), label: summaryOf(fields, values) }); }
  return <form className={'sw sw-enquiry' + (disabled ? ' sent' : '')} onSubmit={send} aria-label="Enquiry"><fieldset className="sw-enquiry-fields" disabled={disabled}>
    <header><strong>{ctx.client.kind === 'insurance' ? 'Find the right cover' : 'Tell us what you need'}</strong>{disabled ? <span className="sw-sent-stamp"><Check size={12} aria-hidden="true"/> Sent</span> : <small>{initial ? 'Update your requirements' : 'A few details to get started'}</small>}</header>
    {shown.map(f => <fieldset key={f.id} className={'sw-field t-' + f.type}><legend>{f.label}</legend>
      {f.type === 'tiles' && <div className="sw-tiles" role="radiogroup" aria-label={f.label}>{f.options.map(o => { const Icon = coverIcons[o.value] ?? CalendarCheck; const on = values[f.id] === o.value; return <button key={o.value} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => set(f.id, o.value)}>{ctx.client.kind === 'insurance' && coverIcons[o.value] ? <CoverArt kind={o.value}/> : <Icon size={17} aria-hidden="true"/>}<span>{o.label}</span>{o.detail && <small>{o.detail}</small>}</button>; })}</div>}
      {f.type === 'chips' && <div className="sw-chips" role="radiogroup" aria-label={f.label}>{f.options.map(o => <button key={o.value} type="button" role="radio" aria-checked={values[f.id] === o.value} className={values[f.id] === o.value ? 'on' : ''} onClick={() => set(f.id, o.value)}>{o.label}</button>)}</div>}
      {f.type === 'multi' && <div className="sw-chips">{f.options.map(o => { const list = values[f.id].split(',').filter(Boolean); const on = list.includes(o.value); return <button key={o.value} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => set(f.id, (on ? list.filter(v => v !== o.value) : [...list, o.value]).join(','))}>{on && <Check size={12} aria-hidden="true"/>}{o.label}</button>; })}</div>}
      {f.type === 'stepper' && <div className="sw-stepper"><button type="button" aria-label="Fewer people" disabled={Number(values[f.id]) <= (f.min ?? 1)} onClick={() => set(f.id, String(Number(values[f.id]) - 1))}><Minus size={14}/></button><output aria-live="polite">{values[f.id]}</output><button type="button" aria-label="More people" disabled={Number(values[f.id]) >= (f.max ?? 9)} onClick={() => set(f.id, String(Number(values[f.id]) + 1))}><Plus size={14}/></button></div>}
      {f.type === 'select' && <select value={values[f.id]} aria-label={f.label} onChange={e => set(f.id, e.target.value)}>{!values[f.id] && <option value="" disabled>Choose</option>}{f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
    </fieldset>)}
    <button className="app-btn wide" disabled={open.length > 0} aria-describedby={open.length ? 'enq-open' : undefined}>{initial ? 'Update enquiry' : 'Send enquiry'} <ArrowRight size={15} aria-hidden="true"/></button>
    {open.length > 0 && <small className="sw-enquiry-open" id="enq-open">Still needed: {open.map(f => f.label.replace(/\?$/, '').toLowerCase()).join(', ')}</small>}</fieldset>
  </form>;
}

