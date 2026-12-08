import type { Estimate, MutationDTO, Phase, Progress } from '@agentkit/domain';
import { api } from './client';

export type NewProject = { clientId?: string; client?: { name: string; website: string }; templateId?: string; seed?: { capabilities?: string[]; estimate?: Estimate; progress?: Progress; problem?: string } };
export const createProject = (body: NewProject) => api<MutationDTO>('/projects', { method: 'POST', body });
export const patchProject = (id: string, body: { phase?: Phase; step?: string; component?: string }) => api<MutationDTO>('/projects/' + id, { method: 'PATCH', body });
export const deleteProject = (id: string) => api<MutationDTO>('/projects/' + id, { method: 'DELETE' });
/** The records a project page changed, for the server to validate and store (v34 edit functions, M36). */
export const syncProject = (id: string, body: { projects: unknown[]; client?: unknown; work: unknown[] }) => api<MutationDTO>('/projects/' + id + '/sync', { method: 'POST', body, keepalive: true });
