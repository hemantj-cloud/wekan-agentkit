import { api } from './client';

/** AI mode (D32, M42): which AI tasks can call the model right now. */
export type AiModeDTO = { mode: 'rules' | 'partial' | 'full'; model: boolean; tasks: string[] };
export const getAiMode = () => api<AiModeDTO>('/ai/mode');

export type AiFeature = 'ranking' | 'requirements' | 'configuration' | 'scope-wording' | 'intro' | 'revision';
export type AiAnswer<T> = { feature: AiFeature; source: 'model' | 'fallback'; reason?: string } & T;
export type ProposedRequirement = { text: string; kind: 'requirement' | 'constraint'; quote: string };
export type AiPayloads = {
  ranking: { order: string[] };
  requirements: { requirements: ProposedRequirement[] };
  configuration: { workId: string; capabilities: string[] };
  'scope-wording': { lines: { id: string; text: string; suggested: string }[] };
  intro: { intro: string };
  revision: { areas: string[] };
};
/** Runs one project AI feature on the server (inputs come from the stored project). Nothing is saved. */
export const projectAi = <F extends AiFeature>(projectId: string, feature: F, body: unknown = {}, signal?: AbortSignal) =>
  api<AiAnswer<AiPayloads[F]>>('/projects/' + projectId + '/ai/' + feature, { method: 'POST', body, signal });

/** AI inside the product experience. A slow or failed answer falls back to the app's rules after 8 seconds. */
export const demoAi = <T>(feature: 'chat' | 'ask', body: unknown) =>
  api<{ source: 'model' | 'fallback' } & T>('/demo/ai/' + feature, { method: 'POST', body, signal: AbortSignal.timeout(8000) });
