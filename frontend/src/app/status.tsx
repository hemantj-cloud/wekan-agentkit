import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

const Ctx = createContext<(message: string) => void>(() => {});
export const useStatus = () => useContext(Ctx);

/** One dismissible status line under the top bar. Hides itself after 7 seconds. */
export function StatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!status) return;
    const id = window.setTimeout(() => setStatus(''), 7000);
    return () => clearTimeout(id);
  }, [status]);
  return <Ctx.Provider value={setStatus}>
    {status && <p className="banner" role="status">{status}<button className="icon-btn" aria-label="Dismiss" onClick={() => setStatus('')}><X size={15}/></button></p>}
    {children}
  </Ctx.Provider>;
}
