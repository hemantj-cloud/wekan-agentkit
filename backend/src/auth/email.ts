import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { emailCodes, users } from '../db/schema';
import { badRequest, HttpError } from '../errors';
import type { Deps } from '../server';
import { limit } from '../services/rateLimit';
import { ensureSession, readSession, rotateSession } from './session';

const start = z.object({ email: z.string().trim().email().max(254).toLowerCase() });
const verify = start.extend({ code: z.string().regex(/^\d{6}$/) });

export function emailRoutes(app: FastifyInstance, { db, env, sendCode }: Deps, secure: boolean) {
  const digest = (...values: string[]) => createHmac('sha256', env.SESSION_SECRET).update(JSON.stringify(values)).digest('hex');
  app.post('/api/auth/email/start', async (req, reply) => {
    const { email } = start.parse(req.body);
    const { idHash: session } = await ensureSession(db, req, reply, secure);
    await limit(db, 'email-ip:' + digest(req.ip), 30, 3600000);
    await limit(db, 'email-session:' + session, 10, 3600000);
    await limit(db, 'resend:' + digest(email), 1, 60000);
    await limit(db, 'email:' + digest(email), 5, 3600000);
    const code = String(randomInt(100000, 1000000));
    const data = { session, digest: digest(session, email, code), expiresAt: new Date(Date.now() + 600000), attempts: 0 };
    await db.insert(emailCodes).values(data).onConflictDoUpdate({ target: emailCodes.session, set: data });
    try {
      if (sendCode) await sendCode(email, code);
      else {
        if (!env.EMAIL_ENDPOINT || !env.EMAIL_TOKEN || !env.EMAIL_FROM) throw new Error();
        const response = await fetch(env.EMAIL_ENDPOINT, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { Authorization: 'Bearer ' + env.EMAIL_TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject: 'Your WeKan AI Studios sign-in code',
            text: 'Your code is ' + code + '. It expires in ten minutes. Never share this code.' }),
        });
        if (!response.ok) throw new Error();
      }
    } catch {
      await db.delete(emailCodes).where(eq(emailCodes.digest, data.digest));
      throw new HttpError(503, 'DELIVERY_FAILED', 'Couldn’t send the code. Retry in a minute or use Google.');
    }
    return { ok: true };
  });

  app.post('/api/auth/email/verify', async (req, reply) => {
    const { email, code } = verify.parse(req.body);
    const old = await readSession(db, req);
    const invalid = badRequest('Incorrect or expired code. Try again or request a new code.');
    if (!old) throw invalid;
    const user = await db.transaction(async tx => {
      // Lock and debit the attempt even on a mismatch. A successful attempt consumes the row.
      const [row] = await tx.update(emailCodes).set({ attempts: sql`attempts + 1` })
        .where(and(eq(emailCodes.session, old.idHash), gt(emailCodes.expiresAt, new Date()), lt(emailCodes.attempts, 5))).returning();
      if (!row || !timingSafeEqual(Buffer.from(row.digest), Buffer.from(digest(old.idHash, email, code)))) return;
      await tx.delete(emailCodes).where(eq(emailCodes.session, old.idHash));
      await tx.insert(users).values({ email, name: email.split('@')[0] }).onConflictDoNothing();
      const [account] = await tx.update(users).set({ lastLoginAt: new Date() }).where(sql`lower(users.email) = ${email}`).returning();
      return account;
    });
    if (!user) throw invalid;
    await rotateSession(db, reply, old, user.id, secure);
    return { ok: true };
  });
}
