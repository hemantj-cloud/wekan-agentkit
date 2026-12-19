import { env } from './config/env';
import { assertAgentkitDatabase, createDb } from './db/client';
import { buildServer } from './server';

const config = env();
const { db, pool } = createDb(config.DATABASE_URL);
await assertAgentkitDatabase(pool);
const app = buildServer({ db, env: config });
if (config.NODE_ENV === 'development') (await import('./dev/sample')).sampleRoutes(app, db);
await app.listen({ port: config.PORT, host: '127.0.0.1' });
