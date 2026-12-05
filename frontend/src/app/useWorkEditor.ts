import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutationDTO, Work } from '@agentkit/domain';
import { patchWork } from '../api/work';
import { useWorkspace } from './WorkspaceContext';

/**
 * Edits one solution with instant local feedback. Changes apply to a local copy first and are sent as one PATCH of the
 * founder-owned fields (config, estimate, stage); the server's reply replaces the copy once nothing newer is pending.
 * Server actions (tests, deploys) flush pending edits first, so they always run on what the founder sees.
 */
export function useWorkEditor(workId: string) {
  const { data, accept, reload } = useWorkspace();
  const server = data?.state.work.find(w => w.id === workId);
  const [local, setLocal] = useState<Work>();
  const [error, setError] = useState('');
  const latest = useRef<Work>();
  const dirty = useRef(false);
  /** Requests sent and not yet answered. Local edits stay authoritative until the last one returns. */
  const pending = useRef(0);
  /** Always the newest server copy: timers and in-flight callbacks must never build on an older render's snapshot. */
  const serverRef = useRef(server);
  serverRef.current = server;
  const timer = useRef<number>();
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  const settle = useCallback((dto: MutationDTO) => {
    accept(dto);
    serverRef.current = dto.workspace.work.find(w => w.id === workId) as Work | undefined;
    if (!dirty.current && pending.current === 0) { latest.current = undefined; setLocal(undefined); }
  }, [accept, workId]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const w = latest.current;
    if (!w || !dirty.current) return chain.current;
    dirty.current = false;
    const body = { config: w.config, estimate: w.estimate, stage: w.stage };
    pending.current++;
    chain.current = chain.current.catch(() => undefined).then(() => patchWork(workId, body))
      .then(dto => { pending.current--; settle(dto); })
      .catch(e => {
        pending.current--;
        setError((e as Error).message);
        if (!dirty.current && pending.current === 0) { latest.current = undefined; setLocal(undefined); }
        reload();
      });
    return chain.current;
  }, [workId, settle, reload]);

  const change = useCallback((fn: (w: Work) => void, immediate = false) => {
    const base = latest.current ?? serverRef.current;
    if (!base) return;
    const next = structuredClone(base);
    fn(next);
    next.updatedAt = new Date().toISOString();
    latest.current = next; dirty.current = true; setLocal(next); setError('');
    window.clearTimeout(timer.current);
    if (immediate) flush(); else timer.current = window.setTimeout(flush, 450);
  }, [flush]);

  const action = useCallback(async <T extends MutationDTO>(run: () => Promise<T>) => {
    await flush();
    await chain.current.catch(() => undefined);
    try { const dto = await run(); latest.current = undefined; setLocal(undefined); settle(dto); setError(''); return dto; }
    catch (e) { setError((e as Error).message); throw e; }
  }, [flush, settle]);

  useEffect(() => {
    const out = () => { flush(); };
    addEventListener('pagehide', out);
    return () => { removeEventListener('pagehide', out); out(); };
  }, [flush]);

  return { w: local ?? server, change, flush, action, error };
}
