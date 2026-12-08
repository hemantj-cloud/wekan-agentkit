import { buildHours, callsPerUnit, defaultValue, type Template } from './catalogue';

/**
 * Published rates, checked 2 Dec 2026. Hosting: per-app plans from docs.nitrostack.ai/docs/cloud/apps/billing
 * (the marketing page nitrostack.ai/cloud/pricing lists different per-organization figures; see the decision log).
 * Models: per-million-token rates from nitrostack.ai/cloud/pricing.
 */
export const published = {
  checked: '2 Dec 2026',
  plans: {
    free: { label: 'Free', base: 0, included: 500_000, overagePer10k: null, extraCap: 0 },
    pro: { label: 'Pro', base: 30, included: 5_000_000, overagePer10k: 0.05, extraCap: 10_000_000 },
  },
  models: {
    haiku: { label: 'Claude Haiku', input: 0.10, output: 0.50 },
    sonnet: { label: 'Claude Sonnet', input: 2.00, output: 10.00 },
    opus: { label: 'Claude Opus', input: 4.00, output: 20.00 },
    gemini: { label: 'Gemini Flash', input: 1.50, output: 7.50 },
    gpt: { label: 'GPT Sol', input: 2.00, output: 10.00 },
  },
} as const;

export type Plan = keyof typeof published.plans;
export type ModelId = keyof typeof published.models;
export type Builder = 'team' | 'consultation' | 'implementation';
export type Help = { consultation: boolean; implementation: boolean };

/** Agency-specific assumptions. Every default is illustrative and editable. */
export type Estimate = {
  volume: number;
  inputTokens: number;
  outputTokens: number;
  model: ModelId;
  plan: Plan;
  rate: number;
  /** The main way it gets built; kept in step with `help` for older records. */
  builder: Builder;
  /** Optional assistance, which can be combined. Absent on older records, where `builder` decides. */
  help?: Partial<Help>;
  consultHours: number;
  consultRate: number;
  implShare: number;
  implRate: number;
  oneTimeExtras: number;
  monthlyExtras: number;
  /** Build hours beyond the template's, such as custom connectors chosen in Discover. */
  extraHours?: number;
  maintenanceHours: number;
  setupPrice?: number;
  monthlyPrice?: number;
  /** The agency's target margins for suggested prices, from Settings. Absent means the illustrative 50% and 60%. */
  targets?: { setup: number; monthly: number };
  value: Record<string, number>;
};

export const illustrative = { rate: 60, consultHours: 4, consultRate: 150, implShare: 80, implRate: 95, setupMargin: 50, monthlyMargin: 60 };

export const assistance = {
  team: { name: 'Your team builds it', short: 'Your team', detail: 'Your developers configure and connect the template using the build guide.', deliverables: ['Build guide and test plan'], prerequisite: 'A developer comfortable with APIs and OAuth' },
  consultation: { name: 'Developer Consultation', short: 'Consultation', detail: 'A specialist reviews your plan and guides your developers through the tricky parts. Your team still builds it.', deliverables: ['Architecture review call', 'Connector and permissions advice', 'Answers during the build'], prerequisite: 'A developer on your team who will do the build' },
  implementation: { name: 'Implementation Assistance', short: 'Implementation', detail: 'Engineers build and connect most of the solution. Your team coordinates with the client and owns the relationship.', deliverables: ['Configured and connected solution', 'Passing tests', 'Handover session'], prerequisite: 'Client access approvals and a named client contact' },
} as const;

export const helpOf = (e: Pick<Estimate, 'builder' | 'help'>): Help => e.help
  ? { consultation: Boolean(e.help.consultation), implementation: Boolean(e.help.implementation) }
  : { consultation: e.builder === 'consultation', implementation: e.builder === 'implementation' };

export function withHelp(e: Estimate, key: keyof Help, on: boolean): Estimate {
  const help = { ...helpOf(e), [key]: on };
  return { ...e, help, builder: help.implementation ? 'implementation' : help.consultation ? 'consultation' : 'team' };
}

export function defaultEstimate(t: Template, builder: Builder = 'team'): Estimate {
  return {
    volume: t.usage.volume, inputTokens: t.usage.inputTokens, outputTokens: t.usage.outputTokens,
    model: 'sonnet', plan: 'pro', rate: illustrative.rate, builder,
    consultHours: illustrative.consultHours, consultRate: illustrative.consultRate,
    implShare: illustrative.implShare, implRate: illustrative.implRate,
    oneTimeExtras: 0, monthlyExtras: 0, maintenanceHours: t.maintenanceHours, value: defaultValue(t),
  };
}

const safe = (n: unknown, max = 1e9) => typeof n === 'number' && Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
const roundUp = (n: number, step: number) => n <= 0 ? 0 : Math.ceil(n / step) * step;

