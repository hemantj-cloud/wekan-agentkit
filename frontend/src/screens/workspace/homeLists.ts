import { priority, templateById, type Workspace, type WorkspaceDTO } from '@agentkit/domain';

/** Splits the workspace into Home's lists using the domain priority: actions (most urgent first), running, and untapped clients. */
export function homeLists(state: Workspace, matches: WorkspaceDTO['matches']) {
  const known = state.work.filter(w => templateById(w.templateId));
  const actions = known.filter(w => priority(w) < 9).sort((a, b) => priority(a) - priority(b));
  const running = known.filter(w => priority(w) === 9);
  const untapped = state.clients.flatMap(c => {
    const m = matches[c.id];
    const t = m && templateById(m.templateId);
    return t && !state.work.some(w => w.clientId === c.id) ? [{ c, t, reason: m.reason }] : [];
  });
  return { actions, running, untapped };
}
