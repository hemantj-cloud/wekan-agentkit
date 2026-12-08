import { templateById } from './catalogue';
import { liveRelease, verified, type Expense, type Workspace } from './model';
import { workStageFor, workStageLabel } from './v18';
import { economics } from './pricing';

/** Every solution's economics. Actual means a verified live Production release; everything else is projected. */
export function portfolio(state: Workspace) {
  const rows = state.work.flatMap(w => {
    const t = templateById(w.templateId);
    if (!t) return [];
    const release = liveRelease(w);
    const live = verified(release) ? release : undefined;
    const r = economics(t, (live?.config ?? w.config).capabilities, live ? { ...w.estimate, model: live.model } : w.estimate);
    return [{ w, t, live, r }];
  });
  // Billing counts only verified live (Production) releases. Everything else is pipeline and is never counted.
  const live = rows.filter(x => x.live && verified(x.live));
  const pipeline = rows.filter(x => !(x.live && verified(x.live)));
  const sum = (xs: typeof rows, f: (x: typeof rows[number]) => number) => xs.reduce((s, x) => s + f(x), 0);
  return {
    rows, live, pipeline,
    mrr: sum(live, x => x.r.monthlyPrice), cost: sum(live, x => x.r.monthlyCost), profit: sum(live, x => x.r.monthlyProfit),
    pipelineYear: sum(pipeline, x => x.r.yearOne), pipelineSetup: sum(pipeline, x => x.r.setupPrice), pipelineMonthly: sum(pipeline, x => x.r.monthlyPrice),
  };
}

type Row = ReturnType<typeof portfolio>['rows'][number];

function ledger(rows: Row[], expenses: Expense[]) {
  const sum = (f: (x: Row) => number) => rows.reduce((s, x) => s + f(x), 0);
  const manualOnce = expenses.filter(e => e.kind === 'one-time').reduce((s, e) => s + e.amount, 0);
  const manualMonthly = expenses.filter(e => e.kind === 'monthly').reduce((s, e) => s + e.amount, 0);
  const setupRevenue = sum(x => x.r.setupPrice), monthlyRevenue = sum(x => x.r.monthlyPrice);
  const hostingAi = sum(x => x.r.hosting.cost + x.r.model), maintenance = sum(x => x.r.maintenance + x.r.monthlyExtras);
  const delivery = sum(x => x.r.labour + x.r.extras), assistanceCost = sum(x => x.r.assistanceFee);
  const oneTimeCost = delivery + assistanceCost + manualOnce, monthlyCost = hostingAi + maintenance + manualMonthly;
  const margin = (profit: number, revenue: number) => revenue > 0 ? profit / revenue * 100 : null;
  return {
    rows, expenses, setupRevenue, monthlyRevenue, hostingAi, maintenance, delivery, assistanceCost, manualOnce, manualMonthly, oneTimeCost, monthlyCost,
    setupProfit: setupRevenue - oneTimeCost, monthlyProfit: monthlyRevenue - monthlyCost,
    setupMargin: margin(setupRevenue - oneTimeCost, setupRevenue), monthlyMargin: margin(monthlyRevenue - monthlyCost, monthlyRevenue),
  };
}

/** Client-level profitability. Only verified live releases count; manual expenses are added on top. */
export function clientLedger(state: Workspace, clientId: string) {
  const p = portfolio(state);
  return ledger(p.live.filter(x => x.w.clientId === clientId), (state.expenses ?? []).filter(e => e.clientId === clientId));
}

