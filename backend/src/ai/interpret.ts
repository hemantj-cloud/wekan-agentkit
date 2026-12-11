import type { SiteRead } from '@agentkit/domain';
import type { Ai, AiContext } from './service';
import { findingsTask } from './tasks';

/**
 * Website interpretation after a homepage read: up to three AI findings, each quoting the page word for word. When the
 * model is off, capped or wrong, the read is returned unchanged and the domain's rule-based findings (`findingsFor`) apply.
 */
export async function interpret(ai: Ai | undefined, site: SiteRead, name: string, ctx: AiContext): Promise<SiteRead> {
  if (!ai || site.status !== 'read') return site;
  const r = await ai.run(findingsTask, { name, site }, ctx);
  return r.source === 'model' && r.output.length ? { ...site, findings: r.output.map(f => ({ ...f, url: f.url ?? site.url })) } : site;
}
