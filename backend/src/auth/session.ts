import '@fastify/cookie';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client';
import { onboardingDrafts, rateLimits, sessions, siteReadsCache, users } from '../db/schema';
import { randomToken, sha256 } from '../crypto';

export const SESSION_COOKIE = 'wk_sid';
const DAY = 86_400_000;
const TTL = 30 * DAY;

export type Session = { idHash: string; userId: string | null };
export type SessionUser = { id: string; email: string; name: string; pictureUrl: string | null };

function setCookie(reply: FastifyReply, value: string, secure: boolean) {
  reply.setCookie(SESSION_COOKIE, value, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: TTL / 1000 });
}

/** Reads the session from the cookie. Slides the expiry at most once a day. */
export async function readSession(db: Db, request: FastifyRequest): Promise<Session | undefined> {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw || raw.length > 100) return undefined;
  const idHash = sha256(raw);
  const [row] = await db.select().from(sessions).where(and(eq(sessions.idHash, idHash), gt(sessions.expiresAt, new Date())));
  if (!row) return undefined;
  if (Date.now() - row.lastSeenAt.getTime() > DAY) {
    await db.update(sessions).set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + TTL) }).where(eq(sessions.idHash, idHash));
  }
  return { idHash, userId: row.userId };
}

/** The current session, creating an anonymous one when there is none. */
export async function ensureSession(db: Db, request: FastifyRequest, reply: FastifyReply, secure: boolean): Promise<Session> {
  const existing = await readSession(db, request);
  if (existing) return existing;
  const raw = randomToken();
  const idHash = sha256(raw);
  await db.insert(sessions).values({ idHash, expiresAt: new Date(Date.now() + TTL) });
  setCookie(reply, raw, secure);
  return { idHash, userId: null };
}

/** Sign-in: replaces the session id (prevents fixation), attaches the user, and carries the open draft across. */
export async function rotateSession(db: Db, reply: FastifyReply, old: Session | undefined, userId: string, secure: boolean): Promise<Session> {
  const raw = randomToken();
  const idHash = sha256(raw);
  await db.transaction(async tx => {
    await tx.insert(sessions).values({ idHash, userId, expiresAt: new Date(Date.now() + TTL) });
    if (old) {
      await tx.update(onboardingDrafts).set({ sessionIdHash: idHash, userId, updatedAt: new Date() })
        .where(and(eq(onboardingDrafts.sessionIdHash, old.idHash), isNull(onboardingDrafts.closedAt), isNull(onboardingDrafts.workspaceId)));
      await tx.delete(sessions).where(eq(sessions.idHash, old.idHash));
    }
  });
  setCookie(reply, raw, secure);
  return { idHash, userId };
}

export async function endSession(db: Db, reply: FastifyReply, session: Session | undefined) {
  if (session) await db.delete(sessions).where(eq(sessions.idHash, session.idHash));
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

export async function userFor(db: Db, session: Session | undefined): Promise<SessionUser | undefined> {
  if (!session?.userId) return undefined;
  const [u] = await db.select({ id: users.id, email: users.email, name: users.name, pictureUrl: users.pictureUrl }).from(users).where(eq(users.id, session.userId));
  return u;
}

/** Deletes expired sessions and anonymous drafts nobody touched for 30 days. Cheap; called occasionally. */
export async function sweepExpired(db: Db) {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.delete(onboardingDrafts).where(and(isNull(onboardingDrafts.userId), lt(onboardingDrafts.updatedAt, new Date(Date.now() - TTL))));
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(Date.now() - DAY)));
  await db.delete(siteReadsCache).where(lt(siteReadsCache.fetchedAt, new Date(Date.now() - DAY)));
}
