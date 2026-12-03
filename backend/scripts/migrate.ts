import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { assertAgentkitDatabase, createDb } from '../src/db/client';

/** Applies generated migrations. `--test` targets TEST_DATABASE_URL. */
const url = process.argv.includes('--test') ? process.env.TEST_DATABASE_URL : (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
if (!url) throw new Error('Database URL missing');
const { db, pool } = createDb(url);
await assertAgentkitDatabase(pool);
await migrate(db, { migrationsFolder: new URL('../src/db/migrations', import.meta.url).pathname });
console.log('migrations applied to', (await pool.query('select current_database() as d')).rows[0].d);
await pool.end();