/** Project-level actuals and projections, kept apart. */
export function projectLedger(state: Workspace, projectId: string) {
  const p = portfolio(state);
  const project = state.projects?.find(x => x.id === projectId);
  const ids = new Set(project?.componentIds ?? []);
  const expenses = (state.expenses ?? []).filter(e => e.projectId === projectId || (e.workId && ids.has(e.workId)));
  const projected = p.rows.filter(x => ids.has(x.w.id));
  return {
    actual: ledger(p.live.filter(x => ids.has(x.w.id)), expenses),
    projected: { setup: projected.reduce((s, x) => s + x.r.setupPrice, 0), monthly: projected.reduce((s, x) => s + x.r.monthlyPrice, 0), monthlyProfit: projected.reduce((s, x) => s + x.r.monthlyProfit, 0), rows: projected },
  };
}

/* ---------------- Plain views for the API ---------------- */

/** Why a solution isn't counted yet. */
const notCounted = (x: ReturnType<typeof portfolio>['pipeline'][number]) => { const l = liveRelease(x.w); return l ? 'Live v' + l.version + ', not verified' : workStageLabel[workStageFor(x.w)]; };

/** One client's ledger as plain data (no records), for `GET /api/billing/:clientId`. */
export function ledgerView(state: Workspace, clientId: string) {
  const l = clientLedger(state, clientId);
  const { rows, expenses, ...totals } = l;
  return {
    ...totals,
    solutions: rows.map(x => ({
      workId: x.w.id, templateId: x.t.id, name: x.t.name, version: x.live!.version, volume: x.w.estimate.volume, unit: x.t.usage.unit,
      monthlyPrice: x.r.monthlyPrice, hostingAi: x.r.hosting.cost + x.r.model, monthlyProfit: x.r.monthlyProfit,
    })),
    history: rows.flatMap(x => (x.w.usage ?? []).map(u => {
      const at = economics(x.t, x.live!.config.capabilities, { ...x.w.estimate, model: x.live!.model }, u.units);
      return { workId: x.w.id, name: x.t.name, period: u.period, units: u.units, unit: x.t.usage.unit, estimate: x.w.estimate.volume, availability: u.availability, cost: at.monthlyCost, profit: at.monthlyProfit };
    })),
    expenses,
  };
}

/** The portfolio as plain data, for `GET /api/billing`. */
export function billingView(state: Workspace) {
  const p = portfolio(state);
  const clients = state.clients.map(c => ({ clientId: c.id, name: c.name, l: clientLedger(state, c.id) }))
    .filter(x => x.l.rows.length)
    .sort((a, b) => b.l.monthlyProfit - a.l.monthlyProfit);
  const total = (f: (l: ReturnType<typeof clientLedger>) => number) => clients.reduce((s, x) => s + f(x.l), 0);
  const mrr = total(l => l.monthlyRevenue), opex = total(l => l.monthlyCost), once = total(l => l.oneTimeCost), setup = total(l => l.setupRevenue);
  const monthlyProfit = mrr - opex, setupProfit = setup - once;
  return {
    totals: {
      mrr, opex, once, setup, monthlyProfit, setupProfit, yearRevenue: setup + 12 * mrr, yearProfit: setupProfit + 12 * monthlyProfit,
      hasManual: (state.expenses ?? []).length > 0, billableClients: clients.length,
    },
    clients: clients.map(({ clientId, name, l }) => ({
      clientId, name, solutions: l.rows.map(x => x.t.name), monthlyRevenue: l.monthlyRevenue, monthlyCost: l.monthlyCost, monthlyProfit: l.monthlyProfit,
      monthlyMargin: l.monthlyMargin, setupRevenue: l.setupRevenue, oneTimeCost: l.oneTimeCost, manual: l.expenses.length > 0,
    })),
    pipeline: p.pipeline.map(x => ({
      workId: x.w.id, clientId: x.w.clientId, clientName: state.clients.find(c => c.id === x.w.clientId)?.name ?? 'Client', name: x.t.name,
      setupPrice: x.r.setupPrice, monthlyPrice: x.r.monthlyPrice, stage: workStageFor(x.w), why: notCounted(x),
    })),
  };
}
export type BillingView = ReturnType<typeof billingView>;
export type LedgerView = ReturnType<typeof ledgerView>;
