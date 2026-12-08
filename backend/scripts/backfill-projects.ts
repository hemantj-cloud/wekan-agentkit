import { createDb, assertAgentkitDatabase } from '../src/db/client';
import { workspaces } from '../src/db/schema';
import { loadWorkspace, mutate } from '../src/services/workspace';

/**
 * M33: stores a project for every solution saved before projects existed (domain `normalizeWorkspace`, `p-<work id>`).
 * Reads already show them; this writes them so the projects table is complete. Idempotent.
 * Default: agentkit_dev. `--prod`: PROD_DATABASE_URL_UNPOOLED. `--dry-run`: only counts what would be written.
 */
const url = process.argv.includes('--prod') ? process.env.PROD_DATABASE_URL_UNPOOLED : (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
if (!url) throw new Error('Database URL missing');
const dry = process.argv.includes('--dry-run');
const { db, pool } = createDb(url);
await assertAgentkitDatabase(pool);
let missing = 0, workspacesTouched = 0;
for (const { id } of await db.select({ id: workspaces.id }).from(workspaces)) {
  const raw = (await loadWorkspace(db, id, { raw: true }))!;
  const orphans = raw.work.filter(w => !raw.projects?.some(p => p.componentIds.includes(w.id)));
  if (!orphans.length) continue;
  missing += orphans.length; workspacesTouched++;
  if (!dry) await mutate(db, id, () => undefined);
}
const { rows } = await pool.query(`select count(*)::int as n from work w where not exists (select 1 from projects p where p.workspace_id = w.workspace_id and p.data->'componentIds' ? w.id::text)`);
console.log(`${dry ? 'would store' : 'stored'} ${missing} project(s) in ${workspacesTouched} workspace(s); solutions without a stored project now: ${rows[0].n}`);
await pool.end();
