import pg from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;

export function createDb(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  return { db: drizzle(pool, { schema }), pool };
}

/** Refuses to run against any database other than the agentkit databases (never persona's). */
export async function assertAgentkitDatabase(pool: pg.Pool) {
  const { rows } = await pool.query<{ db: string }>('select current_database() as db');
  if (!['agentkit', 'agentkit_dev', 'agentkit_test', 'agentkit_ci'].includes(rows[0].db)) throw new Error('Refusing to use database "' + rows[0].db + '": agentkit only uses the agentkit databases.');
}
