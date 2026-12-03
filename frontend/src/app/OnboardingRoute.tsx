import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { allowedStage, blankDraft, draftStages, type Draft, type DraftStage } from '@agentkit/domain';
import { Onboarding, type SaveDetails } from '../screens/Onboarding';
import { getDraft, putDraft, restartDraft, saveOnboarding, whenSaved } from '../api/onboarding';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useStatus } from './status';
import { Dialog } from '../screens/ui';

const pathFor = (s: DraftStage) => s === 'client' ? '/' : '/start/' + s;
const signInErrors: Record<string, string> = {
  signin_failed: 'Google sign-in didn’t complete. Try again.',
  signin_cancelled: 'Sign-in was cancelled. Your work is still here.',
};

type Sync = 'idle' | 'saving' | 'saved' | 'error';

/** Loads the server-side draft, keeps a local copy for instant typing, and writes changes back. */
export function OnboardingRoute() {
  const { step } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { me, signIn, refresh } = useAuth();
  const status = useStatus();
  const [draft, setLocal] = useState<Draft>();
  const [loadError, setLoadError] = useState('');
  const [sync, setSync] = useState<Sync>('idle');
  const [restart, setRestart] = useState(false);
  const latest = useRef<Draft>();
  const syncedActive = useRef(0);
  const timer = useRef<number>();

  const loads = useRef(0);
  const load = useCallback((force = false) => {
    setLoadError('');
    const n = ++loads.current;
    getDraft().then(d => {
      // Ignore a stale response once the founder has started typing or a newer load began.
      if (n !== loads.current || (!force && latest.current && latest.current.updatedAt > d.updatedAt)) return;
      latest.current = d; syncedActive.current = d.activeMs; setLocal(d);
    }).catch(e => setLoadError((e as Error).message));
  }, []);
  useEffect(() => { if (!latest.current) load(); }, [load]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const d = latest.current;
    if (!d) return Promise.resolve();
    const delta = d.activeMs - syncedActive.current;
    const sentActive = d.activeMs;
    setSync('saving');
    return putDraft(d, delta).then(server => {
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
  }, [load]);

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

  if (loadError) return <main className="page narrow" id="main"><h1>We couldn’t load your onboarding</h1><p className="lede">{loadError}</p><button className="btn-primary" onClick={() => load(true)}>Try again</button></main>;
  if (!draft) return <main className="page-loading" id="main" aria-busy="true">Loading…</main>;

  // Signed-in founders who already finished onboarding go to their workspace unless they started a new draft.
  if (!step && !params.has('new') && me?.workspace && draft.stage === 'client' && !draft.client.name && !draft.client.website) return <Navigate to="/home" replace/>;

  const asked = (step && draftStages.includes(step as DraftStage) ? step : step ? undefined : 'client') as DraftStage | undefined;
  const wanted = step === undefined ? 'client' : asked ?? draft.stage;
  const stage = allowedStage(draft, wanted) ? wanted : allowedStage(draft, draft.stage) ? draft.stage : 'client';
  if (step === 'start' || (step && !asked)) return <Navigate to={pathFor(stage)} replace/>;
  if (stage !== wanted) return <Navigate to={pathFor(stage)} replace/>;

  const go = (s: DraftStage, options?: { replace?: boolean }) => {
    setDraft(d => ({ ...d, stage: s }), true);
    navigate(pathFor(s), { replace: options?.replace });
  };

  async function save(details: SaveDetails) {
    await flush();
    await whenSaved();
    try {
      const result = await saveOnboarding({ agencyName: details.agency, ownerName: details.owner });
      await refresh();
      status('Workspace created. ' + (me?.user?.email ? 'Signed in as ' + me.user.email + '.' : ''));
      navigate(result.redirect, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) { await refresh(); throw new Error('Your sign-in expired. Continue with Google again.'); }
      throw error;
    }
  }

  return <>
    <Onboarding key="onboarding" draft={draft} agency={{}} stage={stage} go={go}
      setDraft={fn => setDraft(fn)}
      save={save}
      account={{
        signedIn: Boolean(me?.user), email: me?.user?.email, name: me?.user?.name,
        agency: me?.workspace?.name, owner: me?.workspace?.owner || me?.user?.name,
        signIn: () => { flush().finally(() => signIn('/start/save')); },
        error: signInErrors[params.get('error') ?? ''],
      }}/>
    <SyncStatus sync={sync} retry={flush} onRestart={() => setRestart(true)} canRestart={stage !== 'client' || Boolean(draft.client.name || draft.client.website)}/>
    <Dialog open={restart} onClose={() => setRestart(false)} title="Restart onboarding?">
      <p className="muted">Your onboarding progress will be cleared. Clients and solutions you already saved stay in your workspace.</p>
      <div className="actions"><button className="btn-primary" onClick={async () => {
        setRestart(false);
        const d = await restartDraft();
        latest.current = d; syncedActive.current = d.activeMs; setLocal(d);
        status('Onboarding restarted.');
        navigate('/', { replace: true });
      }}>Restart onboarding</button><button className="btn-ghost" autoFocus onClick={() => setRestart(false)}>Keep my progress</button></div>
    </Dialog>
  </>;
}

function SyncStatus({ sync, retry, onRestart, canRestart }: { sync: Sync; retry: () => void; onRestart: () => void; canRestart: boolean }) {
  return <div className="sync-bar" aria-live="polite">
    {sync === 'saving' && <span className="save-state">Saving…</span>}
    {sync === 'saved' && <span className="save-state">Saved</span>}
    {sync === 'error' && <span className="save-state bad">Couldn’t save. <button onClick={retry}>Retry</button></span>}
    {canRestart && <button className="btn-link sm" onClick={onRestart}>Restart</button>}
  </div>;
}
