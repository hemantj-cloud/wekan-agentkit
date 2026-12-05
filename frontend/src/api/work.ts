import type { Config, Estimate, MutationDTO, Stage, TestRunDTO } from '@agentkit/domain';
import { api } from './client';

export type WorkPatch = { stage?: Stage; config?: Config; estimate?: Estimate; problem?: string; previewed?: true };
export const patchWork = (id: string, body: WorkPatch) => api<MutationDTO>('/work/' + id, { method: 'PATCH', body });
export const deleteWork = (id: string) => api<MutationDTO>('/work/' + id, { method: 'DELETE' });
export const runTests = (id: string) => api<TestRunDTO>('/work/' + id + '/tests', { method: 'POST' });
