import { and, desc, eq, isNull, type SQL } from 'drizzle-orm';
import { allowedStage, blankClient, blankDraft, normalizeWorkspace, hostOf, mapLegacyDraft, normalizeDraft, saveDraft, DraftSchema, type Draft, type SiteRead, type Workspace } from '@agentkit/domain';
import { SAMPLE_HOST, SAMPLE_NAME, sampleRead } from './sample';
import type { Db } from '../db/client';
import { onboardingDrafts, workspaces } from '../db/schema';
import { conflict, notFound, unauthorized } from '../errors';
import type { Session, SessionUser } from '../auth/session';
import { loadWorkspace, mutate, persistChanges } from './workspace';

type Row = typeof onboardingDrafts.$inferSelect;

const openDraftFor = (session: Session) => and(eq(onboardingDrafts.sessionIdHash, session.idHash), isNull(onboardingDrafts.closedAt), isNull(onboardingDrafts.workspaceId))!;

/** Which draft a request works on: the session's onboarding draft, or a workspace's "add a client" intake. */
export type DraftScope = { where: SQL; values: { sessionIdHash?: string | null; userId?: string | null; workspaceId?: string | null } };
export const sessionScope = (session: Session): DraftScope => ({ where: openDraftFor(session), values: { sessionIdHash: session.idHash, userId: session.userId } });
/** One open intake per workspace, shared by the founder's devices. */
export const intakeScope = (workspaceId: string, userId: string): DraftScope => ({ where: and(eq(onboardingDrafts.workspaceId, workspaceId), isNull(onboardingDrafts.closedAt))!, values: { workspaceId, userId } });
const scopeOf = (s: Session | DraftScope): DraftScope => 'where' in s ? s : sessionScope(s);

export async function findOpenDraft(db: Db, scope: Session | DraftScope): Promise<Row | undefined> {
  const [row] = await db.select().from(onboardingDrafts).where(scopeOf(scope).where).orderBy(desc(onboardingDrafts.updatedAt)).limit(1);
  return row;
}

const toDraft = (row: Row): Draft => mapLegacyDraft(normalizeDraft({ ...(row.data as Draft), activeMs: row.activeMs })).draft;

export async function getOrCreateDraft(db: Db, scope: Session | DraftScope): Promise<Draft> {
  const row = await findOpenDraft(db, scope);
  if (row) return toDraft(row);
  const draft = blankDraft();
  await db.insert(onboardingDrafts).values({ ...scopeOf(scope).values, stage: draft.stage, data: draft });
  return draft;
}

/**
 * Stores the client's draft after checking it. The server owns three things the client can't forge:
 * the homepage read (only the site-read endpoint sets it), measured time (only grows by a bounded delta), and the stage guard.
 */
