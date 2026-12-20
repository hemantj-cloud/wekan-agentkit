import { emailRoutes } from './auth/email';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { ZodError } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { MeResponse, PutDraftRequest, SaveRequest, SiteReadRequest, hostOf, inferName } from '@agentkit/domain';
import type { Db } from './db/client';
import { users, workspaces } from './db/schema';
import { HttpError, badRequest } from './errors';
import { SESSION_COOKIE, ensureSession, endSession, readSession, rotateSession, sweepExpired, userFor } from './auth/session';
import { sha256 } from './crypto';
import { timingSafeEqual } from 'node:crypto';
import { OAUTH_COOKIE, authorization, exchange, readState, safeReturnTo } from './auth/google';
import { workspaceRoutes } from './routes/workspace';
import { clientRoutes } from './routes/clients';
import { workRoutes } from './routes/work';
import { projectRoutes } from './routes/projects';
import { billingRoutes } from './routes/billing';
import { attachSite, findOpenDraft, getOrCreateDraft, putDraft, restartDraft, saveOnboarding } from './services/onboarding';
import { limit } from './services/rateLimit';
import { readContextPage, readSite } from './services/siteReader';
import { cachedRead } from './services/siteCache';
import type { Env } from './config/env';
import type { SiteRead } from '@agentkit/domain';
import { aiService, defaultProvider, type Ai } from './ai/service';
import type { Provider } from './ai/provider';
import { interpret, retryInput } from './ai/interpret';
import { aiRoutes } from './routes/ai';
import { projectAiRoutes } from './routes/projectAi';
import { draftAi } from './routes/draftAi';
import { demoAi } from './routes/demoAi';

export type Deps = {
  db: Db;
  env: Env;
  /** Injected in tests to avoid real network calls. */
  readSite?: (url: string) => Promise<SiteRead>;
  sendCode?: (email: string, code: string) => Promise<void>;
  googleFetch?: typeof fetch;
  /** Mutations allowed per session per minute (lowered in tests). */
  mutationLimit?: number;
  /** The model provider; tests inject the fake one (D25). Default: OpenRouter when OPENROUTER_API_KEY and AI_MODEL are set. */
  aiProvider?: Provider;
  /** Set by buildServer. */
  ai?: Ai;
};

const VERSION = '0.1.0';

