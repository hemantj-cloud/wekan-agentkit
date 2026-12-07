import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { createPortal } from 'react-dom';
import { hostOf, sameSiteClients, type Client } from '@agentkit/domain';

export function Field({ label, hint, children, error }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children(id)}
    {hint && !error && <small className="hint">{hint}</small>}
    {error && <small className="field-error" role="alert">{error}</small>}
  </div>;
}

export function Toggle({ checked, onChange, label, detail, disabled, locked }: { checked: boolean; onChange: (v: boolean) => void; label: string; detail?: ReactNode; disabled?: boolean; locked?: string }) {
  const id = useId();
  return <div className={'toggle-row' + (checked ? ' on' : '')}>
    <div className="toggle-text"><label htmlFor={id}>{label}</label>{detail && <small>{detail}</small>}</div>
    {locked ? <span className="locked">{locked}</span>
      : <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} className="switch" onClick={() => onChange(!checked)}><span/></button>}
  </div>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map(o => <button type="button" role="radio" aria-checked={o.value === value} key={o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}

export function Disclosure({ title, children, open, className = '' }: { title: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  return <details className={'disclosure ' + className} open={open}>
    <summary><ChevronDown size={16} aria-hidden="true"/>{title}</summary>
    <div className="disclosure-body">{children}</div>
  </details>;
}

export function Status({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'idle' | 'info'; children: ReactNode }) {
  return <span className={'status status-' + tone}><i aria-hidden="true"/>{children}</span>;
}

export function Money({ value, tone }: { value: string; tone?: 'pos' | 'neg' }) {
  return <span className={'money' + (tone ? ' ' + tone : '')}>{value}</span>;
}

export function Dialog({ open, onClose, title, children, labelledBy }: { open: boolean; onClose: () => void; title: string; children: ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return <dialog ref={ref} className="dialog" aria-labelledby={labelledBy ?? id} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current) onClose(); }}>
    {open && <div className="dialog-inner"><h2 id={labelledBy ?? id}>{title}</h2>{children}</div>}
  </dialog>;
}

export function useFlash(ms = 3200) {
  const [message, setMessage] = useState('');
  const timer = useRef<number>();
  useEffect(() => () => clearTimeout(timer.current), []);
  return [message, (text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(''), ms);
  }] as const;
}

/** "You already have 7-Eleven US on 7eleven.com": non-blocking, since a branch on the same website is a separate client (D15). */
export const sameSiteText = (names: string[], host: string) =>
  'You already have ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) + ' on ' + host + '.';

export function SameSiteHint({ clients, name, website }: { clients: Client[]; name: string; website: string }) {
  const others = name.trim() ? sameSiteClients({ clients }, { name, website }).map(c => c.name) : [];
  return <p className="hint same-site" aria-live="polite">{others.length ? sameSiteText(others, hostOf(website)) + ' This one is added as a separate client.' : ''}</p>;
}

export function Flash({ message }: { message: string }) {
  return <div className="flash" role="status" aria-live="polite">{message && <span><Check size={15}/>{message}</span>}</div>;
}

export function NumberInput({ value, onChange, id, min = 0, max = 1e9, step = 'any', prefix, suffix, label }: { value: number; onChange: (n: number) => void; id?: string; min?: number; max?: number; step?: string; prefix?: string; suffix?: string; label?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); }, [value]);
  return <span className="num-input">
    {prefix && <span className="affix">{prefix}</span>}
    <input id={id} aria-label={label} inputMode="decimal" value={text} onChange={e => {
      setText(e.target.value);
      const n = Number(e.target.value.replace(/[,$\s]/g, ''));
      if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    }} onBlur={() => setText(String(value))} step={step}/>
    {suffix && <span className="affix">{suffix}</span>}
  </span>;
}

export const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The persistent footer for guided steps, portalled so transformed ancestors can't capture it. Secondary actions first, the one primary action last. */
/** The floating next step. It steps aside over [data-avoid-dock] content, and while `inline` (the same action placed in the page) is on screen. */
export function Dock({ children, note, inline }: { children: ReactNode; note?: ReactNode; inline?: RefObject<HTMLElement> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const d = ref.current?.getBoundingClientRect();
      if (!d) return;
      const a = inline?.current?.getBoundingClientRect();
      const shown = Boolean(a && a.bottom > 0 && a.top < innerHeight);
      setTucked(shown || [...document.querySelectorAll('[data-avoid-dock]')].some(el => { const r = el.getBoundingClientRect(); return r.left < d.right && r.right > d.left && r.top < d.bottom && r.bottom > d.top; }));
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon);
    check();
    return () => { removeEventListener('scroll', soon); removeEventListener('resize', soon); cancelAnimationFrame(frame); };
  }, []);
  useEffect(() => { ref.current?.toggleAttribute('inert', tucked); }, [tucked]);
  return createPortal(<div ref={ref} className={'step-dock' + (tucked ? ' tucked' : '')} role="region" aria-label="Next step"><div className="step-dock-inner">{note && <span className="step-dock-note">{note}</span>}<span className="spacer"/>{children}</div></div>, document.body);
}

/** Renders into the top bar's slot, so a flow's progress shares the one header row. */
export function TopbarSlot({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById('topbar-slot')), []);
  return el ? createPortal(children, el) : null;
}

export function WeKanMark({ size = 26 }: { size?: number }) {
  return <svg className="mark" width={size} height={Math.round(size * 194 / 208)} viewBox="0 0 208 194" aria-hidden="true">
    <defs><linearGradient id="wk-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F37555"/><stop offset="1" stopColor="#EE2F58"/></linearGradient></defs>
    <path fill="url(#wk-g)" fillRule="evenodd" d="M176.969 45.8702L130.168 111.133L102.708 83.2962C101.085 81.6503 99.0375 80.6485 96.8492 80.3622C93.4609 79.7897 89.8608 81.0063 87.4608 83.7971L54.4953 122.368L43.7658 111.491C39.7421 107.412 33.2479 107.412 29.2948 111.491L28.0242 112.779C24.0005 116.858 24.0005 123.442 28.0242 127.449L46.2363 145.911C47.507 147.2 48.9893 148.058 50.5423 148.559C54.7071 151.064 60.1425 150.277 63.4602 146.412L96.0022 108.485L123.25 136.108C124.52 137.396 126.073 138.326 127.768 138.755C131.65 141.332 136.944 140.401 139.697 136.537L187.557 69.7713C190.028 78.4301 191.369 87.5898 191.369 97.0358C191.369 150.563 148.521 194 95.7198 194C42.9186 194 0 150.563 0 96.9642C0 43.3655 42.848 0 95.6492 0C129.956 0 160.098 18.391 176.969 45.8702Z"/>
    <path fill="#F26555" d="M195.321 54.958C201.91 54.958 207.25 49.5438 207.25 42.8643C207.25 36.1849 201.91 30.7706 195.321 30.7706C188.732 30.7706 183.391 36.1849 183.391 42.8643C183.391 49.5438 188.732 54.958 195.321 54.958Z"/>
  </svg>;
}
