import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkspaceDTO } from '@agentkit/domain';
import { getWorkspace, toData, type WorkspaceData } from '../api/workspace';

type Ctx = {
  data: WorkspaceData | undefined; error: string; reload: () => Promise<void>;
  /** Replaces the local copy with the workspace a mutation returned. */
  accept: (dto: WorkspaceDTO) => void;
};
const WorkspaceCtx = createContext<Ctx | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WorkspaceData>();
  const [error, setError] = useState('');
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    setError('');
    try { const d = await getWorkspace(); if (n === seq.current) setData(d); }
    catch (e) { if (n === seq.current) setError((e as Error).message); }
  }, []);
  const accept = useCallback((dto: WorkspaceDTO) => { seq.current++; setData(toData(dto)); }, []);
  useEffect(() => { reload(); }, [reload]);
  return <WorkspaceCtx.Provider value={{ data, error, reload, accept }}>{children}</WorkspaceCtx.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceCtx);
  if (!ctx) throw new Error('useWorkspace outside WorkspaceProvider');
  return ctx;
}
