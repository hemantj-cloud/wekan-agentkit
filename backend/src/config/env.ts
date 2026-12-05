import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3100),
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.string().url(),
  PUBLIC_APP_URL: z.string().url(),
  /** Bearer token Vercel Cron sends to /api/cron/cleanup. Unset: the endpoint is disabled. */
  CRON_SECRET: z.string().min(32).optional(),
});
export type Env = z.infer<typeof Env>;

let cached: Env | undefined;
/** Validated environment. Throws on startup when a required value is missing; there are no defaults for secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) throw new Error('Invalid environment: ' + parsed.error.issues.map(i => i.path.join('.') + ' ' + i.message).join('; '));
  cached = parsed.data;
  return cached;
}
export const resetEnvForTests = () => { cached = undefined; };
