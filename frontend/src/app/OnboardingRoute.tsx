import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { allowedStage, draftStages, type DraftStage } from '@agentkit/domain';
import { Onboarding, type SaveDetails } from '../v34/Onboarding';
import { onboardingApi, restartDraft, saveOnboarding, whenSaved } from '../api/onboarding';
import { useServerDraft, type Sync } from './useServerDraft';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useStatus } from './status';
import { Dialog } from '../screens/ui';

const pathFor = (s: DraftStage) => s === 'client' ? '/' : '/start/' + s;
const signInErrors: Record<string, string> = {
  signin_failed: 'Google didn’t finish. Try again.',
  signin_cancelled: 'Cancelled at Google. Your work is still here.',
};

/** Loads the server-side draft, keeps a local copy for instant typing, and writes changes back. */
export function OnboardingRoute() {
  const { step } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { me, signIn, refresh } = useAuth();
  const status = useStatus();
  const { draft, loadError, sync, load, flush, setDraft, replace } = useServerDraft(onboardingApi);
  const [restart, setRestart] = useState(false);

  if (loadError) return <main className="page narrow" id="main"><h1>We couldn’t load your onboarding</h1><p className="lede">{loadError}</p><button className="btn-primary" onClick={() => load(true)}>Try again</button></main>;
  if (!draft) return <main className="page-loading" id="main" aria-busy="true">Loading…</main>;

  // Signed-in founders who already finished onboarding go back to the project page they were on, unless they started a new draft.
  if (!step && !params.has('new') && me?.workspace && draft.stage === 'client' && !draft.client.name && !draft.client.website) return <Navigate to="/resume" replace/>;

  // The Why page is now part of the idea page.
  if (step === 'why') return <Navigate to="/start/opportunities" replace/>;
  const asked = (step && draftStages.includes(step as DraftStage) ? step : step ? undefined : 'client') as DraftStage | undefined;
  const wanted = step === undefined ? 'client' : asked ?? draft.stage;
  const stage = allowedStage(draft, wanted) ? wanted : (wanted === 'opportunities' || wanted === 'save') && allowedStage(draft, 'extra') ? 'extra' : allowedStage(draft, draft.stage) ? draft.stage : 'client';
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
      status(draft?.client.sample ? 'Nothing from the sample client was saved.' : 'Saved in your workspace.');
      navigate(result.redirect, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) { await refresh(); throw new Error('Your Google session expired. Continue with Google again.'); }
      throw error;
    }
  }

  return <>
    <Onboarding sync={sync} key="onboarding" draft={draft} agency={{}} stage={stage} go={go} setDraft={setDraft}
      save={save} readSite={onboardingApi.readSite} ai={onboardingApi.ai} replace={replace}
      account={{
        signedIn: Boolean(me?.user), email: me?.user?.email, name: me?.user?.name,
        agency: me?.workspace?.name, owner: me?.workspace?.owner || me?.user?.name,
        flush,
        signIn: () => { flush().finally(() => signIn('/start/opportunities')); },
        logIn: () => { flush().finally(() => signIn(location.pathname)); },
        error: signInErrors[params.get('error') ?? ''],
      }}/>
    {(stage !== 'reading' || sync === 'error') && <SyncStatus sync={sync} retry={flush} onRestart={() => setRestart(true)} canRestart={stage !== 'client' || Boolean(draft.client.name || draft.client.website)}/>}
    <Dialog open={restart} onClose={() => setRestart(false)} title="Restart onboarding?">
      <p className="muted">Your onboarding progress will be cleared. Clients and solutions you already saved stay in your workspace.</p>
      <div className="actions"><button className="btn-primary" onClick={async () => {
        setRestart(false);
        const d = await restartDraft();
        replace(d);
        status('Onboarding restarted.');
        navigate('/', { replace: true });
      }}>Restart onboarding</button><button className="btn-ghost" autoFocus onClick={() => setRestart(false)}>Keep my progress</button></div>
    </Dialog>
  </>;
}

export function SyncStatus({ sync, retry, onRestart, canRestart, restartLabel = 'Restart' }: { sync: Sync; retry: () => void; onRestart: () => void; canRestart: boolean; restartLabel?: string }) {
  return <div className="sync-bar" aria-live="polite">
    {sync === 'saving' && <span className="save-state">Saving…</span>}
    {sync === 'saved' && <span className="save-state">Saved</span>}
    {sync === 'error' && <span className="save-state bad">Couldn’t save. <button onClick={retry}>Retry</button></span>}
    {canRestart && <button className="btn-link sm" onClick={onRestart}>{restartLabel}</button>}
  </div>;
}
