import { api } from './client';

/** AI mode (D32, M42): which AI tasks can call the model right now. */
export type AiModeDTO = { mode: 'rules' | 'partial' | 'full'; model: boolean; tasks: string[] };
export const getAiMode = () => api<AiModeDTO>('/ai/mode');

export type AiFeature = 'ranking' | 'requirements' | 'configuration' | 'scope-wording' | 'intro' | 'revision';
export type AiAnswer<T> = { feature: AiFeature; source: 'model' | 'fallback'; reason?: string } & T;
export type ProposedRequirement = { text: string; kind: 'requirement' | 'constraint'; quote: string; sourceName?: string; source?: 'file' | 'note' };
export type AiPayloads = {
  ranking: { order: string[] };
  requirements: { requirements: ProposedRequirement[]; sections?: number; incomplete?: boolean };
  configuration: { workId: string; capabilities: string[] };
  'scope-wording': { lines: { id: string; text: string; suggested: string }[] };
  intro: { intro: string };
  revision: { areas: string[] };
};
/** Runs one project AI feature on the server (inputs come from the stored project). Nothing is saved. */
export async function projectAi<F extends AiFeature>(projectId: string, feature: F, body: unknown = {}, signal?: AbortSignal) {
  const path = '/projects/' + projectId + '/ai/' + feature;
  const first = await api<AiAnswer<AiPayloads[F]>>(path, { method: 'POST', body, signal });
  if (feature !== 'requirements') return first;
  // One request per section keeps each model call within the API request deadline and spending checks.
  const result = first as AiAnswer<AiPayloads['requirements']>;
  const seen = new Set(result.requirements.map(r => r.text.toLowerCase()));
  result.incomplete = result.source === 'fallback' && result.reason !== 'no-notes';
  for (let section = 1; section < (result.sections ?? 1); section++) {
    if (['mode', 'capped', 'no-model', 'free-model-private'].includes(result.reason ?? '')) break;
    try {
      const next = await api<typeof result>(path, { method: 'POST', body: { section }, signal });
      if (next.source === 'fallback') {
        result.incomplete = true;
        result.reason = next.reason;
        continue;
      }
      result.source = 'model';
      for (const r of next.requirements) {
        const key = r.text.toLowerCase();
        if (!seen.has(key)) result.requirements.push(r);
        seen.add(key);
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      result.incomplete = true;
    }
  }
  return first;
}

/** AI inside the product experience. A slow or failed answer falls back to the app's rules after 8 seconds. */
export const demoAi = <T>(feature: 'chat' | 'ask', body: unknown) =>
  api<{ source: 'model' | 'fallback' } & T>('/demo/ai/' + feature, { method: 'POST', body, signal: AbortSignal.timeout(8000) });
