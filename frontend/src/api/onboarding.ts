import type { SaveBody, SaveResult } from '@agentkit/domain';
import { api } from './client';
import { draftApi } from './drafts';

export const onboardingApi = draftApi('/onboarding');
export const { getDraft, restartDraft, whenSaved, putDraft, readSite } = onboardingApi;
export const saveOnboarding = (body: SaveBody) => api<SaveResult>('/onboarding/save', { method: 'POST', body });
