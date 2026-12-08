import { createHash, randomBytes } from 'node:crypto';
import pg from 'pg';

/**
 * Local only: a signed-in session for screenshots and manual checks, on agentkit_dev. Creates (or reuses) the user
 * dev@agentkit.test and an empty workspace, prints `SID=…` for tests/shots.mjs and the browser cookie `wk_sid`.
 * `--cleanup` deletes that user and everything it owns.
 */
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (process.env.NODE_ENV === 'production' || !url) throw new Error('local only');
const client = new pg.Client({ connectionString: url });
await client.connect();
const { rows: [{ d }] } = await client.query('select current_database() as d');
if (d !== 'agentkit_dev') throw new Error('dev-session only runs against agentkit_dev, not ' + d);
const email = 'dev@agentkit.test';
if (process.argv.includes('--cleanup')) {
  await client.query('delete from users where email = $1', [email]);
  console.log('cleaned');
} else {
  const { rows: [u] } = await client.query(`insert into users (google_sub, email, name) values ('dev-sub', $1, 'Dev Founder')
    on conflict (google_sub) do update set email = excluded.email returning id`, [email]);
  await client.query(`insert into workspaces (owner_user_id, name, owner) values ($1, 'Dev Studio', 'Dev Founder') on conflict (owner_user_id) do nothing`, [u.id]);
  const sid = randomBytes(32).toString('base64url');
  await client.query(`insert into sessions (id_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')`, [createHash('sha256').update(sid).digest('hex'), u.id]);
  console.log('SID=' + sid);
}
await client.end();
