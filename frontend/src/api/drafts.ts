import type { Draft, IdeaCopy, Point, SiteRead, SiteFinding } from '@agentkit/domain';
import { api, ApiError } from './client';

/*
 * A server-side draft (onboarding at /onboarding, the workspace's "add a client" intake at /clients/intake).
 * The screen keeps a local copy for instant typing and this module writes it back, one request at a time.
 */
export type DraftAiFeature = 'summary' | 'ranking' | 'configuration' | 'understanding' | 'idea';
export type DraftAiPayloads = { summary: { findings: SiteFinding[] }; ranking: { order: string[] }; configuration: { templateId: string; capabilities: string[] };
  understanding: { key: string; points: Point[] }; idea: { key: string; templateId: string; copy: IdeaCopy } };
export type DraftAiAnswer<F extends DraftAiFeature> = { feature: F; source: 'model' | 'fallback'; reason?: string } & DraftAiPayloads[F];
export type DraftAi = <F extends DraftAiFeature>(feature: F, body?: unknown) => Promise<DraftAiAnswer<F>>;

export function draftApi(base: string) {
  let loading: Promise<Draft> | undefined;
  let chain: Promise<unknown> = Promise.resolve();
  const whenSaved = () => chain.catch(() => undefined);
  return {
    /** Single-flight: concurrent callers share one request, so a first visit creates exactly one draft. */
    getDraft() {
      loading ??= api<{ draft: Draft }>(base).then(r => r.draft).finally(() => { loading = undefined; });
      return loading;
    },
    restartDraft: () => api<{ draft: Draft }>(base + '/restart', { method: 'POST' }).then(r => r.draft),
    whenSaved,
    putDraft(draft: Draft, activeMsDelta: number) {
      const run = chain.catch(() => undefined).then(() => api<{ draft: Draft }>(base, { method: 'PUT', body: { draft, activeMsDelta: Math.min(60_000, Math.max(0, Math.round(activeMsDelta))) } }).then(r => r.draft));
      chain = run;
      return run;
    },
    /** D32 (`AI_MODE=full`): AI on the stored draft (opportunity order, suggested capabilities), after pending edits are saved. Nothing is saved. */
    async ai<F extends DraftAiFeature>(feature: F, body: unknown = {}): Promise<DraftAiAnswer<F>> {
      await whenSaved();
      return api<DraftAiAnswer<F>>(base + '/ai/' + feature, { method: 'POST', body, signal: feature === 'summary' ? AbortSignal.timeout(25_000) : undefined });
    },
    /** Reads the client's homepage on the server, after the draft carrying that website has been saved. */
    async readSite(website: string, signal?: AbortSignal, retry = false, refresh = false): Promise<SiteRead> {
      await whenSaved();
      try {
        return (await api<{ site: SiteRead }>(base + '/site-read', { method: 'POST', body: { url: website, retry, refresh }, signal })).site;
      } catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        return { status: 'failed', error: error instanceof ApiError ? error.message : 'The website could not be reached.', at: new Date().toISOString() };
      }
    },
  };
}
export type DraftApi = ReturnType<typeof draftApi>;
