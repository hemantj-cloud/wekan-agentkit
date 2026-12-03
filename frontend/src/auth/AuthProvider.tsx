import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '@agentkit/domain';
import { api } from '../api/client';

type Auth = { me: Me | undefined; loading: boolean; refresh: () => Promise<Me>; signIn: (returnTo: string) => void; logout: () => Promise<void> };
const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>();
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const m = await api<Me>('/auth/me'); setMe(m); return m; }
    catch { const m: Me = { user: null, workspace: null, openDraft: null }; setMe(m); return m; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const signIn = (returnTo: string) => { location.assign('/api/auth/google/start?returnTo=' + encodeURIComponent(returnTo)); };
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); await refresh(); };
  return <Ctx.Provider value={{ me, loading, refresh, signIn, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
