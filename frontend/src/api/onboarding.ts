import type { Draft, SaveBody, SaveResult, SiteRead } from '@agentkit/domain';
import { api, ApiError } from './client';

/*
 * The onboarding draft lives on the server (one per session). The screen keeps a local copy for instant typing
 * and this module writes it back: debounced for typing, immediately for stage changes, one request at a time.
 */

let loading: Promise<Draft> | undefined;
/** Single-flight: concurrent callers share one request, so a first visit creates exactly one anonymous session. */
export function getDraft() {
  loading ??= api<{ draft: Draft }>('/onboarding').then(r => r.draft).finally(() => { loading = undefined; });
  return loading;
}
export const restartDraft = () => api<{ draft: Draft }>('/onboarding/restart', { method: 'POST' }).then(r => r.draft);
export const saveOnboarding = (body: SaveBody) => api<SaveResult>('/onboarding/save', { method: 'POST', body });

let chain: Promise<unknown> = Promise.resolve();
/** Resolves when every queued draft write has finished. */
export const whenSaved = () => chain.catch(() => undefined);

export function putDraft(draft: Draft, activeMsDelta: number) {
  const run = chain.catch(() => undefined).then(() => api<{ draft: Draft }>('/onboarding', { method: 'PUT', body: { draft, activeMsDelta: Math.min(60_000, Math.max(0, Math.round(activeMsDelta))) } }).then(r => r.draft));
  chain = run;
  return run;
}

/** Reads the client's homepage on the server, after the draft carrying that website has been saved. */
export async function readSite(website: string, signal?: AbortSignal): Promise<SiteRead> {
  await whenSaved();
  try {
    return (await api<{ site: SiteRead }>('/onboarding/site-read', { method: 'POST', body: { url: website }, signal })).site;
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    return { status: 'failed', error: error instanceof ApiError ? error.message : 'The website could not be reached.', at: new Date().toISOString() };
  }
}