export function buildServer(deps: Deps) {
  const { db, env } = deps;
  const secure = env.NODE_ENV === 'production';
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'] },
    trustProxy: true,
    bodyLimit: 1_000_000,
  });
  deps.ai = aiService(db, env, 'aiProvider' in deps ? deps.aiProvider : defaultProvider(env), app.log);
  app.register(cookie);
  // Accept an empty JSON body (e.g. POST /restart) instead of failing with 400.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    if (!body) return done(null, {});
    try { done(null, JSON.parse(body as string)); } catch (error) { (error as { statusCode?: number }).statusCode = 400; done(error as Error, undefined); }
  });

  // CSRF: mutating requests must carry a custom header, which cross-site forms can't send. The cookie is SameSite=Lax as well.
  const mutating = (m: string) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m);
  app.addHook('onRequest', async (request) => {
    if (mutating(request.method) && request.headers['x-requested-with'] !== 'agentkit') {
      throw new HttpError(403, 'CSRF', 'Request blocked.');
    }
  });
  // Every mutation counts against a per-session (or, without a cookie, per-IP) budget. Kept in Postgres so it holds across instances.
  app.addHook('preHandler', async (request) => {
    if (!mutating(request.method)) return;
    const raw = request.cookies[SESSION_COOKIE];
    await limit(db, 'mut:' + (raw && raw.length <= 100 ? sha256(raw) : 'ip:' + request.ip), deps.mutationLimit ?? 120, 60_000);
  });
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    // The API only serves JSON: nothing may frame, script or load from it.
    reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cross-Origin-Resource-Policy', 'same-origin');
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) return reply.status(error.status).send({ error: { code: error.code, message: error.message, ...error.extra } });
    if (error instanceof ZodError) return reply.status(400).send({ error: { code: 'INVALID', message: 'Some details were not valid: ' + error.issues.slice(0, 3).map(i => i.path.join('.') + ' ' + i.message).join('; ') } });
    if ((error as { statusCode?: number }).statusCode && (error as { statusCode: number }).statusCode < 500) {
      return reply.status((error as { statusCode: number }).statusCode).send({ error: { code: 'BAD_REQUEST', message: error.message } });
    }
    request.log.error(error);
    return reply.status(500).send({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Try again.' } });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Not found.' } }));

  const sessionOf = (req: FastifyRequest, reply: FastifyReply) => ensureSession(db, req, reply, secure);
  const google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, redirectUri: env.GOOGLE_REDIRECT_URI, secret: env.SESSION_SECRET };

  /* ---------- health ---------- */
  app.get('/api/health', async () => {
    let dbState: 'up' | 'down' = 'up';
    try { await db.execute(sql`select 1`); } catch { dbState = 'down'; }
    return { ok: dbState === 'up', db: dbState, version: VERSION };
  });

  emailRoutes(app, deps, secure);
  app.get('/api/auth/me', async (req) => {
    const session = await readSession(db, req);
    const user = await userFor(db, session);
    const [ws] = user ? await db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id)) : [];
    const open = session ? await findOpenDraft(db, session) : undefined;
    return MeResponse.parse({
      user: user ? { id: user.id, email: user.email, name: user.name, picture: user.pictureUrl } : null,
      workspace: ws ? { id: ws.id, name: ws.name, owner: ws.owner } : null,
      openDraft: open ? { stage: open.stage, empty: !((open.data as { client?: { name?: string; website?: string } }).client?.name || (open.data as { client?: { website?: string } }).client?.website) } : null,
    });
  });

  app.get('/api/auth/google/start', async (req, reply) => {
    const session = await sessionOf(req, reply);
    await limit(db, 'auth:' + session.idHash, 20, 60_000);
    const { url, cookie: value } = authorization(google, safeReturnTo((req.query as { returnTo?: string }).returnTo));
    reply.setCookie(OAUTH_COOKIE, value, { httpOnly: true, secure, sameSite: 'lax', path: '/api/auth', maxAge: 600 });
    return reply.redirect(url, 302);
  });

  app.get('/api/auth/google/callback', async (req, reply) => {
    const q = req.query as { code?: string; state?: string; error?: string };
    const state = readState(req.cookies[OAUTH_COOKIE], q.state, env.SESSION_SECRET);
    reply.clearCookie(OAUTH_COOKIE, { path: '/api/auth' });
    const back = state?.returnTo ?? '/start/save';
    const fail = (why: string) => reply.redirect(back.split('?')[0] + '?error=' + why, 302);
    if (q.error) return fail('signin_cancelled');
    if (!state || !q.code) return fail('signin_failed');
    try {
      const profile = await exchange(google, q.code, state.verifier, deps.googleFetch);
      const fields = { email: profile.email.toLowerCase(), name: profile.name, pictureUrl: profile.picture, lastLoginAt: new Date() };
      const [user] = await db.transaction(async tx => {
        const existing = await tx.update(users).set(fields).where(eq(users.googleSub, profile.sub)).returning();
        if (existing.length) return existing;
        await tx.insert(users).values({ googleSub: profile.sub, ...fields }).onConflictDoNothing();
        return tx.update(users).set({ ...fields, googleSub: profile.sub })
          .where(sql`lower(users.email) = ${fields.email} and (users.google_sub is null or users.google_sub = ${profile.sub})`).returning();
      });
      if (!user) return fail('signin_failed');
      const old = await readSession(db, req);
      await rotateSession(db, reply, old, user.id, secure);
      if (Math.random() < 0.05) sweepExpired(db).catch(() => {});
      return reply.redirect(back, 302);
    } catch (error) {
      req.log.warn({ err: (error as Error).message }, 'google sign-in failed');
      return fail('signin_failed');
    }
  });

  /** Vercel Cron (daily): expired sessions, stale anonymous drafts and old rate-limit windows. */
  app.get('/api/cron/cleanup', async (req, reply) => {
    const expected = env.CRON_SECRET ? Buffer.from('Bearer ' + env.CRON_SECRET) : undefined;
    const given = Buffer.from(String(req.headers.authorization ?? ''));
    if (!expected || given.length !== expected.length || !timingSafeEqual(given, expected)) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
    await sweepExpired(db);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await endSession(db, reply, await readSession(db, req));
    return reply.status(204).send();
  });

  /* ---------- onboarding ---------- */
  app.get('/api/onboarding', async (req, reply) => {
    const session = await sessionOf(req, reply);
    return { draft: await getOrCreateDraft(db, session) };
  });

  app.put('/api/onboarding', async (req, reply) => {
    const body = PutDraftRequest.parse(req.body);
    const session = await sessionOf(req, reply);
    return { draft: await putDraft(db, session, body.draft as never, body.activeMsDelta) };
  });

  app.post('/api/onboarding/restart', async (req, reply) => {
    const session = await sessionOf(req, reply);
    return { draft: await restartDraft(db, session) };
  });

  app.post('/api/context/page', async (req, reply) => {
    const { url } = SiteReadRequest.parse(req.body);
    if (!/^https?:\/\//i.test(url) || url.length > 300) throw badRequest('Enter a public web page address.');
    const session = await sessionOf(req, reply);
    await limit(db, 'context:' + session.idHash, 10, 60_000);
    try {
      return { text: await readContextPage(url) };
    } catch {
      throw badRequest('Could not read this public page. Paste the relevant text or attach a document instead.');
    }
  });

  app.post('/api/onboarding/site-read', async (req, reply) => {
    const { url, retry, refresh } = SiteReadRequest.parse(req.body);
    const host = hostOf(url);
    if (!host) throw badRequest('That doesn’t look like a website address.');
    const session = await sessionOf(req, reply);
    await limit(db, 'site:' + session.idHash, 10, 60_000);
    const user = session.userId ? await userFor(db, session) : undefined;
    const [ws] = user ? await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerUserId, user.id)) : [];
    const read = retry ? retryInput((await getOrCreateDraft(db, session)).client, host) : refresh ? await (deps.readSite ?? readSite)(host) : await cachedRead(db, host, deps.readSite ?? readSite);
    const site = await interpret(deps.ai, read, inferName(read, url), { sessionHash: session.idHash, ip: req.ip, userId: user?.id, email: user?.email, workspaceId: ws?.id });
    await attachSite(db, session, site, host, retry);
    return { site };
  });

  /** D32 (`AI_MODE=full`): opportunity order and suggested capabilities on the draft; anonymous calls follow the anonymous caps. */
  app.post('/api/onboarding/ai/:feature', async (req, reply) => {
    const session = await sessionOf(req, reply);
    const user = session.userId ? await userFor(db, session) : undefined;
    const [ws] = user ? await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerUserId, user.id)) : [];
    return draftAi(deps.ai, await getOrCreateDraft(db, session), (req.params as { feature: string }).feature, req.body, { sessionHash: session.idHash, ip: req.ip, userId: user?.id, email: user?.email, workspaceId: ws?.id });
  });

  /** The product experience's AI (typed demo messages, questions about a solution), signed in or not. */
  app.post('/api/demo/ai/:feature', async (req, reply) => {
    const session = await sessionOf(req, reply);
    const user = session.userId ? await userFor(db, session) : undefined;
    const [ws] = user ? await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerUserId, user.id)) : [];
    return demoAi(deps.ai, (req.params as { feature: string }).feature, req.body, { sessionHash: session.idHash, ip: req.ip, userId: user?.id, email: user?.email, workspaceId: ws?.id });
  });

  app.post('/api/onboarding/save', async (req, reply) => {
    const body = SaveRequest.parse(req.body);
    const session = await sessionOf(req, reply);
    return saveOnboarding(db, session, await userFor(db, session), body);
  });

  /* ---------- workspace (Phase 2) ---------- */
  workspaceRoutes(app, deps);
  clientRoutes(app, deps);
  workRoutes(app, deps);
  projectRoutes(app, deps);
  billingRoutes(app, deps);
  aiRoutes(app, deps);
  projectAiRoutes(app, deps);

  return app;
}

