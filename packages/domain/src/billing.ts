import { templateById } from './catalogue';
import { liveRelease, type Workspace } from './model';
import { economics } from './pricing';

export function portfolio(state: Workspace) {
  const rows = state.work.flatMap(w => {
    const t = templateById(w.templateId);
    if (!t) return [];
    const live = liveRelease(w);
    const r = economics(t, (live?.config ?? w.config).capabilities, live ? { ...w.estimate, model: live.model } : w.estimate);
    return [{ w, t, live, r }];
  });
  const live = rows.filter(x => x.live);
  const pipeline = rows.filter(x => !x.live);
  const sum = (xs: typeof rows, f: (x: typeof rows[number]) => number) => xs.reduce((s, x) => s + f(x), 0);
  return {
    rows, live, pipeline,
    mrr: sum(live, x => x.r.monthlyPrice), cost: sum(live, x => x.r.monthlyCost), profit: sum(live, x => x.r.monthlyProfit),
    pipelineYear: sum(pipeline, x => x.r.yearOne),
  };
}

/** Client-level profitability. Only verified live releases count; manual expenses are added on top. */
export function clientLedger(state: Workspace, clientId: string) {
  const p = portfolio(state);
  const rows = p.live.filter(x => x.w.clientId === clientId);
  const expenses = (state.expenses ?? []).filter(e => e.clientId === clientId);
  const sum = (f: (x: typeof rows[number]) => number) => rows.reduce((s, x) => s + f(x), 0);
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

