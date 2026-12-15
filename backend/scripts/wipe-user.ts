import { and, count, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { assertAgentkitDatabase, createDb, type Db } from '../src/db/client';
import {
  aiAlerts, aiCalls, clients, expenses, onboardingDrafts, proposalDecisions, proposals, projects, revisions, sessions, users, work, workspaces,
} from '../src/db/schema';

/**
 * Deletes a user, their owned workspace, all cascaded project/client/proposal/work/draft rows, and associated `ai_calls`
 * rows (including anonymous onboarding draft calls before sign-in). Idempotent when no matching user exists.
 * Default: agentkit_dev. `--test`: TEST_DATABASE_URL. `--prod`: PROD_DATABASE_URL_UNPOOLED (agentkit). `--dry-run`: inspect only.
 */
type Target = 'dev' | 'test' | 'prod';

const EXPECTED_DBS: Record<Target, string[]> = {
  dev: ['agentkit_dev'],
  test: ['agentkit_test', 'agentkit_ci'],
  prod: ['agentkit'],
};

function parseArgs(argv: string[]) {
  const dry = argv.includes('--dry-run');
  const prod = argv.includes('--prod');
  const test = argv.includes('--test');
  if (prod && test) throw new Error('Pass at most one of --prod or --test.');

  const emailFlag = argv.find(a => a.startsWith('--email='))?.slice('--email='.length);
  const unknown = argv.filter(a => a.startsWith('-') && !['--dry-run', '--prod', '--test'].includes(a) && !a.startsWith('--email='));
  if (unknown.length) throw new Error('Unknown flag(s): ' + unknown.join(', '));

  const positional = argv.find(a => !a.startsWith('-'));
  const email = (emailFlag ?? positional ?? '').trim().toLowerCase();
  if (!email || !email.includes('@') || email.length < 3) {
    throw new Error('Usage: npm run db:wipe-user -- <email> [--prod|--test] [--dry-run]');
  }

  const target: Target = prod ? 'prod' : test ? 'test' : 'dev';
  const url = prod
    ? process.env.PROD_DATABASE_URL_UNPOOLED
    : test
      ? process.env.TEST_DATABASE_URL
      : (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
  if (!url) throw new Error(`Database URL missing for target "${target}".`);

  return { email, target, dry, url };
}

async function countTable(db: Db, query: Promise<{ n: number }[]>) {
  const [row] = await query;
  return Number(row?.n ?? 0);
}

async function collectCounts(db: Db, userIds: string[], wsIds: string[], draftSessions: string[]) {
  const aiConditions = [inArray(aiCalls.userId, userIds)];
  if (wsIds.length) aiConditions.push(inArray(aiCalls.workspaceId, wsIds));
  if (draftSessions.length) aiConditions.push(inArray(aiCalls.sessionHash, draftSessions));
  const aiWhere = or(...aiConditions)!;

  const draftsWhere = wsIds.length
    ? or(inArray(onboardingDrafts.userId, userIds), inArray(onboardingDrafts.workspaceId, wsIds))!
    : inArray(onboardingDrafts.userId, userIds);

  const wsCount = async (fn: () => Promise<{ n: number }[]>) => (wsIds.length ? countTable(db, fn()) : 0);

  return {
    users: await countTable(db, db.select({ n: count() }).from(users).where(inArray(users.id, userIds))),
    workspaces: await countTable(db, db.select({ n: count() }).from(workspaces).where(inArray(workspaces.ownerUserId, userIds))),
    sessions: await countTable(db, db.select({ n: count() }).from(sessions).where(inArray(sessions.userId, userIds))),
    onboardingDrafts: await countTable(db, db.select({ n: count() }).from(onboardingDrafts).where(draftsWhere)),
    clients: await wsCount(() => db.select({ n: count() }).from(clients).where(inArray(clients.workspaceId, wsIds))),
    projects: await wsCount(() => db.select({ n: count() }).from(projects).where(inArray(projects.workspaceId, wsIds))),
    work: await wsCount(() => db.select({ n: count() }).from(work).where(inArray(work.workspaceId, wsIds))),
    proposals: await wsCount(() => db.select({ n: count() }).from(proposals).where(inArray(proposals.workspaceId, wsIds))),
    proposalDecisions: await wsCount(() => db.select({ n: count() }).from(proposalDecisions).where(inArray(proposalDecisions.workspaceId, wsIds))),
    revisions: await wsCount(() => db.select({ n: count() }).from(revisions).where(inArray(revisions.workspaceId, wsIds))),
    expenses: await wsCount(() => db.select({ n: count() }).from(expenses).where(inArray(expenses.workspaceId, wsIds))),
    aiAlerts: await wsCount(() => db.select({ n: count() }).from(aiAlerts).where(inArray(aiAlerts.workspaceId, wsIds))),
    aiCalls: await countTable(db, db.select({ n: count() }).from(aiCalls).where(aiWhere)),
    aiWhere,
  };
}

async function main() {
  const { email, target, dry, url } = parseArgs(process.argv.slice(2));
  const { db, pool } = createDb(url);
  try {
    await assertAgentkitDatabase(pool);
    const dbName = (await pool.query<{ db: string }>('select current_database() as db')).rows[0].db;
    if (!EXPECTED_DBS[target].includes(dbName)) {
      throw new Error(`Expected database ${EXPECTED_DBS[target].join(' or ')} for "${target}", got "${dbName}".`);
    }

    const matchedUsers = await db
      .select({ id: users.id, email: users.email, name: users.name, createdAt: users.createdAt })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`);

    if (!matchedUsers.length) {
      console.log(`No user found for ${email} in ${dbName}.`);
      return;
    }

    const userIds = matchedUsers.map(u => u.id);
    const ownedWorkspaces = await db
      .select({ id: workspaces.id, name: workspaces.name, owner: workspaces.owner, createdAt: workspaces.createdAt })
      .from(workspaces)
      .where(inArray(workspaces.ownerUserId, userIds));
    const wsIds = ownedWorkspaces.map(w => w.id);

    const draftSessions = (await db
      .selectDistinct({ sessionIdHash: onboardingDrafts.sessionIdHash })
      .from(onboardingDrafts)
      .where(and(inArray(onboardingDrafts.userId, userIds), isNotNull(onboardingDrafts.sessionIdHash))))
      .map(r => r.sessionIdHash!)
      .filter(Boolean);

    const { aiWhere, ...beforeCounts } = await collectCounts(db, userIds, wsIds, draftSessions);
    console.log('Target:', { db: dbName, target, dryRun: dry });
    console.log('Matched users:', matchedUsers);
    console.log('Owned workspaces:', ownedWorkspaces);
    console.log('Draft sessions linked:', draftSessions.length);
    console.log('Row counts:', beforeCounts);

    if (dry) {
      console.log('Dry run — no rows deleted.');
      return;
    }

    const beforeTotalUsers = await countTable(db, db.select({ n: count() }).from(users));
    const txResult = await db.transaction(async tx => {
      const deletedAi = await tx.delete(aiCalls).where(aiWhere).returning({ id: aiCalls.id });
      const deletedUsers = await tx
        .delete(users)
        .where(and(inArray(users.id, userIds), sql`lower(${users.email}) = ${email}`))
        .returning({ id: users.id, email: users.email });
      if (deletedUsers.length !== matchedUsers.length) {
        throw new Error(`Expected ${matchedUsers.length} user(s) deleted, got ${deletedUsers.length}.`);
      }
      return { aiCallsDeleted: deletedAi.length, usersDeleted: deletedUsers };
    });

    const afterTotalUsers = await countTable(db, db.select({ n: count() }).from(users));
    const { aiWhere: _w, ...remaining } = await collectCounts(db, userIds, wsIds, draftSessions);
    console.log('Deleted:', txResult);
    console.log('Verification:', { db: dbName, beforeTotalUsers, afterTotalUsers, remaining });
  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error((err as Error).message);
  process.exit(1);
});
