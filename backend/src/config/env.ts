import { z } from 'zod';

/** Optional settings: an empty value (`NAME=` in .env) counts as unset. */
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(v => v === '' ? undefined : v, schema.optional());

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3100),
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  EMAIL_ENDPOINT: z.string().url().startsWith('https://').optional(),
  EMAIL_TOKEN: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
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
  /** The model provider (M34). Unset: every AI task uses its rule-based fallback. */
  OPENROUTER_API_KEY: optional(z.string().min(1)),
  /** The model for AI tasks (D25), e.g. a paid model in production; an id ending in `:free` only for local work on public text. Unset: fallbacks only. */
  AI_MODEL: optional(z.string().min(1)),
  /** Which AI features call the model (D32, M42): rules = none, partial = website findings only, full = all. */
  AI_MODE: z.preprocess(v => v === '' ? undefined : v, z.enum(['rules', 'partial', 'full']).default('partial')),
  /** Comma-separated Google emails that get the CEO preview (D24): a higher monthly AI cap. Unset: nobody. */
  PREVIEW_EMAILS: optional(z.string()),
  /** 1 = the model also runs for visitors before sign-in (preview deployment only, D24, Q-V3). Refused in production until AI_EVAL_PASSED=1. */
  AI_ANON_ENABLED: optional(z.enum(['0', '1'])),
  /** Set to 1 once the 30-site evaluation has passed on AI_MODEL (Q-V3). */
  AI_EVAL_PASSED: optional(z.enum(['0', '1'])),
  /** Caps (Q-V3). Defaults: $20 a month per workspace, $200 for preview workspaces, 3 calls per anonymous session, 20 per IP a day, $5 a day for all anonymous use. */
  AI_WORKSPACE_MONTHLY_USD: z.coerce.number().positive().default(20),
  AI_PREVIEW_MONTHLY_USD: z.coerce.number().positive().default(200),
  AI_ANON_SESSION_CALLS: z.coerce.number().int().min(0).default(3),
  AI_ANON_IP_DAILY_CALLS: z.coerce.number().int().min(0).default(20),
  AI_ANON_DAILY_USD: z.coerce.number().min(0).default(5),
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
  cached = parseEnv(process.env);
  return cached;
}
/** Validates an environment (process.env or a test's object). Throws with every problem listed. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = Env.safeParse(source);
  if (!parsed.success) throw new Error('Invalid environment: ' + parsed.error.issues.map(i => i.path.join('.') + ' ' + i.message).join('; '));
  if (parsed.data.NODE_ENV === 'production' && parsed.data.AI_ANON_ENABLED === '1' && parsed.data.AI_EVAL_PASSED !== '1' && source.VERCEL_ENV === 'production')
    throw new Error('Invalid environment: AI_ANON_ENABLED needs AI_EVAL_PASSED=1 on the production deployment (Q-V3). Use a preview deployment.');
  return parsed.data;
}
export const resetEnvForTests = () => { cached = undefined; };
