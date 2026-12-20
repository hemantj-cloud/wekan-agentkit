import { sql } from 'drizzle-orm';
import { bigint, boolean, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleSub: text('google_sub'),
  email: text('email').notNull(),
  name: text('name').notNull().default(''),
  pictureUrl: text('picture_url'),
  createdAt: created(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('users_google_sub_idx').on(t.googleSub), uniqueIndex('users_email_idx').on(sql`lower(${t.email})`)]);

/** Server-side sessions. Only the SHA-256 of the cookie value is stored. Anonymous until sign-in. */
export const sessions = pgTable('sessions', {
  idHash: text('id_hash').primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  createdAt: created(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, t => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)]);

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerUserId: uuid('owner_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  owner: text('owner').notNull().default(''),
  agency: jsonb('agency').notNull().default({}),
  /** Settings (M39): branding, commercial defaults and the agency website. Validated by `SettingsSchema`. */
  settings: jsonb('settings').notNull().default({}),
  createdAt: created(),
  updatedAt: updated(),
}, t => [uniqueIndex('workspaces_owner_idx').on(t.ownerUserId)]);

/** The onboarding draft. Belongs to a session until sign-in, then to the user. Closed when saved. */
export const onboardingDrafts = pgTable('onboarding_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionIdHash: text('session_id_hash'),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }),
  stage: text('stage').notNull(),
  data: jsonb('data').notNull(),
  activeMs: bigint('active_ms', { mode: 'number' }).notNull().default(0),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  savedClientId: uuid('saved_client_id'),
  savedWorkId: uuid('saved_work_id'),
  createdAt: created(),
  updatedAt: updated(),
}, t => [index('drafts_session_idx').on(t.sessionIdHash), index('drafts_user_idx').on(t.userId), index('drafts_workspace_idx').on(t.workspaceId)]);

export const clients = pgTable('clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  website: text('website').notNull().default(''),
  host: text('host').notNull().default(''),
  /** The rest of the domain Client record: note, told, answers, files, links, site. */
  data: jsonb('data').notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, t => [
  index('clients_workspace_idx').on(t.workspaceId),
  // Several clients may share a website (branches are separate clients, D15); the same client is matched by host + name in the domain findClient.
  index('clients_workspace_host_idx').on(t.workspaceId, t.host),
]);

/**
 * A project: one client, one solution, taken Discovery → Proposal → Implementation → Operations (v34). Its solution is a
 * `work` row (the component). Ids are text: projects carried from before v34 are `p-<work id>` (domain `normalizeWorkspace`).
 */
export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  clientId: uuid('client_id').notNull().references(() => clients.id, { onDelete: 'cascade' }),
  phase: text('phase').notNull(),
  step: text('step'),
  /** The scope fingerprint the agency last confirmed (`designed.scope`), for queries; the record itself is in `data`. */
  scopeFp: text('scope_fp'),
  /** The rest of the domain Project record, without its proposals and revisions (own tables). */
  data: jsonb('data').notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, t => [index('projects_workspace_idx').on(t.workspaceId), index('projects_client_idx').on(t.clientId)]);

/** One proposal version. A version is frozen once shared (`shared_at`): the server refuses any change to it. */
export const proposals = pgTable('proposals', {
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** The domain Proposal record without `version` and `decision`. */
  data: jsonb('data').notNull(),
  sharedAt: timestamp('shared_at', { withTimezone: true }),
  createdAt: created(),
  updatedAt: updated(),
}, t => [primaryKey({ columns: [t.projectId, t.version] }), index('proposals_workspace_idx').on(t.workspaceId)]);

/** The client's decisions on a proposal version, append-only. The latest row per version is the current decision. */
export const proposalDecisions = pgTable('proposal_decisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  status: text('status').notNull(),
  /** note, evidence, followUp, approvedItems. */
  data: jsonb('data').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  createdAt: created(),
}, t => [index('decisions_project_idx').on(t.projectId, t.version)]);

/** Revisions applied to a project (requested changes → next version), append-only. */
export const revisions = pgTable('revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  seq: integer('seq').notNull(),
  data: jsonb('data').notNull(),
  createdAt: created(),
}, t => [uniqueIndex('revisions_project_seq_idx').on(t.projectId, t.seq)]);

/**
 * Versioned rates (hosting, AI usage, assistance), each with where it came from and the date it was checked. Until the
 * owner sets Studios' prices (D23, D27) the domain's figures stay illustrative; this table holds published or agreed ones.
 */
