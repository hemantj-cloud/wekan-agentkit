import { createHash } from 'node:crypto';
import pg from 'pg';

/**
 * E2E helper (local only): attaches a test user to an existing browser session, which is the state the Google callback
 * leaves behind. `--cleanup` deletes the test user and everything it owns.
 */
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (process.env.NODE_ENV === 'production' || !url) throw new Error('local only');
const client = new pg.Client({ connectionString: url });
await client.connect();
const email = 'e2e@agentkit.test';
if (process.argv.includes('--cleanup')) {
  await client.query('delete from users where email = $1', [email]);
  console.log('cleaned');
} else {
  const sid = process.argv[2];
  const { rows } = await client.query(`insert into users (google_sub, email, name) values ('e2e-sub', $1, 'E2E Founder')
    on conflict (google_sub) do update set email = excluded.email returning id`, [email]);
  const hash = createHash('sha256').update(sid).digest('hex');
  const r = await client.query('update sessions set user_id = $1 where id_hash = $2', [rows[0].id, hash]);
  await client.query('update onboarding_drafts set user_id = $1 where session_id_hash = $2 and closed_at is null', [rows[0].id, hash]);
  console.log('attached', r.rowCount);
}
await client.end();
