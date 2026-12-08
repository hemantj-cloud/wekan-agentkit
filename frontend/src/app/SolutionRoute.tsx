import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { workStageFor, stages, templateById, type Stage } from '@agentkit/domain';
import { useWorkspace } from './WorkspaceContext';
import { useWorkEditor } from './useWorkEditor';
import { useStatus } from './status';
import { deleteWork } from '../api/work';
import { Solution, stageSlug } from '../screens/Solution';
import { laterStages } from '../screens/SolutionLater';
import { NotFoundPage } from '../screens/workspace/parts';

const fromSlug = (slug?: string): Stage | undefined => slug === 'economics' ? 'earnings' : stages.includes(slug as Stage) && slug !== 'earnings' ? slug as Stage : undefined;

/** `/solutions/:workId/:stage`: loads the solution from the workspace and edits it through the API. */
export function SolutionRoute() {
  const { workId = '', stage: slug } = useParams();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const status = useStatus();
  const { data } = useWorkspace();
  const { w, change, action, error } = useWorkEditor(workId);
  const t = w && templateById(w.templateId);
  const client = w && data?.state.clients.find(c => c.id === w.clientId);
  if (!w || !t || !client) return <NotFoundPage title="Solution not found" back="/clients" backLabel="Clients"/>;
  const stage = fromSlug(slug);
  if (!stage) return <Navigate to={'/solutions/' + w.id + '/' + stageSlug(workStageFor(w)) + (query.toString() ? '?' + query : '')} replace/>;
  async function remove() {
    try {
      const r = await action(() => deleteWork(w!.id));
      status(t!.name + ' removed from ' + client!.name + '.');
      navigate(r.redirect!, { replace: true });
    } catch { /* error shown below */ }
  }
  return <>
    {error && <p className="banner" role="alert">{error}</p>}
    <Solution key={w.id} w={w} t={t} client={client} state={data!.state} stage={stage} change={change} action={action} remove={remove}
      welcome={query.has('welcome')} focus={query.get('focus') ?? undefined} later={laterStages}/>
  </>;
}
