import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Workspace, WorkspaceDTO } from '@agentkit/domain';
import { getWorkspace, toData, type WorkspaceData } from '../api/workspace';
import { syncProject } from '../api/projects';

export type Sync = 'idle' | 'saving' | 'saved' | 'error';
type Ctx = {
  data: WorkspaceData | undefined; error: string; reload: () => Promise<void>;
  /** Replaces the local copy with the workspace a mutation returned. */
  accept: (dto: WorkspaceDTO) => void;
  /**
   * v34's `edit` for a project page: changes the local workspace at once, then sends the records that changed for the project's
   * client to the server (debounced), which validates them. A refused change shows `syncError` and reloads the stored workspace.
   */
  edit: (projectId: string, fn: (s: Workspace) => void) => void;
  /** Sends pending project edits now. */
  flush: () => Promise<void>;
  sync: Sync; syncError: string;
};
const WorkspaceCtx = createContext<Ctx | null>(null);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The records of one client that differ from the stored workspace. */
function changedFor(s: Workspace, base: Workspace, clientId: string) {
  const changed = <T extends { id: string }>(list: T[], before: T[]) => list.filter(x => !same(x, before.find(y => y.id === x.id)));
  const client = s.clients.find(c => c.id === clientId);
  return {
    projects: changed((s.projects ?? []).filter(p => p.clientId === clientId), base.projects ?? []),
    client: client && !same(client, base.clients.find(c => c.id === clientId)) ? client : undefined,
    work: changed(s.work.filter(w => w.clientId === clientId), base.work),
  };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WorkspaceData>();
  const [error, setError] = useState('');
  const [sync, setSync] = useState<Sync>('idle');
  const [syncError, setSyncError] = useState('');
  const seq = useRef(0);
  const latest = useRef<WorkspaceData>();
  const base = useRef<Workspace>();
  const pending = useRef<string | null>(null);
  const edits = useRef(0);
  const timer = useRef<number>();
  const chain = useRef<Promise<void>>(Promise.resolve());
  const put = useCallback((d: WorkspaceData) => { latest.current = d; setData(d); }, []);

  const reload = useCallback(async () => {
    const n = ++seq.current;
    setError('');
    try { const d = await getWorkspace(); if (n === seq.current) { base.current = d.state; put(d); } }
    catch (e) { if (n === seq.current) setError((e as Error).message); }
  }, [put]);
  const accept = useCallback((dto: WorkspaceDTO) => { seq.current++; const d = toData(dto); base.current = d.state; put(d); }, [put]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const run = async () => {
      const id = pending.current;
      const cur = latest.current, b = base.current;
      if (!id || !cur || !b) return;
      pending.current = null;
      const p = cur.state.projects?.find(x => x.id === id) ?? b.projects?.find(x => x.id === id);
      if (!p) return;
      const body = changedFor(cur.state, b, p.clientId);
      if (!body.projects.length && !body.client && !body.work.length) return;
      const at = edits.current;
      setSync('saving');
      try {
        const dto = await syncProject(id, body);
        setSyncError('');
        setSync('saved');
        // Edits made while this was on its way stay on screen; the next flush sends them against the new stored state.
        if (edits.current === at) accept(dto); else base.current = toData(dto).state;
      } catch (e) {
        setSync('error');
        setSyncError((e as Error).message);
        await reload();
      }
    };
    chain.current = chain.current.then(run, run);
    return chain.current;
  }, [accept, reload]);

  const edit = useCallback((projectId: string, fn: (s: Workspace) => void) => {
    const cur = latest.current;
    if (!cur) return;
    if (pending.current && pending.current !== projectId) flush();
    const next = structuredClone(cur.state);
    fn(next);
    edits.current++;
    pending.current = projectId;
    put({ ...cur, state: next });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 400);
  }, [flush, put]);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    const out = () => { if (pending.current) flush(); };
    addEventListener('pagehide', out);
    return () => removeEventListener('pagehide', out);
  }, [flush]);
  return <WorkspaceCtx.Provider value={{ data, error, reload, accept, edit, flush, sync, syncError }}>{children}</WorkspaceCtx.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceCtx);
  if (!ctx) throw new Error('useWorkspace outside WorkspaceProvider');
  return ctx;
}
