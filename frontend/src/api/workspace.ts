import type { Workspace, WorkspaceDTO } from '@agentkit/domain';
import { api } from './client';

/** The workspace as the screens use it: the domain record (for the shared rules) plus its id, owner and server-ranked matches. */
export type WorkspaceData = { id: string; owner: string; state: Workspace; matches: WorkspaceDTO['matches'] };

export const toData = (dto: WorkspaceDTO): WorkspaceData => {
  const { id, owner, ...rest } = dto.workspace;
  return { id, owner, matches: dto.matches, state: { version: 1, ready: true, ...rest } as unknown as Workspace };
};

export const getWorkspace = () => api<WorkspaceDTO>('/workspace').then(toData);