export const rates = pgTable('rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').notNull(),
  amount: numeric('amount', { precision: 12, scale: 4 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  unit: text('unit').notNull(),
  label: text('label').notNull(),
  /** 'published' | 'illustrative' | 'agreed'. */
  status: text('status').notNull(),
  source: text('source').notNull().default(''),
  checkedOn: date('checked_on').notNull(),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
  createdAt: created(),
}, t => [index('rates_key_idx').on(t.key, t.effectiveFrom)]);

/** A solution: one template for one client; the component of a project. */
export const work = pgTable('work', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  clientId: uuid('client_id').notNull().references(() => clients.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  stage: text('stage').notNull(),
  /** The rest of the domain Work record: config, estimate, tests, releases, usage, incidents, log, progress, problem. */
  data: jsonb('data').notNull(),
  createdAt: created(),
  updatedAt: updated(),
  // No unique (client, template): a partial approval moves the rest to its own project, which can be the same client and template.
}, t => [index('work_workspace_idx').on(t.workspaceId), index('work_client_idx').on(t.clientId)]);

export const expenses = pgTable('expenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  clientId: uuid('client_id').notNull().references(() => clients.id, { onDelete: 'cascade' }),
  workId: uuid('work_id'),
  label: text('label').notNull(),
  amountCents: integer('amount_cents').notNull(),
  kind: text('kind').notNull(),
  createdAt: created(),
}, t => [index('expenses_workspace_idx').on(t.workspaceId), index('expenses_client_idx').on(t.clientId)]);

export const siteReadsCache = pgTable('site_reads_cache', {
  host: text('host').primaryKey(),
  result: jsonb('result').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Fixed-window rate limits keyed by bucket (e.g. site-read per session). */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').notNull(),
  blocked: boolean('blocked').notNull().default(false),
});

/**
 * Every model call (M34, D27): who, what, which model, tokens, latency and outcome. Also the fallbacks taken instead of a
 * call (capped, no model, invalid output), so usage and validity can be measured. The provider's cost is a reference
 * only: no Studios price is built on it yet. Calls by the fake provider in tests are flagged `test`.
 */
export const aiCalls = pgTable('ai_calls', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  projectId: text('project_id'),
  /** SHA-256 of the session id (anonymous calls) and of the IP (for the per-IP limit). Never the raw values. */
  sessionHash: text('session_hash'),
  ipHash: text('ip_hash'),
  task: text('task').notNull(),
  feature: text('feature').notNull(),
  model: text('model').notNull(),
  provider: text('provider').notNull(),
  inputHash: text('input_hash').notNull(),
  inputTokens: integer('input_tokens').notNull().default(0),
  outputTokens: integer('output_tokens').notNull().default(0),
  cachedTokens: integer('cached_tokens').notNull().default(0),
  /** The provider's reported cost in USD, for reference. */
  costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  latencyMs: integer('latency_ms').notNull().default(0),
  /** ok | fallback | error. */
  outcome: text('outcome').notNull(),
  /** Why the fallback was used: capped, anonymous, no-model, free-model-private, invalid, error, cache. */
  reason: text('reason'),
  valid: boolean('valid').notNull().default(false),
  test: boolean('test').notNull().default(false),
  createdAt: created(),
}, t => [index('ai_calls_workspace_idx').on(t.workspaceId, t.createdAt), index('ai_calls_session_idx').on(t.sessionHash), index('ai_calls_ip_idx').on(t.ipHash, t.createdAt), index('ai_calls_created_idx').on(t.createdAt)]);

/** Model output for public homepage text only, keyed by task, model and content hash. Agency input never goes here. */
export const aiCache = pgTable('ai_cache', {
  key: text('key').primaryKey(),
  output: jsonb('output').notNull(),
  createdAt: created(),
});

/** Spending alerts (50/80/100% of a workspace's monthly AI cap), logged once per month and threshold. No notification is sent (D29). */
export const aiAlerts = pgTable('ai_alerts', {
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  period: text('period').notNull(),
  threshold: integer('threshold').notNull(),
  spentUsd: numeric('spent_usd', { precision: 12, scale: 6 }).notNull(),
  createdAt: created(),
}, t => [primaryKey({ columns: [t.workspaceId, t.period, t.threshold] })]);

export const emailCodes = pgTable('email_codes', {
  session: text('session').primaryKey().references(() => sessions.idHash, { onDelete: 'cascade' }),
  digest: text('digest').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
