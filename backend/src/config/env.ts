import { z } from 'zod';

/** Optional settings: an empty value (`NAME=` in .env) counts as unset. */
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(v => v === '' ? undefined : v, schema.optional());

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
  // Phase 3 (unused until their milestones; see docs/phase3/00-design.md). Never logged.
  /** NitroCloud control plane for real deploys (M19). */
  NITROCLOUD_API_URL: optional(z.string().url()),
  NITROCLOUD_API_KEY: optional(z.string().min(1)),
  /** Live model in test chat and the MCP runtime (M18, M22). */
  OPENROUTER_API_KEY: optional(z.string().min(1)),
  /** Email (M24). */
  EMAIL_PROVIDER: optional(z.string().min(1)),
  MAILERSEND_API_KEY: optional(z.string().min(1)),
  MAILERSEND_FROM_EMAIL: optional(z.string().email()),
  MAILERSEND_FROM_NAME: optional(z.string().min(1)),
  /** 64 hex chars (32 bytes) for AES-256-GCM per-client OAuth tokens (M20). agentkit's own key, never persona's. */
  INTEGRATION_ENCRYPTION_KEY: optional(z.string().regex(/^[0-9a-f]{64}$/i, 'INTEGRATION_ENCRYPTION_KEY must be 64 hex characters')),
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
