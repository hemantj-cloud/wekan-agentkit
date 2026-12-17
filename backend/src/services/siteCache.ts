import { and, eq, gt } from 'drizzle-orm';
import type { SiteRead } from '@agentkit/domain';
import type { Db } from '../db/client';
import { siteReadsCache } from '../db/schema';

export const SITE_CACHE_MS = 10 * 60_000;

/**
 * Reads a homepage through a 10-minute Postgres cache keyed by the normalised host.
 * Only successful reads are cached: a failure may be transient, and "Try again" must really try again.
 */
export async function cachedRead(db: Db, host: string, read: (host: string) => Promise<SiteRead>, now = new Date()): Promise<SiteRead> {
  const key = 'v2:' + host;
  const fresh = new Date(now.getTime() - SITE_CACHE_MS);
  const [hit] = await db.select({ result: siteReadsCache.result }).from(siteReadsCache)
    .where(and(eq(siteReadsCache.host, key), gt(siteReadsCache.fetchedAt, fresh))).limit(1);
  if (hit) return hit.result as SiteRead;
  const site = await read(host);
  if (site.status === 'read') {
    await db.insert(siteReadsCache).values({ host: key, result: site, fetchedAt: now })
      .onConflictDoUpdate({ target: siteReadsCache.host, set: { result: site, fetchedAt: now } });
  }
  return site;
}
