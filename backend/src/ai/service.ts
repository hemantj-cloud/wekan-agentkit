import { and, eq, gte, sql } from 'drizzle-orm';
import { enabledTasks } from './modes';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from '../db/client';
import type { Env } from '../config/env';
import { aiAlerts, aiCache, aiCalls } from '../db/schema';
import { sha256 } from '../crypto';
import { openRouter, type Provider } from './provider';
import type { Task } from './tasks';

/** Who a task runs for. Anonymous visitors have a session hash and no workspace. */
export type AiContext = { workspaceId?: string; userId?: string; email?: string; projectId?: string; sessionHash?: string; ip?: string };
export type AiResult<O> = { output: O; source: 'model' | 'fallback'; reason?: string };
export type Ai = { run: <I, O>(task: Task<I, O>, input: I, ctx: AiContext) => Promise<AiResult<O>>; provider?: Provider; model?: string };

const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const dayStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
export const previewEmails = (env: Env) => new Set((env.PREVIEW_EMAILS ?? '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean));
/** The CEO preview (D24) is checked on every call from the signed-in user's email; it only raises the spending cap. */
export const isPreview = (env: Env, email?: string) => Boolean(email && previewEmails(env).has(email.toLowerCase()));

/** The provider from the environment: OpenRouter when a key and a model are set; otherwise none (fallbacks only). */
export function defaultProvider(env: Env): Provider | undefined {
  return env.OPENROUTER_API_KEY && env.AI_MODEL ? openRouter(env.OPENROUTER_API_KEY, env.PUBLIC_APP_URL) : undefined;
}

/**
 * Runs AI tasks: caps, the free-model guard, the public-text cache, the call with one retry, schema and rule checks, the
 * usage ledger and spending alerts. Never throws for model problems: the caller always gets an output, from the model or
 * from the task's fallback.
 */
export function aiService(db: Db, env: Env, provider: Provider | undefined, log?: FastifyBaseLogger): Ai {
  const model = env.AI_MODEL ?? (provider?.test ? 'fake-model' : undefined);
  async function record(task: Task<unknown, unknown>, ctx: AiContext, row: Partial<typeof aiCalls.$inferInsert> & { outcome: string; inputHash: string }) {
    await db.insert(aiCalls).values({
      workspaceId: ctx.workspaceId ?? null, userId: ctx.userId ?? null, projectId: ctx.projectId ?? null,
      sessionHash: ctx.sessionHash ?? null, ipHash: ctx.ip ? sha256('ip:' + ctx.ip) : null,
      task: task.id, feature: task.feature, model: row.model ?? model ?? 'none', provider: provider?.name ?? 'none', test: Boolean(provider?.test),
      ...row,
    }).catch(e => log?.warn({ err: (e as Error).message }, 'ai_calls insert failed'));
  }
  async function spent(where: ReturnType<typeof and>) {
    const [r] = await db.select({ usd: sql<string>`coalesce(sum(${aiCalls.costUsd}), 0)`, n: sql<number>`count(*) filter (where ${aiCalls.outcome} = 'ok' and coalesce(${aiCalls.reason}, '') <> 'cache')::int` }).from(aiCalls).where(where);
    return { usd: Number(r.usd), calls: r.n };
  }
  /** Why the model can't be used for this call, if it can't. */
  async function blocked(task: Task<unknown, unknown>, ctx: AiContext): Promise<string | undefined> {
    if (!enabledTasks(env.AI_MODE).includes(task.id)) return 'mode';
    if (!provider || !model) return 'no-model';
    if (task.private && model.endsWith(':free')) return 'free-model-private';
    if (!ctx.workspaceId) {
      if (env.AI_ANON_ENABLED !== '1') return 'anonymous';
      const session = ctx.sessionHash ? await spent(eq(aiCalls.sessionHash, ctx.sessionHash)) : { calls: 0, usd: 0 };
      if (session.calls >= env.AI_ANON_SESSION_CALLS) return 'capped';
      if (ctx.ip) { const ip = await spent(and(eq(aiCalls.ipHash, sha256('ip:' + ctx.ip)), gte(aiCalls.createdAt, dayStart()))); if (ip.calls >= env.AI_ANON_IP_DAILY_CALLS) return 'capped'; }
      const all = await spent(and(sql`${aiCalls.workspaceId} is null`, gte(aiCalls.createdAt, dayStart())));
      if (all.usd >= env.AI_ANON_DAILY_USD) return 'capped';
      return undefined;
    }
    const month = await spent(and(eq(aiCalls.workspaceId, ctx.workspaceId), gte(aiCalls.createdAt, monthStart())));
    if (month.usd >= capFor(ctx)) return 'capped';
    return undefined;
  }
  const capFor = (ctx: AiContext) => isPreview(env, ctx.email) ? env.AI_PREVIEW_MONTHLY_USD : env.AI_WORKSPACE_MONTHLY_USD;
  /** Logs each threshold (50/80/100% of the monthly cap) once per month. No notification is sent (D29). */
  async function alerts(ctx: AiContext) {
    if (!ctx.workspaceId) return;
    const period = monthStart().toISOString().slice(0, 7);
    const { usd } = await spent(and(eq(aiCalls.workspaceId, ctx.workspaceId), gte(aiCalls.createdAt, monthStart())));
    for (const threshold of [50, 80, 100]) {
      if (usd < capFor(ctx) * threshold / 100) continue;
      const [made] = await db.insert(aiAlerts).values({ workspaceId: ctx.workspaceId, period, threshold, spentUsd: usd.toFixed(6) }).onConflictDoNothing().returning();
      if (made) log?.warn({ workspaceId: ctx.workspaceId, threshold, usd }, 'ai spending alert');
    }
  }

  async function run<I, O>(task: Task<I, O>, input: I, ctx: AiContext): Promise<AiResult<O>> {
    if (task.id === 'findings') {
      const { site } = input as { site: import('@agentkit/domain').SiteRead };
      log?.info({ pages: 1 + (site.pages?.length ?? 0), characters: (site.excerpt?.length ?? 0) + (site.pages ?? []).reduce((n, p) => n + p.text.length, 0) }, 'website read');
    }
    const t = task as unknown as Task<unknown, unknown>;
    const inputHash = sha256(task.id + ':' + JSON.stringify(input));
    const fallback = (reason: string): AiResult<O> => ({ output: task.fallback(input), source: 'fallback', reason });
    const why = await blocked(t, ctx).catch(() => 'error');
    if (why) { await record(t, ctx, { outcome: 'fallback', reason: why, inputHash }); return fallback(why); }
    const { system, user } = task.prompt(input);
    // A change to the writing instructions invalidates public findings without changing usage hashes.
    const cacheKey = task.private ? undefined : task.id + ':' + model + ':' + sha256(system + ':' + inputHash);
    if (cacheKey) {
      const [hit] = await db.select().from(aiCache).where(eq(aiCache.key, cacheKey));
      const parsed = hit && task.schema.safeParse(hit.output);
      const cached = parsed?.success ? (task.repair ? task.repair(parsed.data, input) : parsed.data) : undefined;
      if (cached !== undefined && !task.check(cached, input)) { await record(t, ctx, { outcome: 'ok', reason: 'cache', valid: true, inputHash }); return { output: cached, source: 'model', reason: 'cache' }; }
    }
    const started = performance.now();
    let last = 'error', feedback = '';
    let partial: O | undefined;
    let merge: ((next: unknown) => unknown) | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      let c;
      try { c = await provider!.complete({ model: model!, system: system + feedback, user, maxTokens: task.maxTokens, signal: AbortSignal.timeout(20_000) }); }
      catch { last = 'error'; continue; }
      const base = { model: c.model, inputTokens: c.inputTokens, outputTokens: c.outputTokens, cachedTokens: c.cachedTokens, costUsd: c.costUsd.toFixed(6), latencyMs: Math.round(performance.now() - started), inputHash };
      let raw: unknown;
      try { raw = JSON.parse(c.text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { raw = undefined; }
      if (merge) raw = merge(raw);
      const parsed = raw === undefined ? undefined : task.schema.safeParse(raw);
      const output = parsed?.success ? (task.repair ? task.repair(parsed.data, input) : parsed.data) : undefined;
      const problem = output === undefined ? 'invalid JSON or response shape' : task.check(output, input);
      if (task.id === 'findings' && Array.isArray(output)) {
        log?.info({ accepted: output.length, received: Array.isArray(parsed?.data) ? parsed.data.length : 0, problem }, 'website validation');
        if (problem) feedback = '\nCorrect the previous attempt: ' + problem;
      }
      const correction = attempt === 0 && parsed?.success ? task.corrections?.(raw, input) : undefined;
      if (correction) {
        feedback = '\n' + correction.feedback;
        merge = correction.merge;
        if (!problem) partial = output;
      }
      if (correction || problem || output === undefined) {
        await record(t, ctx, { ...base, outcome: 'fallback', reason: 'invalid', valid: false });
        last = 'invalid';
        await alerts(ctx);
        if (attempt === 0 && task.corrections) {
          const reason = await blocked(t, ctx).catch(() => 'error');
          if (reason) return partial === undefined ? fallback(reason) : { output: partial, source: 'model' };
        }
        continue;
      }
      await record(t, ctx, { ...base, outcome: 'ok', valid: true });
      if (cacheKey) await db.insert(aiCache).values({ key: cacheKey, output: raw as object }).onConflictDoNothing();
      await alerts(ctx);
      return { output, source: 'model' };
    }
    if (last === 'error') await record(t, ctx, { outcome: 'error', reason: 'error', inputHash, latencyMs: Math.round(performance.now() - started) });
    return partial === undefined ? fallback(last) : { output: partial, source: 'model' };
  }
  return { run, provider, model };
}
