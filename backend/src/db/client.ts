import pg from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;

/**
 * A connection error (e.g. Neon dropping a TLS session: "bad record mac") is emitted as an 'error' event. Without a
 * listener Node treats it as fatal and the whole API process exits. Log it (no connection string) and let pg discard
 * the client; a query running on it fails with a normal error and returns a 500 instead.
 */
export function guardConnectionErrors(pool: pg.Pool, log: (message: string) => void = m => console.error(m)) {
  const report = (where: string) => (error: Error) => log('db connection error (' + where + '): ' + error.message);
  pool.on('error', report('idle'));
  pool.on('connect', client => { client.on('error', report('active')); });
}

export function createDb(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  guardConnectionErrors(pool);
  return { db: drizzle(pool, { schema }), pool };
}

/** Refuses to run against any database other than the agentkit databases (never persona's). */
export async function assertAgentkitDatabase(pool: pg.Pool) {
  const { rows } = await pool.query<{ db: string }>('select current_database() as db');
  if (!['agentkit', 'agentkit_dev', 'agentkit_test', 'agentkit_ci'].includes(rows[0].db)) throw new Error('Refusing to use database "' + rows[0].db + '": agentkit only uses the agentkit databases.');
}
