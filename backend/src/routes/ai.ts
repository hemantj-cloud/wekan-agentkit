import type { FastifyInstance } from 'fastify';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { Deps } from '../server';
import { aiAlerts, aiCalls } from '../db/schema';
import { requireWorkspace } from '../services/workspace';
import { isPreview } from '../ai/service';
import { enabledTasks } from '../ai/modes';
import { readSession, userFor } from '../auth/session';
import { workspaces } from '../db/schema';

/**
 * Read-only AI usage for the signed-in workspace (D27): token totals this month per day, per project and per feature, the
 * provider's cost as a reference, the cap and the alerts logged. No price is built on it.
 */
export function aiRoutes(app: FastifyInstance, { db, env, ai }: Deps) {
  /** The AI mode (D32) and the tasks that can call the model right now for this visitor, so screens only offer what's on. */
  app.get('/api/ai/mode', async req => {
    const model = Boolean(ai?.provider && ai?.model);
    // Without a workspace the model runs only when anonymous calls are on, so screens don't claim AI that won't run.
    const user = env.AI_ANON_ENABLED === '1' ? undefined : await userFor(db, await readSession(db, req).catch(() => undefined)).catch(() => undefined);
    const [ws] = user ? await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerUserId, user.id)) : [];
    const allowed = env.AI_ANON_ENABLED === '1' || Boolean(ws);
    return { mode: env.AI_MODE, model, tasks: model && allowed ? enabledTasks(env.AI_MODE) : [] };
  });

  app.get('/api/ai/usage', async req => {
    const { user, ws } = await requireWorkspace(db, req);
    const d = new Date(); const since = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const where = and(eq(aiCalls.workspaceId, ws.id), gte(aiCalls.createdAt, since));
    const cols = {
      calls: sql<number>`count(*)::int`, modelCalls: sql<number>`count(*) filter (where ${aiCalls.outcome} = 'ok')::int`, fallbacks: sql<number>`count(*) filter (where ${aiCalls.outcome} <> 'ok')::int`,
      inputTokens: sql<number>`coalesce(sum(${aiCalls.inputTokens}), 0)::int`, outputTokens: sql<number>`coalesce(sum(${aiCalls.outputTokens}), 0)::int`, costUsd: sql<string>`coalesce(sum(${aiCalls.costUsd}), 0)`,
    };
    const day = sql<string>`to_char(${aiCalls.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
    const [total] = await db.select(cols).from(aiCalls).where(where);
    const byDay = await db.select({ day, ...cols }).from(aiCalls).where(where).groupBy(day).orderBy(day);
    const byProject = await db.select({ projectId: aiCalls.projectId, ...cols }).from(aiCalls).where(where).groupBy(aiCalls.projectId);
    const byFeature = await db.select({ feature: aiCalls.feature, model: aiCalls.model, ...cols }).from(aiCalls).where(where).groupBy(aiCalls.feature, aiCalls.model);
    const alerts = await db.select({ threshold: aiAlerts.threshold, at: aiAlerts.createdAt }).from(aiAlerts).where(and(eq(aiAlerts.workspaceId, ws.id), eq(aiAlerts.period, since.toISOString().slice(0, 7))));
    const n = (r: typeof total) => ({ ...r, costUsd: Number(r.costUsd) });
    return {
      period: since.toISOString().slice(0, 7), capUsd: isPreview(env, user.email) ? env.AI_PREVIEW_MONTHLY_USD : env.AI_WORKSPACE_MONTHLY_USD, preview: isPreview(env, user.email),
      total: n(total), byDay: byDay.map(n), byProject: byProject.map(n), byFeature: byFeature.map(n), alerts,
    };
  });
}
