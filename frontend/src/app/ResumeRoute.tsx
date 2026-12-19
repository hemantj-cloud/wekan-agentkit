import { Navigate } from 'react-router-dom';
import { lastProject, resumeRoute } from '@agentkit/domain';
import { useWorkspace } from './WorkspaceContext';

/** `/resume`: the workspace root for a returning owner. Opens the project page they were on last, or Home when there is none. */
export function ResumeRoute() {
  const { data } = useWorkspace();
  const p = data && lastProject(data.state);
  return <Navigate to={p ? '/projects/' + p.id + '/' + resumeRoute(p) : '/home'} replace/>;
}
