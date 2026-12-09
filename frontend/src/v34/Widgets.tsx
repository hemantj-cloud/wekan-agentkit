import { useEffect, useRef, type KeyboardEvent } from 'react';
import { SuccessMark } from './Craft';
import { ShieldCheck, X } from 'lucide-react';
import type { Chip, Widget } from '@agentkit/domain';

/* Widgets drawn inside the simulated assistant. They only render state and send actions; the desks decide what happens. */

type Run = (c: Chip) => void;

/** The record of an approval, once it is decided. The decision itself is shown only in the focused dialog. */
export function ConfirmInline({ w, spent, chosen }: { w: Extract<Widget, { type: 'confirm' }>; spent: boolean; chosen?: string }) {
  if (!spent) return null;
  const confirmed = chosen === w.confirm.label;
  const state = confirmed ? 'Approved' : chosen === w.cancel.label ? 'Rejected · nothing changed' : 'Superseded';
  return <div className={'sw sw-pending spent' + (confirmed ? ' confirmed' : '')}><strong>{confirmed ? <SuccessMark size={16}/> : null}{state}</strong><span>{w.lines.map(([, v]) => v).join(' · ')}</span></div>;
}

/**
 * The approval card for a consequential change: what changes, before and after, and who approves. Escape or Reject leaves
 * everything unchanged. In the sandbox the person playing the demo approves in the approver's place.
 */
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
      <button type="button" className="app-modal-x" aria-label="Reject" onClick={() => run(w.cancel)}><X size={16}/></button>
      <span className="app-modal-icon" aria-hidden="true"><ShieldCheck size={20}/></span>
      <h3 id="app-confirm-title">{w.title}</h3>
      <dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {w.approver && <p className="app-modal-approver"><strong>Approver</strong> {w.approver}</p>}
      <p className="app-modal-note">This changes only the sandbox. No real system, customer or carrier is contacted.</p>
      <div className="sw-actions"><button type="button" className="app-btn" ref={ok} onClick={() => run(w.confirm)}>{w.confirm.label}</button><button type="button" className="app-btn ghost" onClick={() => run(w.cancel)}>{w.cancel.label}</button></div>
    </div>
  </div>;
}

/** A finished change, drawn as a record. */
export function DoneCard({ w }: { w: Extract<Widget, { type: 'done' }> }) {
  return <div className="sw sw-done"><header><SuccessMark size={18}/><strong>{w.title}</strong></header><dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><small>{w.note}</small></div>;
}
