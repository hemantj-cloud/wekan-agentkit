import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { stageAt, stages, type Stage } from '@agentkit/domain';
import { useWorkspace } from './WorkspaceContext';
import { NotFoundPage } from '../screens/workspace/parts';

const fromSlug = (slug?: string): Stage | undefined => slug === 'economics' ? 'earnings' : stages.includes(slug as Stage) ? slug as Stage : undefined;

/**
 * `/solutions/:workId/:stage` from before projects (M38): opens the same step in the solution's project, e.g.
 * `/solutions/w1/deploy` → `/projects/p1/deliver/deploy`. Links and bookmarks keep working.
 */
export function SolutionRoute() {
  const { workId = '', stage: slug } = useParams();
  const [query] = useSearchParams();
  const { data } = useWorkspace();
  const state = data!.state;
  const w = state.work.find(x => x.id === workId);
  const p = w && state.projects?.find(x => x.id === w.projectId || x.componentIds.includes(w.id));
  if (!w || !p) return <NotFoundPage title="We couldn’t find that solution" back="/projects" backLabel="Back to projects"/>;
  const stage = fromSlug(slug);
  const at = stage ? stageAt(stage) : { phase: p.phase, step: p.step ?? '' };
  const q = new URLSearchParams(query);
  if (p.componentIds.length > 1) q.set('c', w.id);
  const search = q.toString();
  return <Navigate to={'/projects/' + p.id + '/' + at.phase + (at.step ? '/' + at.step : '') + (search ? '?' + search : '')} replace/>;
}
