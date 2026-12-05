import type { Estimate, ImportDTO, MutationDTO, Progress } from '@agentkit/domain';
import { api } from './client';
import { draftApi } from './drafts';

export const addClient = (body: { name: string; website: string; templateId?: string }) => api<MutationDTO>('/clients', { method: 'POST', body });
export const importClients = (rows: string[][], dryRun: boolean) => api<ImportDTO>('/clients/import', { method: 'POST', body: { rows, dryRun } });
export const patchClient = (id: string, body: { note?: string; told?: string[]; name?: string; website?: string }) => api<MutationDTO>('/clients/' + id, { method: 'PATCH', body });
export const deleteClient = (id: string) => api<MutationDTO>('/clients/' + id, { method: 'DELETE' });
export const readClientSite = (id: string, signal?: AbortSignal) => api<MutationDTO>('/clients/' + id + '/site-read', { method: 'POST', signal });
export const startWork = (body: { clientId: string; templateId: string; estimate?: Estimate; capabilities?: string[]; progress?: Progress; problem?: string }) => api<MutationDTO>('/work', { method: 'POST', body });
/** The workspace's "add a client" journey: the onboarding draft, scoped to the workspace. */
export const intakeApi = draftApi('/clients/intake');
export const saveIntake = () => api<MutationDTO>('/clients/intake/save', { method: 'POST' });
