import type { Agency, Settings, Workspace, WorkspaceDTO } from '@agentkit/domain';
import { api } from './client';

/** The workspace as the screens use it: the domain record (for the shared rules) plus its id, owner and server-ranked matches. */
export type WorkspaceData = { id: string; owner: string; state: Workspace; matches: WorkspaceDTO['matches'] };

export const toData = (dto: WorkspaceDTO): WorkspaceData => {
  const { id, owner, ...rest } = dto.workspace;
  return { id, owner, matches: dto.matches, state: { version: 1, ready: true, ...rest } as unknown as Workspace };
};

export const getWorkspace = () => api<WorkspaceDTO>('/workspace').then(toData);

export const patchWorkspace = (body: { name?: string; owner?: string; agency?: Agency; settings?: Settings }) => api<WorkspaceDTO>('/workspace', { method: 'PATCH', body });
export const deleteWorkspace = (confirm: string) => api<{ deleted: true; redirect: string }>('/workspace', { method: 'DELETE', body: { confirm } });
