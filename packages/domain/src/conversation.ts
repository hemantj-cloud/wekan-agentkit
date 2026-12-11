import { templateById, type Template } from './catalogue';
import type { Kind, Product } from './discovery';
import { deskRule, desks, type Desk, type DeskCall, type DeskKit, type Memory, type Reply } from './desks';

/**
 * The engine behind every template's conversation (all 10 kit templates are conversations inside Claude or ChatGPT, D26):
 * it runs a desk's turn, records each tool call as an MCP-shaped trace step, holds consequential changes on an approval
 * card until a person decides, and handles simulated failures without leaving anything half-done. The desks themselves
 * (what each template says and does) are in `desks.ts`. Everything runs on fictional sample data.
 */

export type Chip = { label: string; action: string };
export type Widget =
  | { type: 'confirm'; title: string; lines: [string, string][]; confirm: Chip; cancel: Chip; approver?: string }
  | { type: 'done'; title: string; lines: [string, string][]; note: string }
  | { type: 'compare'; columns: string[]; rows: [string, ...string[]][] }
  | { type: 'sources'; sources: { title: string; excerpt: string; url?: string; checked?: string }[] }
  | { type: 'table'; title: string; columns: string[]; rows: { cells: string[]; tone?: 'ok' | 'muted' | 'flag' }[]; note?: string }
  | { type: 'draft'; to: string; subject: string; body: string; note: string }
  | { type: 'checklist'; title: string; items: { label: string; done: boolean }[] }
  | { type: 'notice'; text: string; capability: string }
  | { type: 'data'; title: string; source: string; columns: string[]; rows: { cells: string[]; tone?: 'ok' | 'muted' | 'flag' }[]; note?: string }
  | { type: 'record'; title: string; subtitle?: string; fields: [string, string][]; source: string; note?: string }
  | { type: 'chart'; title: string; unit: string; bars: { label: string; value: number }[]; source: string }
  | { type: 'quote'; title: string; customer: string; lines: { sku: string; item: string; qty: number; unit: string; price: number }[]; discount?: number; status: string; note: string };

/** One step of a simulated execution. "tool" steps are MCP tool calls; "model" steps happen inside the assistant. */
export type StepStatus = 'ok' | 'held' | 'skipped' | 'failed' | 'not-run';
export type TraceStep = {
  cap: string; name: string; tool: string; kind: 'tool' | 'model' | 'resource'; system?: string; status: StepStatus; input: [string, string][]; output: string; business: string;
  /** Typed arguments and structured result, when the step produced them. */
  args?: Record<string, unknown>; result?: unknown; uri?: string;
};
/** `ms` is the measured time the simulation took in the browser. */
export type Trace = { id: number; request: string; steps: TraceStep[]; value: string; response: string; tokens: { input: number; output: number }; failed?: boolean; ms?: number };
export type Msg = { id: number; from: 'user' | 'bot'; /** Set when a model, not the keyword match, read this typed message. */ read?: 'ai'; text: string; widget?: Widget; chips?: Chip[]; spent?: boolean; trace?: Trace };
/** `themeColor` is the homepage's declared colour, the only source of the simulated app's branding (clientBrand.ts). */
export type DemoClient = { name: string; host: string; kind: Kind; products?: Product[]; productSource?: string; themeColor?: string; url?: string };
/** `rules`: the client's rule values (catalogue `ruleBook`); defaults apply when absent. */
export type DemoContext = { t: Template; client: DemoClient; caps: string[]; assistantName: string; approval: boolean; rules?: Record<string, number> };
export type DemoState = { messages: Msg[]; memory: Record<string, string | number | boolean>; traces: Trace[] };

type Tracer = { call: (cap: string, input: DeskCall['input'], output: string, business: string, tool?: string) => void; value: (text: string) => void };
type TourStep = { action: string; label: string; caption: string };

let sequence = 0;
const bot = (text: string, widget?: Widget, chips?: Chip[]): Reply => ({ text, widget, chips });
const has = (c: DemoContext, cap: string) => c.t.capabilities.some(x => x.id === cap && (x.core || c.caps.includes(cap)));
const capName = (c: DemoContext, cap: string) => c.t.capabilities.find(x => x.id === cap)?.name ?? cap;
const deskOf = (c: Pick<DemoContext, 't'>): Desk => desks[c.t.id];

function toStep(c: DemoContext, call: DeskCall, status: StepStatus): TraceStep {
  const cap = c.t.capabilities.find(x => x.id === call.cap);
  const system = cap?.needs ? c.t.integrations.find(i => i.id === cap.needs)?.name : undefined;
  const enabled = has(c, call.cap);
  return {
    cap: call.cap, name: cap?.name ?? call.cap, tool: call.tool ?? cap?.tool ?? call.cap, kind: (cap?.calls ?? 0) > 0 ? 'tool' : 'model', system,
    status: enabled ? status : 'skipped', input: Object.entries(call.input).map(([k, v]) => [k, String(v)]),
    output: enabled ? call.output : 'Not included in this configuration', business: call.business, args: call.input, result: call.output,
  };
}

