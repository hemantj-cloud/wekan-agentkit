import type { Config, Estimate, MutationDTO, Stage, TestRunDTO } from '@agentkit/domain';
import { api } from './client';

export type WorkPatch = { stage?: Stage; config?: Config; estimate?: Estimate; problem?: string; previewed?: true };
export const patchWork = (id: string, body: WorkPatch) => api<MutationDTO>('/work/' + id, { method: 'PATCH', body });
export const deleteWork = (id: string) => api<MutationDTO>('/work/' + id, { method: 'DELETE' });
export const runTests = (id: string) => api<TestRunDTO>('/work/' + id + '/tests', { method: 'POST' });
export const buildWork = (id: string) => api<MutationDTO>('/work/' + id + '/build', { method: 'POST' });

import type { DeployDTO, Env } from '@agentkit/domain';
export const deploy = (id: string, env: Env) => api<DeployDTO>('/work/' + id + '/releases', { method: 'POST', body: { env } });
export const advanceRelease = (id: string, version: number, fail: boolean) => api<DeployDTO>('/work/' + id + '/releases/' + version + '/advance', { method: 'POST', body: { fail } });
export const verifyRelease = (id: string, version: number) => api<DeployDTO>('/work/' + id + '/releases/' + version + '/verify', { method: 'POST' });
export const patchIncident = (id: string, incidentId: string, body: { reconnected?: true; resolved?: true }) => api<MutationDTO>('/work/' + id + '/incidents/' + incidentId, { method: 'PATCH', body });
