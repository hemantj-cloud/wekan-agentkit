import { sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { tooMany } from '../errors';

/** Fixed-window limit stored in Postgres, so it holds across serverless instances. */
export async function limit(db: Db, key: string, max: number, windowMs: number) {
  const now = new Date();
  const { rows } = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, ${now}, 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < ${new Date(now.getTime() - windowMs)} then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < ${new Date(now.getTime() - windowMs)} then ${now} else rate_limits.window_start end
    returning count`);
  if (Number(rows[0]?.count ?? 0) > max) throw tooMany();
}