export async function putDraft(db: Db, scope: Session | DraftScope, incoming: Draft, activeMsDelta: number): Promise<Draft> {
  const row = await findOpenDraft(db, scope);
  const current = row ? toDraft(row) : blankDraft();
  // A tab still open from before the kit catalogue (D26) saves retired ids; they are mapped, never stored (M47).
  const draft = mapLegacyDraft(normalizeDraft(structuredClone(incoming))).draft;
  const sameHost = hostOf(draft.client.website) === hostOf(current.client.website);
  draft.client.site = sameHost ? current.client.site : undefined;
  // Only the server starts the sample business (startSample); it stays the sample until the website changes.
  draft.client.sample = Boolean(current.client.sample && sameHost) || undefined;
  draft.activeMs = current.activeMs + Math.max(0, Math.min(activeMsDelta, 60_000));
  draft.startedAt = current.startedAt;
  draft.updatedAt = new Date().toISOString();
  if (!allowedStage(draft, draft.stage)) throw conflict('STAGE_NOT_ALLOWED', 'Finish the earlier steps first.');
  DraftSchema.parse(draft);
  if (row) await db.update(onboardingDrafts).set({ stage: draft.stage, data: draft, activeMs: draft.activeMs, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
  else await db.insert(onboardingDrafts).values({ ...scopeOf(scope).values, stage: draft.stage, data: draft, activeMs: draft.activeMs });
  return draft;
}

export async function restartDraft(db: Db, scope: Session | DraftScope): Promise<Draft> {
  await db.update(onboardingDrafts).set({ closedAt: new Date() }).where(scopeOf(scope).where);
  return getOrCreateDraft(db, scope);
}

/** Starts the labelled sample business (Path B): its prepared read is set here, never fetched, and it is never saved as a client. */
export async function startSample(db: Db, scope: Session | DraftScope): Promise<Draft> {
  const row = await findOpenDraft(db, scope);
  const current = row ? toDraft(row) : blankDraft();
  const draft: Draft = { ...blankDraft(), startedAt: current.startedAt, activeMs: current.activeMs, stage: 'reading',
    client: { ...blankClient(), name: SAMPLE_NAME, website: SAMPLE_HOST, sample: true, site: sampleRead() } };
  if (row) await db.update(onboardingDrafts).set({ stage: draft.stage, data: draft, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
  else await db.insert(onboardingDrafts).values({ ...scopeOf(scope).values, stage: draft.stage, data: draft, activeMs: draft.activeMs });
  return draft;
}

/** Attaches a homepage read to the open draft when it is for the draft's current website. */
export async function attachSite(db: Db, scope: Session | DraftScope, site: SiteRead, host: string) {
  const row = await findOpenDraft(db, scope);
  if (!row) return;
  const draft = toDraft(row);
  if (hostOf(draft.client.website) !== host || draft.client.sample) return;
  draft.client.site = site;
  draft.updatedAt = new Date().toISOString();
  await db.update(onboardingDrafts).set({ data: draft, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
}

export type SaveResult = { workspaceId: string; clientId: string | null; workId: string | null; projectId: string | null; redirect: string };

/**
 * v34's save: one project per kept opportunity, opening at Discovery (Path A). The sample business saves nothing and opens
 * New project for a real client (Path B).
 */
function saveInto(s: Workspace, draft: Draft, origin: 'onboarding' | 'workspace') {
  if (draft.client.sample) return { clientId: null, workId: null, projectId: null, redirect: '/projects/new' + (origin === 'onboarding' ? '?first' : '') };
  const dest = saveDraft(s, draft, origin);
  const projectId = dest.startsWith('projects/') ? dest.split('/')[1].split('?')[0] : null;
  const p = projectId ? s.projects!.find(x => x.id === projectId) : undefined;
  const clientId = p ? p.clientId : dest.split('/')[1];
  return { clientId, workId: p?.componentIds[0] ?? null, projectId, redirect: '/' + dest };
}
const redirectFor = (projectId: string | null | undefined, clientId: string | null) => projectId ? '/projects/' + projectId + '?resumed' : clientId ? '/clients/' + clientId : '/projects/new?first';

/** Turns the draft into the user's workspace, client and solution. Idempotent: a repeated save returns the first result. */
export async function saveOnboarding(db: Db, session: Session, user: SessionUser | undefined, details: { agencyName: string; ownerName: string }): Promise<SaveResult> {
  if (!user) throw unauthorized('Sign in with Google to save your workspace.');
  return db.transaction(async tx => {
    const [already] = await tx.select().from(onboardingDrafts)
      .where(and(eq(onboardingDrafts.userId, user.id), isNull(onboardingDrafts.workspaceId)))
      .orderBy(desc(onboardingDrafts.updatedAt)).limit(1);
    const [existingWs] = await tx.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id));
    if (already?.closedAt && existingWs) {
      // A repeated save (another tab, a double click) opens what the first one made.
      const projectId = already.savedWorkId ? (await loadWorkspace(tx, existingWs.id))!.work.find(w => w.id === already.savedWorkId)?.projectId ?? 'p-' + already.savedWorkId : null;
      return { workspaceId: existingWs.id, clientId: already.savedClientId, workId: already.savedWorkId, projectId, redirect: redirectFor(projectId, already.savedClientId) };
    }
    const [row] = await tx.select().from(onboardingDrafts).where(openDraftFor(session)).for('update');
    if (!row) throw conflict('NO_DRAFT', 'There is nothing to save yet.');
    const draft = toDraft(row);
    if (!allowedStage(draft, 'save')) throw conflict('STAGE_NOT_ALLOWED', 'Finish the earlier steps first.');
    const ws = existingWs ?? (await tx.insert(workspaces).values({ ownerUserId: user.id, name: details.agencyName, owner: details.ownerName || user.name }).returning())[0];
    if (existingWs) await tx.update(workspaces).set({ name: details.agencyName, owner: details.ownerName || existingWs.owner, updatedAt: new Date() }).where(eq(workspaces.id, ws.id));
    const before = (await loadWorkspace(tx, ws.id, { raw: true }))!;
    const after = normalizeWorkspace(structuredClone(before));
    const out = saveInto(after, draft, 'onboarding');
    normalizeWorkspace(after);
    await persistChanges(tx, ws.id, before, after);
    await tx.update(onboardingDrafts).set({ closedAt: new Date(), userId: user.id, savedClientId: out.clientId, savedWorkId: out.workId, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
    return { workspaceId: ws.id, ...out };
  });
}

/** Saves the workspace intake: the client (merged with an existing one on the same website) and the chosen solution. No sign-in step. */
export async function saveIntake(db: Db, workspaceId: string, userId: string) {
  const scope = intakeScope(workspaceId, userId);
  const row = await findOpenDraft(db, scope);
  if (!row) throw notFound('There is no client being added.');
  const draft = toDraft(row);
  if (!allowedStage(draft, 'save')) throw conflict('STAGE_NOT_ALLOWED', 'Finish the earlier steps first.');
  const { result, state } = await mutate(db, workspaceId, async (s, tx) => {
    const out = saveInto(s, draft, 'workspace');
    await tx.update(onboardingDrafts).set({ closedAt: new Date(), savedClientId: out.clientId, savedWorkId: out.workId, updatedAt: new Date() }).where(eq(onboardingDrafts.id, row.id));
    return out;
  });
  return { ...result, state };
}
