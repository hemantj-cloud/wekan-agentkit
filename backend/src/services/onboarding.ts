import { and, desc, eq, isNull } from 'drizzle-orm';
import { allowedStage, blankDraft, hostOf, normalizeDraft, saveDraft, DraftSchema, type Draft, type SiteRead } from '@agentkit/domain';
import type { Db } from '../db/client';
import { onboardingDrafts, workspaces } from '../db/schema';
import { conflict, unauthorized } from '../errors';
import type { Session, SessionUser } from '../auth/session';
import { loadWorkspace, persistChanges } from './workspace';

type Row = typeof onboardingDrafts.$inferSelect;

const openDraftFor = (session: Session) => and(eq(onboardingDrafts.sessionIdHash, session.idHash), isNull(onboardingDrafts.closedAt), isNull(onboardingDrafts.workspaceId));

export async function findOpenDraft(db: Db, session: Session): Promise<Row | undefined> {
  const [row] = await db.select().from(onboardingDrafts).where(openDraftFor(session)).orderBy(desc(onboardingDrafts.updatedAt)).limit(1);
  return row;
}

const toDraft = (row: Row): Draft => normalizeDraft({ ...(row.data as Draft), activeMs: row.activeMs });

export async function getOrCreateDraft(db: Db, session: Session): Promise<Draft> {
  const row = await findOpenDraft(db, session);
  if (row) return toDraft(row);
  const draft = blankDraft();
  await db.insert(onboardingDrafts).values({ sessionIdHash: session.idHash, userId: session.userId, stage: draft.stage, data: draft });
  return draft;
}

/**
 * Stores the client's draft after checking it. The server owns three things the client can't forge:
 * the homepage read (only the site-read endpoint sets it), measured time (only grows by a bounded delta), and the stage guard.
 */
export async function putDraft(db: Db, session: Session, incoming: Draft, activeMsDelta: number): Promise<Draft> {
  const row = await findOpenDraft(db, session);
  const current = row ? toDraft(row) : blankDraft();
  const draft = normalizeDraft(structuredClone(incoming));
  const sameHost = hostOf(draft.client.website) === hostOf(current.client.website);
  draft.client.site = sameHost ? current.client.site : undefined;
  draft.activeMs = current.activeMs + Math.max(0, Math.min(activeMsDelta, 60_000));
  draft.startedAt = current.startedAt;
  draft.updatedAt = new Date().toISOString();
  if (!allowedStage(draft, draft.stage)) throw conflict('STAGE_NOT_ALLOWED', 'Finish the earlier steps first.');
  DraftSchema.parse(draft);
  if (row) await db.update(onboardingDrafts).set({ stage: draft.stage, data: draft, activeMs: draft.activeMs, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
  else await db.insert(onboardingDrafts).values({ sessionIdHash: session.idHash, userId: session.userId, stage: draft.stage, data: draft, activeMs: draft.activeMs });
  return draft;
}

export async function restartDraft(db: Db, session: Session): Promise<Draft> {
  await db.update(onboardingDrafts).set({ closedAt: new Date() }).where(openDraftFor(session));
  return getOrCreateDraft(db, session);
}

/** Attaches a homepage read to the open draft when it is for the draft's current website. */
export async function attachSite(db: Db, session: Session, site: SiteRead, host: string) {
  const row = await findOpenDraft(db, session);
  if (!row) return;
  const draft = toDraft(row);
  if (hostOf(draft.client.website) !== host) return;
  draft.client.site = site;
  draft.updatedAt = new Date().toISOString();
  await db.update(onboardingDrafts).set({ data: draft, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
}

export type SaveResult = { workspaceId: string; clientId: string; workId: string | null; redirect: string };

/** Turns the draft into the user's workspace, client and solution. Idempotent: a repeated save returns the first result. */
export async function saveOnboarding(db: Db, session: Session, user: SessionUser | undefined, details: { agencyName: string; ownerName: string }): Promise<SaveResult> {
  if (!user) throw unauthorized('Sign in with Google to save your workspace.');
  return db.transaction(async tx => {
    const [already] = await tx.select().from(onboardingDrafts)
      .where(and(eq(onboardingDrafts.userId, user.id), isNull(onboardingDrafts.workspaceId)))
      .orderBy(desc(onboardingDrafts.updatedAt)).limit(1);
    const [existingWs] = await tx.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id));
    if (already?.closedAt && already.savedClientId && existingWs) {
      return { workspaceId: existingWs.id, clientId: already.savedClientId, workId: already.savedWorkId, redirect: already.savedWorkId ? '/solutions/' + already.savedWorkId + '/build?welcome' : '/clients/' + already.savedClientId };
    }
    const [row] = await tx.select().from(onboardingDrafts).where(openDraftFor(session)).for('update');
    if (!row) throw conflict('NO_DRAFT', 'There is nothing to save yet.');
    const draft = toDraft(row);
    if (!allowedStage(draft, 'save') || !draft.client.name.trim()) throw conflict('STAGE_NOT_ALLOWED', 'Finish the earlier steps first.');
    const ws = existingWs ?? (await tx.insert(workspaces).values({ ownerUserId: user.id, name: details.agencyName, owner: details.ownerName || user.name }).returning())[0];
    if (existingWs) await tx.update(workspaces).set({ name: details.agencyName, owner: details.ownerName || existingWs.owner, updatedAt: new Date() }).where(eq(workspaces.id, ws.id));
    const before = (await loadWorkspace(tx, ws.id))!;
    const after = structuredClone(before);
    const dest = saveDraft(after, draft);
    await persistChanges(tx, ws.id, before, after);
    const workId = dest.startsWith('solutions/') ? dest.split('/')[1].split('?')[0] : null;
    const clientId = workId ? after.work.find(w => w.id === workId)!.clientId : dest.split('/')[1];
    await tx.update(onboardingDrafts).set({ closedAt: new Date(), userId: user.id, savedClientId: clientId, savedWorkId: workId, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
    return { workspaceId: ws.id, clientId, workId, redirect: '/' + dest };
  });
}
