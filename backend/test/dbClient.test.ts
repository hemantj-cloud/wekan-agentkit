import { describe, expect, test } from 'vitest';
import { createDb } from '../src/db/client';

// Regression (2026-12-07): Neon dropped a TLS session ("ssl/tls alert bad record mac") on a checked-out client.
// With no 'error' listener Node treated the event as fatal and the dev API process exited mid e2e run.
describe('db connection errors', () => {
  test('an error on a checked-out client or the pool is logged, not fatal', async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error('TEST_DATABASE_URL is required');
    const { pool } = createDb(url);
    const quiet = console.error;
    const logged: string[] = [];
    console.error = (m: string) => { logged.push(m); };
    try {
      const client = await pool.connect();
      expect(() => client.emit('error', new Error('ssl/tls alert bad record mac'))).not.toThrow();
      client.release(true);
      expect(() => pool.emit('error', new Error('Connection terminated unexpectedly'), client)).not.toThrow();
      expect(logged.join('\n')).toMatch(/db connection error \(active\): ssl\/tls alert bad record mac/);
      expect(logged.join('\n')).toMatch(/db connection error \(idle\)/);
      expect(logged.join('\n')).not.toMatch(/postgres(ql)?:\/\//);
      // The pool still serves queries afterwards.
      const { rows } = await pool.query<{ one: number }>('select 1 as one');
      expect(rows[0].one).toBe(1);
    } finally {
      console.error = quiet;
      await pool.end();
    }
  });
});
