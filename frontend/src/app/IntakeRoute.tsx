import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { allowedStage, draftStages, type DraftStage } from '@agentkit/domain';
import { Onboarding } from '../v34/Onboarding';
import { intakeApi, saveIntake } from '../api/clients';
import { Dialog } from '../screens/ui';
import { useServerDraft } from './useServerDraft';
import { SyncStatus } from './OnboardingRoute';
import { useWorkspace } from './WorkspaceContext';
import { useStatus } from './status';

const pathFor = (s: DraftStage) => s === 'client' ? '/clients/new' : '/clients/new/' + s;

/** Adding a client from the workspace: the onboarding journey and its components, on the workspace intake draft, with no sign-in step. */
export function IntakeRoute() {
  const { step } = useParams();
  const navigate = useNavigate();
  const status = useStatus();
  const { data, accept } = useWorkspace();
  const { draft, loadError, sync, load, flush, setDraft, replace } = useServerDraft(intakeApi);
  const [discard, setDiscard] = useState(false);
  const [fresh, setFresh] = useState(false);
  // Opening "Add client" after a finished intake starts a new one, as in the prototype.
  useEffect(() => {
    if (draft && !step && draft.stage === 'save' && !fresh) { setFresh(true); intakeApi.restartDraft().then(replace).catch(() => load(true)); }
  }, [draft?.stage, step]);

  if (loadError) return <main className="page narrow" id="main"><h1>We couldn’t load this client</h1><p className="lede">{loadError}</p><button className="btn-primary" onClick={() => load(true)}>Try again</button></main>;
  if (!draft || (!step && draft.stage === 'save')) return <main className="page-loading" id="main" aria-busy="true">Loading…</main>;

  if (step === 'why') return <Navigate to="/clients/new/opportunities" replace/>;
  const asked = step && draftStages.includes(step as DraftStage) ? step as DraftStage : undefined;
  if (step && !asked) return <Navigate to={pathFor(draft.stage)} replace/>;
  const wanted = asked ?? 'client';
  const stage = allowedStage(draft, wanted) ? wanted : (wanted === 'opportunities' || wanted === 'save') && allowedStage(draft, 'extra') ? 'extra' : allowedStage(draft, draft.stage) ? draft.stage : 'client';
  if (stage !== wanted) return <Navigate to={pathFor(stage)} replace/>;

  const go = (s: DraftStage, options?: { replace?: boolean }) => {
    setDraft(d => ({ ...d, stage: s }), true);
    navigate(pathFor(s), { replace: options?.replace });
  };
  async function save() {
    await flush();
    await intakeApi.whenSaved();
    const r = await saveIntake();
    accept(r);
    status(draft!.client.sample ? 'Nothing from the sample business was saved.' : draft!.client.name + ' saved to your clients.');
    navigate(r.redirect!, { replace: true });
  }
  return <>
    <Onboarding sync={sync} key="intake" variant="workspace" draft={draft} agency={data?.state.agency ?? {}} stage={stage} go={go} setDraft={setDraft} save={save} readSite={intakeApi.readSite} ai={intakeApi.ai} replace={replace}/>
    {(stage !== 'reading' || sync === 'error') && <SyncStatus sync={sync} retry={flush} onRestart={() => setDiscard(true)} canRestart={stage !== 'client' || Boolean(draft.client.name || draft.client.website)} restartLabel="Discard"/>}
    <Dialog open={discard} onClose={() => setDiscard(false)} title="Discard this client?">
      <p className="muted">What you entered for this client will be cleared. Your saved clients and solutions stay as they are.</p>
      <div className="actions"><button className="btn-primary" onClick={async () => {
        setDiscard(false);
        replace(await intakeApi.restartDraft());
        navigate('/clients/new', { replace: true });
      }}>Discard</button><button className="btn-ghost" autoFocus onClick={() => setDiscard(false)}>Keep going</button></div>
    </Dialog>
  </>;
}