/**
 * Consequential changes wait on an approval card. A `required` approval (a licensed agent, a lawyer, a manager, a second
 * person) is part of the product and is always asked for; a self-approved one follows the agency's confirmation setting.
 */
function gate(c: DemoContext, m: Memory, tr: Tracer, key: string, title: string, lines: [string, string][], done: Reply, calls: DeskCall[], o: { approver: string; required?: boolean; patch?: Memory }): Reply[] {
  if (!c.approval && !o.required) {
    for (const call of calls) tr.call(call.cap, call.input, call.output, call.business, call.tool);
    Object.assign(m, o.patch ?? {});
    return [{ ...done, text: done.text + ' It ran straight away because confirmation is switched off.' }];
  }
  for (const call of calls) tr.call(call.cap, call.input, 'Waiting for approval', 'Held until a person approves', call.tool);
  m['pending:' + key] = JSON.stringify({ done, calls, ...(o.patch ? { patch: o.patch } : {}) });
  return [bot('This needs approval before anything changes.', { type: 'confirm', title, lines, approver: o.approver, confirm: { label: 'Approve', action: 'confirm:' + key }, cancel: { label: 'Reject', action: 'cancel:' + key } })];
}

function kitFor(c: DemoContext, m: Memory, tr: Tracer): DeskKit {
  const d = deskOf(c);
  return {
    c, m, bot, call: tr.call, value: tr.value,
    has: cap => has(c, cap),
    off: (cap, text, chips) => bot(text, { type: 'notice', capability: cap, text: capName(c, cap) + ' isn’t included in this configuration.' }, chips),
    rule: deskRule(c),
    chips: (...actions) => actions.map(a => ({ action: a, label: d.labels[a] ?? a })),
    gate: (key, title, lines, done, calls, o) => gate(c, m, tr, key, title, lines, done, calls, o),
  };
}

export function startDemo(c: DemoContext): DemoState {
  const d = deskOf(c);
  return { memory: {}, traces: [], messages: [{ id: ++sequence, from: 'bot', text: d.greeting(c), chips: startersFor(c) }] };
}

/** Continues a saved conversation without reusing its message ids. */
export function resume(state: DemoState): DemoState {
  sequence = Math.max(sequence, ...state.messages.map(m => m.id), ...state.traces.map(t => t.id));
  return state;
}

export function intentFor(templateId: string, text: string) {
  return desks[templateById(templateId)?.id ?? '']?.intents.find(([pattern]) => pattern.test(text))?.[1];
}

/** Rough token estimate for one turn, labelled as an estimate wherever it is shown. */
function tokensFor(c: DemoContext, steps: TraceStep[], replies: Reply[]) {
  const text = replies.map(r => r.text + (r.widget ? JSON.stringify(r.widget) : '')).join(' ');
  return { input: Math.round(c.t.usage.inputTokens / 3) + steps.length * 120, output: Math.ceil(text.length / 4) };
}

const widgetLabel = (r?: Reply) => !r?.widget ? 'Text reply' : ({ confirm: 'Approval card', done: 'Result card', compare: 'Comparison table', sources: 'Cited sources', table: 'Summary table', draft: 'Draft', checklist: 'Checklist', notice: 'Notice', data: 'Result table', record: 'Record card', chart: 'Bar chart', quote: 'Quote' } as Record<Widget['type'], string>)[r.widget.type];

/** The actions a typed message can lead to in this desk. A model may pick one of these ids; it can't add one. */
export const typedActions = (templateId: string) => {
  const d = desks[templateById(templateId)?.id ?? ''];
  if (!d) return [];
  const ids = [...new Set([...d.starters, ...d.intents.map(([, a]) => a)])];
  return ids.map(id => ({ id, label: d.labels[id] ?? id, words: d.intents.filter(([, a]) => a === id).map(([p]) => p.source).join(' ') }));
};

export type ActOptions = { fail?: boolean };

/** Suggestions the person hasn't already taken. Confirmations, retries and choices stay, since they act on the current state. */
function unused(chips: Chip[], messages: Msg[]): Chip[] {
  const said = new Set(messages.filter(m => m.from === 'user').map(m => m.text.trim().toLowerCase()));
  return chips.filter(ch => /^(confirm|cancel|retry|pick):/.test(ch.action) || ch.label === 'Try again' || !said.has(ch.label.trim().toLowerCase()));
}

