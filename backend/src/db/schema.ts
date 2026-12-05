import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleSub: text('google_sub').notNull(),
  email: text('email').notNull(),
  name: text('name').notNull().default(''),
  pictureUrl: text('picture_url'),
  createdAt: created(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('users_google_sub_idx').on(t.googleSub)]);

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
  // One client per website in a workspace (the domain findClient rule), enforced by the database too.
  uniqueIndex('clients_workspace_host_idx').on(t.workspaceId, t.host).where(sql`${t.host} <> ''`),
]);

/** A solution: one template for one client, moving Economics → Maintain. */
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
}, t => [index('work_workspace_idx').on(t.workspaceId), uniqueIndex('work_client_template_idx').on(t.clientId, t.templateId)]);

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
