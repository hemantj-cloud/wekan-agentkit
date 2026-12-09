import { eq, inArray } from 'drizzle-orm';
import { mapLegacyDraft, mapLegacyWork, isTemplateId, type Draft } from '@agentkit/domain';
import { createDb, assertAgentkitDatabase } from '../src/db/client';
import { onboardingDrafts, work } from '../src/db/schema';
import { toWork, workRow } from '../src/services/workspace';

/**
 * Phase 2b (D26, M47): moves every solution and onboarding draft on a retired template id to its Agency Kit replacement
 * (`packages/domain/src/legacy.ts`). Shared proposal versions, decisions and revisions are never touched: they keep the
 * names and totals the client saw. Idempotent: a second run finds nothing to map.
 * Default: agentkit_dev. `--prod`: PROD_DATABASE_URL_UNPOOLED. `--dry-run`: only reports what would change.
 */
const url = process.argv.includes('--prod') ? process.env.PROD_DATABASE_URL_UNPOOLED : (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
if (!url) throw new Error('Database URL missing');
const dry = process.argv.includes('--dry-run');
const { db, pool } = createDb(url);
await assertAgentkitDatabase(pool);
const at = new Date().toISOString();

const moves = new Map<string, number>();
const count = (k: string) => moves.set(k, (moves.get(k) ?? 0) + 1);

const rows = await db.select().from(work);
const legacy = rows.filter(r => !isTemplateId(r.templateId));
const unmapped: string[] = [];
await db.transaction(async tx => {
  for (const row of legacy) {
    const m = mapLegacyWork(toWork(row), at);
    if (!m) { unmapped.push(row.id + ' (' + row.templateId + ')'); continue; }
    count(`${m.from} → ${m.to} [stage ${row.stage}]`);
    if (dry) continue;
    const next = workRow(row.workspaceId, m.work);
    await tx.update(work).set({ templateId: next.templateId, data: next.data, updatedAt: next.updatedAt }).where(eq(work.id, row.id));
  }

  const drafts = await tx.select().from(onboardingDrafts);
  let draftsChanged = 0;
  for (const d of drafts) {
    const { draft, changed } = mapLegacyDraft(d.data as Draft);
    if (!changed) continue;
    draftsChanged++;
    if (!dry) await tx.update(onboardingDrafts).set({ data: draft }).where(eq(onboardingDrafts.id, d.id));
  }
  moves.set('onboarding drafts re-keyed', draftsChanged);
});

const left = legacy.length ? (await db.select({ id: work.id, t: work.templateId }).from(work).where(inArray(work.id, legacy.map(r => r.id)))).filter(r => !isTemplateId(r.t)).length : 0;
console.log(`${dry ? 'DRY RUN · would map' : 'mapped'} ${legacy.length - unmapped.length} of ${rows.length} solution(s) on retired templates:`);
for (const [k, n] of [...moves].sort()) console.log(`  ${k}: ${n}`);
if (unmapped.length) console.log(`  no replacement (left as is): ${unmapped.join(', ')}`);
console.log(`solutions still on a retired template id: ${dry ? legacy.length : left}; proposals, decisions and revisions: untouched`);
await pool.end();
