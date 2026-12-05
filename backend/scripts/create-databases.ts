import pg from 'pg';

/** Creates the agentkit (production), agentkit_dev (local), agentkit_test (local tests) and agentkit_ci (GitHub Actions) databases on the Neon endpoint, if missing. Never touches persona's tables. */
const admin = process.env.PERSONA_ADMIN_DATABASE_URL;
if (!admin) throw new Error('PERSONA_ADMIN_DATABASE_URL is required');
const client = new pg.Client({ connectionString: admin });
await client.connect();
for (const name of ['agentkit', 'agentkit_dev', 'agentkit_test', 'agentkit_ci']) {
  const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
  if (rowCount) { console.log(name + ': exists'); continue; }
  await client.query(`create database ${name}`);
  console.log(name + ': created');
}
await client.end();