export function act(c: DemoContext, state: DemoState, input: { action?: string; text?: string; label?: string; understood?: string }, options: ActOptions = {}): DemoState {
  const t0 = performance.now();
  const d = deskOf(c);
  const memory = { ...state.memory };
  const said = (input.label ?? input.text ?? '').trim();
  const messages: Msg[] = state.messages.map(msg => ({ ...msg, chips: undefined, spent: true }));
  // `understood` is a model's reading of the typed text: one of this desk's actions, or "none".
  const understood = input.understood === 'none' || typedActions(c.t.id).some(a => a.id === input.understood) ? input.understood : undefined;
  if (said) messages.push({ id: ++sequence, from: 'user', text: said, ...(understood ? { read: 'ai' as const } : {}) });
  let [action, arg = ''] = (input.action ?? '').split(/:(.*)/s);
  const suggest = (m: Memory) => d.next?.(m, { has: cap => has(c, cap) }).map(a => ({ action: a, label: d.labels[a] ?? a })) ?? startersFor(c);
  if (!action && input.text) {
    const text = input.text.trim();
    // A plain yes or no answers the one approval that is waiting.
    const waiting = Object.keys(memory).filter(k => k.startsWith('pending:'));
    if (waiting.length === 1 && /^(yes|yep|yeah|approve|approved|confirm|go ahead|do it|ok|okay|sure|please do|sounds good)(,? please)?[\s.!]*$/i.test(text)) [action, arg] = ['confirm', waiting[0].slice(8)];
    else if (waiting.length === 1 && /^(no|nope|reject|not now|never ?mind|hold off|don[’']?t)(,? thanks)?[\s.!]*$/i.test(text)) [action, arg] = ['cancel', waiting[0].slice(8)];
    else[action, arg] = (understood === 'none' ? '' : understood ?? intentFor(c.t.id, text) ?? '').split(/:(.*)/s).concat('').slice(0, 2) as [string, string];
  }
  const steps: TraceStep[] = [];
  let value = '';
  const tr: Tracer = { call: (cap, inp, output, business, tool) => steps.push(toStep(c, { cap, input: inp, output, business, tool }, output === 'Waiting for approval' ? 'held' : 'ok')), value: text => { value = text; } };
  const finish = (replies: Reply[], extra: Partial<Trace> = {}) => {
    const trace: Trace = { id: ++sequence, request: said || action, steps, value, response: widgetLabel(replies.at(-1)), tokens: tokensFor(c, steps, replies), ...extra, ms: performance.now() - t0 };
    replies.forEach((reply, i) => messages.push({ id: ++sequence, from: 'bot', ...reply, trace: i === replies.length - 1 ? trace : undefined }));
    return trace;
  };

  if (action === 'confirm' || action === 'cancel') {
    const pending = memory['pending:' + arg];
    const stored = action === 'confirm' && typeof pending === 'string' ? JSON.parse(pending) as { done: Reply; calls: DeskCall[]; patch?: Memory } : undefined;
    if (stored) {
      for (const call of stored.calls) steps.push(toStep(c, call, 'ok'));
      const failure = options.fail ? steps.findIndex(step => step.kind === 'tool' && step.system && step.status === 'ok') : -1;
      if (failure >= 0) {
        steps[failure].status = 'failed'; steps[failure].output = 'Simulated system failure. No state committed.';
        for (let i = failure + 1; i < steps.length; i++) { steps[i].status = 'not-run'; steps[i].output = 'Not run'; }
        const trace = finish([bot('The connected system didn’t respond. Nothing was changed; the approval still stands, so you can retry.', undefined, [{ label: 'Retry', action: 'confirm:' + arg }, { label: 'Reject', action: 'cancel:' + arg }])], { failed: true });
        return { memory, messages, traces: [...state.traces, trace] };
      }
      Object.assign(memory, stored.patch ?? {});
      value = 'Approved by a person, then carried out once in the sandbox.';
    } else value = action === 'cancel' ? 'Nothing was changed because the person rejected it.' : '';
    delete memory['pending:' + arg];
    const reply = stored ? { ...stored.done, chips: unused(stored.done.chips ?? suggest(memory), messages) } : bot(action === 'cancel' ? 'Rejected. Nothing was changed.' : 'That has already been handled.', undefined, unused(suggest(memory), messages));
    const trace = finish([reply]);
    return { memory, messages, traces: [...state.traces, trace] };
  }

  const scratch = { ...memory };
  const turn = d.turns[action];
  let replies = turn ? turn(kitFor(c, scratch, tr), arg) : [];
  if (!replies.length) {
    replies = [bot(`In this demo I can help with things like: ${startersFor(c).map(x => x.label.toLowerCase()).join('; ')}.`, undefined, suggest(scratch))];
    value = 'Unclear requests get a helpful redirect instead of a guess.';
  }
  const target = options.fail ? steps.findIndex(x => x.kind === 'tool' && x.system && (x.status === 'ok' || x.status === 'held')) : -1;
  if (target >= 0) {
    const failed = steps[target];
    failed.status = 'failed';
    failed.output = 'No response after 10 s (simulated failure)';
    for (let i = target + 1; i < steps.length; i++) { steps[i].status = 'not-run'; steps[i].output = 'Not run'; }
    value = 'The assistant says what went wrong instead of guessing, and nothing half-finished is left behind.';
    const retry = input.action ? { label: 'Try again', action: input.action } : { label: 'Try again', action: action + (arg ? ':' + arg : '') };
    const trace = finish([bot(`I couldn’t reach ${failed.system} just now, so nothing was changed. Want me to try again?`, { type: 'notice', capability: failed.cap, text: 'Simulated tool failure. The assistant reports it and changes nothing.' }, [retry, ...startersFor(c).slice(0, 1)])], { failed: true });
    return { memory, messages, traces: [...state.traces, trace] };
  }
  Object.assign(memory, scratch);
  for (const key of Object.keys(memory)) if (!(key in scratch)) delete memory[key];
  const last = replies.at(-1)!;
  if (last.widget?.type !== 'confirm') replies[replies.length - 1] = { ...last, chips: unused(last.chips ?? suggest(memory), messages) };
  const trace = finish(replies);
  return { memory, messages, traces: [...state.traces, trace] };
}

/** The guided walkthrough: the actions a person would take, in order. Self-approved confirmations drop out when confirmations are off. */
export function guideFor(c: DemoContext): TourStep[] {
  const d = deskOf(c);
  return d.tour.filter(s => c.approval || s.gate !== 'optional').map(s => ({ action: s.action, caption: s.caption, label: s.label ?? d.labels[s.action] ?? s.action }));
}
export const tourFor = (templateId: string, c?: DemoContext) => {
  const t = templateById(templateId);
  if (!t || !desks[t.id]) return [];
  return guideFor(c ?? { t, client: exampleDemoClient(t.id), caps: [], assistantName: 'Assistant', approval: true });
};
export const startersFor = (c: Pick<DemoContext, 't'>) => { const d = deskOf(c); return d.starters.map(a => ({ action: a, label: d.labels[a] ?? a })); };
export const hasScript = (id: string) => Boolean(templateById(id) && desks[templateById(id)!.id]);

/** Suggested messages for the composer. Part of the labelled simulation: each triggers a scripted path. */
export const starterMessagesFor = (templateId: string, _caps: string[] = []) => desks[templateById(templateId)?.id ?? '']?.samples ?? [];

/** The app header's line and the composer placeholder for a template. */
export const deskCopy = (t: Template) => ({ role: desks[t.id]?.role ?? '', placeholder: desks[t.id]?.placeholder ?? 'Ask a question', context: (name: string) => desks[t.id]?.context(name) ?? '' });

/** The kind of business a template is usually sold to, for a neutral, labelled demo client. */
const usualKind: Record<string, Kind> = { 'servicing-desk': 'insurance', 'carrier-pack': 'insurance', 'legal-intake': 'legal', 'saas-app': 'saas', 'saas-readonly': 'saas', 'operations-desk': 'supplier', 'quote-desk': 'supplier' };
/** Neutral, labelled demo client used when a template is previewed without a real client. */
export const exampleDemoClient = (templateId: string): DemoClient => ({ name: 'Example business', host: '', kind: usualKind[templateById(templateId)?.id ?? ''] ?? 'general' });

/** The message the sandbox sent for a trace step, shaped like the MCP request it stands in for (moved from v34's `Inspector.tsx`, M32). */
export function requestOf(s: TraceStep, i: number) {
  if (s.kind === 'model') return undefined;
  const args = s.args ?? Object.fromEntries(s.input);
  return s.kind === 'resource' ? { jsonrpc: '2.0', id: i + 1, method: 'resources/read', params: { uri: s.uri ?? args.uri } } : { jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name: s.tool, arguments: args } };
}
/** The MCP-shaped response for a trace step: an error for a failed step, nothing for one that didn't run. */
export function responseOf(s: TraceStep, i: number) {
  if (s.status === 'failed') return { jsonrpc: '2.0', id: i + 1, error: { code: -32001, message: s.output } };
  if (s.status !== 'ok') return undefined;
  if (s.kind === 'resource') return { jsonrpc: '2.0', id: i + 1, result: { contents: [{ uri: s.uri, mimeType: 'application/json', text: JSON.stringify(s.result ?? s.output) }] } };
  return { jsonrpc: '2.0', id: i + 1, result: { content: [{ type: 'text', text: s.output }], ...(s.result !== undefined ? { structuredContent: s.result } : {}) } };
}
