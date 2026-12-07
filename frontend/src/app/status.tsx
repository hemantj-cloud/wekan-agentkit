import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

const Ctx = createContext<(message: string) => void>(() => {});
export const useStatus = () => useContext(Ctx);

export const STATUS_MS = 7000;

/**
 * One dismissible status line under the top bar. Hides itself after 7 seconds, but not while the pointer is over it
 * or focus is inside it (WCAG 2.2.1), and the countdown restarts when it's released.
 */
export function StatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState('');
  const [held, setHeld] = useState({ hover: false, focus: false });
  const paused = held.hover || held.focus;
  useEffect(() => {
    if (!status || paused) return;
    const id = window.setTimeout(() => setStatus(''), STATUS_MS);
    return () => clearTimeout(id);
  }, [status, paused]);
  useEffect(() => { if (!status) setHeld({ hover: false, focus: false }); }, [status]);
  return <Ctx.Provider value={setStatus}>
    {status && <p className="banner" role="status"
      onMouseEnter={() => setHeld(h => ({ ...h, hover: true }))} onMouseLeave={() => setHeld(h => ({ ...h, hover: false }))}
      onFocus={() => setHeld(h => ({ ...h, focus: true }))} onBlur={() => setHeld(h => ({ ...h, focus: false }))}>
      {status}<button className="icon-btn" aria-label="Dismiss" onClick={() => setStatus('')}><X size={15}/></button></p>}
    {children}
  </Ctx.Provider>;
}
