import { hostOf, type Client, type SiteRead } from '@agentkit/domain';
import { badRequest } from '../errors';
import type { Ai, AiContext } from './service';
import { findingsTask } from './tasks';

/** Only a server-owned read that failed transiently can be retried. */
export function retryInput(client: Client, host: string): SiteRead {
  const site = client.site;
  if (hostOf(client.website) !== host || site?.status !== 'read' || !site.retryable || site.summary !== 'rules' || site.prepared) {
    throw badRequest('This website summary cannot be retried.');
  }
  const { summary, retryable, findings, ...raw } = site;
  return raw;
}

export async function interpret(ai: Ai | undefined, site: SiteRead, name: string, ctx: AiContext): Promise<SiteRead> {
  if (site.status !== 'read' || site.prepared) return site;
  const result = await ai?.run(findingsTask, { name, site }, ctx);
  if (result?.source === 'model' && result.output.length) {
    return { ...site, summary: 'ai', retryable: false, findings: result.output };
  }
  return { ...site, summary: 'rules', retryable: result?.reason === 'invalid' || result?.reason === 'error' };
}