export function hosting(plan: Plan, requests: number) {
  const p = published.plans[plan];
  const over = Math.max(0, requests - p.included);
  if (p.overagePer10k === null) {
    return { base: p.base, overage: 0, cost: p.base, refused: over, exceedsPublished: false };
  }
  const billable = Math.min(over, p.extraCap);
  const overage = Math.ceil(billable / 10_000) * p.overagePer10k;
  return { base: p.base, overage, cost: p.base + overage, refused: 0, exceedsPublished: over > p.extraCap };
}

export function modelCost(e: Estimate, volume: number) {
  const m = published.models[e.model] ?? published.models.sonnet;
  return safe(volume) * (safe(e.inputTokens) * m.input + safe(e.outputTokens) * m.output) / 1_000_000;
}

export type Economics = ReturnType<typeof economics>;

/** One-time and monthly figures are computed from separate inputs so nothing is counted twice. Margin is profit divided by revenue. */
export function economics(t: Template, capabilities: string[], e: Estimate, volumeOverride?: number) {
  const volume = safe(volumeOverride ?? e.volume);
  const rate = safe(e.rate, 1e5);
  const customHours = safe(e.extraHours, 1e4);
  const hours = buildHours(t, capabilities) + customHours;
  const help = helpOf(e);
  const share = help.implementation ? safe(e.implShare, 100) / 100 : 0;
  const agencyHours = hours * (1 - share);
  const labour = agencyHours * rate;
  const consultFee = help.consultation ? safe(e.consultHours, 1e4) * safe(e.consultRate, 1e5) : 0;
  const implFee = help.implementation ? hours * share * safe(e.implRate, 1e5) : 0;
  const assistanceFee = consultFee + implFee;
  const extras = safe(e.oneTimeExtras);
  const oneTimeCost = labour + assistanceFee + extras;

  const calls = callsPerUnit(t, capabilities);
  const requests = volume * calls;
  const host = hosting(e.plan in published.plans ? e.plan : 'pro', requests);
  const model = modelCost(e, volume);
  const maintenance = safe(e.maintenanceHours, 1e4) * rate;
  const monthlyExtras = safe(e.monthlyExtras);
  const monthlyCost = host.cost + model + maintenance + monthlyExtras;

  const target = (n: number | undefined, fallback: number) => Math.min(95, Math.max(0, Number.isFinite(n) ? n! : fallback));
  const suggestedSetup = roundUp(oneTimeCost / (1 - target(e.targets?.setup, illustrative.setupMargin) / 100), 100);
  const suggestedMonthly = roundUp(monthlyCost / (1 - target(e.targets?.monthly, illustrative.monthlyMargin) / 100), 50);
  const setupPrice = e.setupPrice === undefined ? suggestedSetup : safe(e.setupPrice);
  const monthlyPrice = e.monthlyPrice === undefined ? suggestedMonthly : safe(e.monthlyPrice);
  const setupProfit = setupPrice - oneTimeCost;
  const monthlyProfit = monthlyPrice - monthlyCost;
  const margin = (profit: number, revenue: number) => revenue > 0 ? profit / revenue * 100 : null;

  const clientValue = Math.max(0, t.value.monthly({ ...defaultValue(t), ...e.value }) || 0);
  const net = clientValue - monthlyPrice;
  return {
    volume, hours, customHours, agencyHours, labour, consultFee, implFee, assistanceFee, extras, oneTimeCost,
    calls, requests, hosting: host, model, maintenance, monthlyExtras, monthlyCost,
    setupPrice, monthlyPrice, suggestedSetup, suggestedMonthly,
    setupProfit, setupMargin: margin(setupProfit, setupPrice),
    monthlyProfit, monthlyMargin: margin(monthlyProfit, monthlyPrice),
    yearOne: setupProfit + 12 * monthlyProfit,
    clientValue, clientPayback: net > 0 && setupPrice > 0 ? setupPrice / net : null,
  };
}

export const scenarios = [
  { id: 'low', label: 'Low', factor: 0.5 },
  { id: 'expected', label: 'Expected', factor: 1 },
  { id: 'high', label: 'High', factor: 2 },
] as const;

export function scenarioTable(t: Template, capabilities: string[], e: Estimate) {
  return scenarios.map(s => ({ ...s, result: economics(t, capabilities, e, e.volume * s.factor) }));
}

export const usd = (n: number, digits = 0) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number.isFinite(n) ? n : 0);
export const usdc = (n: number) => usd(n, Math.abs(n) < 100 && n % 1 ? 2 : 0);
export const pct = (n: number | null) => n === null ? '—' : Math.round(n) + '%';
export const num = (n: number) => Math.round(n).toLocaleString('en-US');
