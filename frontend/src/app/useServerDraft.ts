import { useCallback, useEffect, useRef, useState } from 'react';
import { blankDraft, type Draft } from '@agentkit/domain';
import { ApiError } from '../api/client';
import type { DraftApi } from '../api/drafts';

export type Sync = 'idle' | 'saving' | 'saved' | 'error';

/** Loads a server-side draft, keeps a local copy for instant typing, and writes changes back (debounced, or immediately). */
export function useServerDraft(source: DraftApi) {
  const [draft, setLocal] = useState<Draft>();
  const [loadError, setLoadError] = useState('');
  const [sync, setSync] = useState<Sync>('idle');
  const latest = useRef<Draft>();
  const syncedActive = useRef(0);
  const timer = useRef<number>();

  const loads = useRef(0);
  const replace = useCallback((d: Draft) => { latest.current = d; syncedActive.current = d.activeMs; setLocal(d); }, []);
  const load = useCallback((force = false) => {
    setLoadError('');
    const n = ++loads.current;
    source.getDraft().then(d => {
      // Ignore a stale response once the founder has started typing or a newer load began.
      if (n !== loads.current || (!force && latest.current && latest.current.updatedAt > d.updatedAt)) return;
      replace(d);
    }).catch(e => setLoadError((e as Error).message));
  }, [source, replace]);
  useEffect(() => { if (!latest.current) load(); }, [load]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const d = latest.current;
    if (!d) return Promise.resolve();
    const delta = d.activeMs - syncedActive.current;
    const sentActive = d.activeMs;
    setSync('saving');
    return source.putDraft(d, delta).then(server => {
      syncedActive.current = server.activeMs;
      const cur = latest.current ?? server;
      const next = { ...cur, activeMs: server.activeMs + (cur.activeMs - sentActive), client: { ...cur.client, site: cur.client.website === server.client.website ? server.client.site ?? cur.client.site : cur.client.site } };
      latest.current = next;
      setLocal(next);
      setSync('saved');
    }).catch(error => {
      setSync('error');
      if (error instanceof ApiError && error.code === 'STAGE_NOT_ALLOWED') load(true);
    });
  }, [load, source]);

  const setDraft = useCallback((fn: (d: Draft) => Draft, immediate = false) => {
    // Computed eagerly so a following flush (e.g. before reading the homepage) sends the newest draft.
    const next = fn(latest.current ?? blankDraft());
    latest.current = next;
    setLocal(next);
    window.clearTimeout(timer.current);
    if (immediate) flush(); else timer.current = window.setTimeout(flush, 500);
  }, [flush]);

  useEffect(() => {
    const out = () => { if (latest.current) flush(); };
    addEventListener('pagehide', out);
    return () => removeEventListener('pagehide', out);
  }, [flush]);

  return { draft, loadError, sync, load, flush, setDraft, replace };
}
