import type { Draft, SiteRead } from '@agentkit/domain';
import { api, ApiError } from './client';

/*
 * A server-side draft (onboarding at /onboarding, the workspace's "add a client" intake at /clients/intake).
 * The screen keeps a local copy for instant typing and this module writes it back, one request at a time.
 */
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
    /** Starts the labelled sample business (Path B); the server sets its prepared read. */
    startSample: () => whenSaved().then(() => api<{ draft: Draft }>(base + '/sample', { method: 'POST' })).then(r => r.draft),
    whenSaved,
    putDraft(draft: Draft, activeMsDelta: number) {
      const run = chain.catch(() => undefined).then(() => api<{ draft: Draft }>(base, { method: 'PUT', body: { draft, activeMsDelta: Math.min(60_000, Math.max(0, Math.round(activeMsDelta))) } }).then(r => r.draft));
      chain = run;
      return run;
    },
    /** Reads the client's homepage on the server, after the draft carrying that website has been saved. */
    async readSite(website: string, signal?: AbortSignal): Promise<SiteRead> {
      await whenSaved();
      try {
        return (await api<{ site: SiteRead }>(base + '/site-read', { method: 'POST', body: { url: website }, signal })).site;
      } catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        return { status: 'failed', error: error instanceof ApiError ? error.message : 'The website could not be reached.', at: new Date().toISOString() };
      }
    },
  };
}
export type DraftApi = ReturnType<typeof draftApi>;
