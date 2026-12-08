/**
 * A template's sandbox ("playground") as data: the saved state for each kind of sandbox, a fresh start, the guided
 * walkthrough for non-chat sandboxes, the runs it holds and its main result. Moved out of v34's `Playground.tsx` (M32),
 * so the screens only render it.
 */
import { isOn, playgroundKind, ruleValues, type Template } from './catalogue';
import { startDemo, type DemoClient, type DemoState, type Trace } from './conversation';
import type { Sandbox } from './model';
import {
  approveWorkflow, briefingDefaults, documentDefaults, draftQuote, executeRequest, openCase, priceQuote, quoteDefaults,
  requestDefaults, reviewQuote, reviewRequest, runBriefing, runDocuments, runWorkflow, scheduleBriefing, submitRequest, withSeats, workflowDefaults,
  parseFields, type DocItem, type BriefingInput, type BriefingRun, type DocumentInput, type DocumentRun, type QuoteInput, type QuoteRun, type RequestInput, type RequestRun, type SandboxContext, type WorkflowInput, type WorkflowRun,
} from './sandbox';
import type { SessionLog } from './scenarios';

export type ChatData = { kind: 'chat'; chat: DemoState };
export type WorkflowData = { kind: 'workflow'; input: WorkflowInput; run?: WorkflowRun; log?: SessionLog };
export type DocumentData = { kind: 'document'; input: DocumentInput; run?: DocumentRun; log?: SessionLog };
export type ApprovalData = { kind: 'approval'; mode: 'request' | 'quote'; request: RequestInput; requestRun?: RequestRun; quote: QuoteInput; quoteRun?: QuoteRun; log?: SessionLog };
export type BriefData = { kind: 'intelligence'; input: BriefingInput; run?: BriefingRun; log?: SessionLog };
export type PlaygroundData = ChatData | WorkflowData | DocumentData | ApprovalData | BriefData;

export const configKey = (t: Template, client: DemoClient, caps: string[], approval: boolean, assistantName: string, rules?: Record<string, number>) =>
  [t.id, client.name, client.kind, [...caps].sort().join(','), approval, assistantName.trim(), JSON.stringify(ruleValues(t, caps, rules))].join('|');

export function fresh(x: SandboxContext, assistantName: string): PlaygroundData {
  const kind = playgroundKind(x.t);
  if (kind === 'workflow') return { kind, input: workflowDefaults(x) };
  if (kind === 'document') return { kind, input: documentDefaults(x) };
  if (kind === 'approval') return { kind, mode: isOn(x.t, x.caps, 'quote') ? 'quote' : 'request', request: requestDefaults(), quote: quoteDefaults(x) };
  if (kind === 'intelligence') return { kind, input: briefingDefaults(x) };
  return { kind: 'chat', chat: startDemo({ ...x, assistantName: assistantName.trim() || 'Assistant' }) };
}

/** Every run in a playground's saved work, oldest first. */
export function tracesOf(d?: PlaygroundData): Trace[] {
  if (!d) return [];
  if (d.kind === 'chat') return d.chat.traces;
  if (d.kind === 'approval') return [...(d.requestRun?.traces ?? []), ...(d.quoteRun?.traces ?? [])].sort((a, b) => a.id - b.id);
  return d.run?.traces ?? [];
}
export const savedTraces = (s?: Sandbox) => tracesOf(s?.data as PlaygroundData | undefined);

/** The run that produced the playground's main result, if it has one: what to acknowledge and which traces made it. */
export function heroOf(d?: PlaygroundData): { label: string; traces: Trace[] } | undefined {
  if (!d) return undefined;
  if (d.kind === 'approval') {
    if (d.mode === 'quote' && d.quoteRun?.status === 'drafted') return { label: 'Quotation ' + d.quoteRun.number + ' drafted', traces: d.quoteRun.traces };
    if (d.mode === 'request' && d.requestRun && ['approved', 'executed'].includes(d.requestRun.status)) return { label: 'Request ' + (d.requestRun.status === 'executed' ? 'approved and carried out' : 'approved'), traces: d.requestRun.traces };
    return undefined;
  }
  if (d.kind === 'chat') {
    const last = d.chat.traces.at(-1);
    return last && !last.failed && last.steps.some(s => s.status === 'ok' && s.kind !== 'model') ? { label: last.response || 'Answer ready', traces: [last] } : undefined;
  }
  const run = d.run;
  if (!run || run.trace.failed || ['failed', 'empty'].includes(run.status)) return undefined;
  const label = d.kind === 'workflow' ? 'Follow-ups prepared' : d.kind === 'document' ? 'Checklist validated' : 'Briefing ready';
  return { label, traces: run.traces };
}
/** True once the person has run something themselves in this playground. */
export const hasRun = (s?: Sandbox) => savedTraces(s).some(t => !t.failed);

/** Recomputes saved results against a changed configuration, keeping the inputs. */
export function rerun(x: SandboxContext, d: PlaygroundData): PlaygroundData {
  if (d.kind === 'workflow' && d.run) return { ...d, input: { ...d.input, ...ruleInputs(x) }, run: runWorkflow(x, { ...d.input, ...ruleInputs(x) }) };
  if (d.kind === 'document' && d.run) return { ...d, run: runDocuments(x, d.input) };
  if (d.kind === 'intelligence' && d.run) return { ...d, run: runBriefing(x, d.input) };
  if (d.kind === 'approval') {
    const mode = isOn(x.t, x.caps, 'quote') ? d.mode : 'request';
    return { ...d, mode, requestRun: d.requestRun && submitRequest(x, d.request), quoteRun: mode === 'quote' && d.quoteRun ? priceQuote(x, d.quote) : undefined };
  }
  return d;
}
const ruleInputs = (x: SandboxContext) => { const v = ruleValues(x.t, x.caps, x.rules); return { minMonths: v.minMonths ?? 6, maxMonths: v.maxMonths ?? 18 }; };

export type TourStep = { label: string; caption: string; apply: (d: PlaygroundData) => PlaygroundData };

/** The walkthrough's sample answers for a document: every required field filled with a plausible sample value. */
function completeItem(i: DocItem): DocItem {
  const fields = parseFields(i.text);
  const value = (k: string) => /date/i.test(k) ? new Date().toISOString().slice(0, 10) : /^signed$/i.test(k) ? 'yes' : /signed by|name/i.test(k) ? 'Jordan Lee' : /phone/i.test(k) ? '555-0199' : /medication/i.test(k) ? 'None' : 'Provided (sample)';
  return { ...i, text: i.required.map(k => k + ': ' + (fields.find(([f]) => f.toLowerCase() === k.toLowerCase())?.[1] || value(k))).concat(fields.filter(([f]) => !i.required.some(k => k.toLowerCase() === f.toLowerCase())).map(([f, v]) => f + ': ' + v)).join('\n') };
}
/** A renewed document: expiry dates moved two years out. */
const renewItem = (i: DocItem): DocItem => ({ ...completeItem(i), text: completeItem(i).text!.replace(/^((?:Expires|Valid until):\s*)\d{4}-\d{2}-\d{2}$/gim, (_, k) => k + new Date(Date.now() + 730 * 864e5).toISOString().slice(0, 10)) });

export function sandboxTour(x: SandboxContext): TourStep[] {
  const on = (cap: string) => isOn(x.t, x.caps, cap);
  const kind = playgroundKind(x.t);
  if (kind === 'workflow') return [
    { label: 'Run workflow', caption: 'The trigger finds customers who haven’t come back and removes anyone without consent.', apply: d => d.kind === 'workflow' ? { ...d, run: runWorkflow(x, d.input) } : d },
    { label: 'Widen the window to 24 months', caption: 'Adjusting the audience finds more people; consent is checked again.', apply: d => { if (d.kind !== 'workflow') return d; const input = { ...d.input, maxMonths: Math.max(d.input.maxMonths, 24) }; return { ...d, input, run: runWorkflow(x, input) }; } },
    ...(on('send') && x.approval ? [{ label: 'Approve and send', caption: 'Nothing is sent until a person approves the batch.', apply: (d: PlaygroundData) => d.kind === 'workflow' && d.run ? { ...d, run: approveWorkflow(x, d.run) } : d }] : []),
  ];
  if (kind === 'document') return [
    { label: 'Process documents', caption: 'Each document is stored, read and checked against the checklist.', apply: d => d.kind === 'document' ? { ...d, run: runDocuments(x, d.input) } : d },
    { label: 'Add what’s missing', caption: 'The new starter supplies the missing details, and the checklist is checked again.', apply: d => { if (d.kind !== 'document') return d; const input = { items: d.input.items.map(completeItem) }; return { ...d, input, run: runDocuments(x, input) }; } },
    ...(!(on('escalate') && x.approval) ? [{ label: 'Upload the renewed document', caption: 'A document that expires soon is replaced, so the checklist is complete.', apply: (d: PlaygroundData) => { if (d.kind !== 'document') return d; const input = { items: d.input.items.map(renewItem) }; return { ...d, input, run: runDocuments(x, input) }; } }] : []),
    ...(on('escalate') && x.approval ? [{ label: 'Open a case for staff', caption: 'Missing and expiring documents go to a person with the context attached.', apply: (d: PlaygroundData) => d.kind === 'document' && d.run ? { ...d, run: openCase(x, d.run) } : d }] : []),
  ];
  if (kind === 'intelligence') return [
    { label: 'Give me this week’s briefing', caption: 'The briefing reads each dataset and compares it with the week before.', apply: d => d.kind === 'intelligence' ? { ...d, input: { ...d.input, question: 'summary' }, run: runBriefing(x, { ...d.input, question: 'summary' }) } : d },
    { label: 'Anything unusual?', caption: 'Unusual days are flagged against the trailing week, as signals to review.', apply: d => d.kind === 'intelligence' ? { ...d, input: { ...d.input, question: 'unusual' }, run: runBriefing(x, { ...d.input, question: 'unusual' }) } : d },
    ...(on('schedule') ? [{ label: 'Send this every Monday', caption: 'The briefing arrives every week without anyone preparing it.', apply: (d: PlaygroundData) => d.kind === 'intelligence' && d.run ? { ...d, run: scheduleBriefing(x, d.run) } : d }] : []),
  ];
  if (kind === 'approval' && on('quote')) return [
    { label: 'Adjust the quantities', caption: 'The rep sets what the customer asked for.', apply: d => d.kind === 'approval' ? { ...d, mode: 'quote', quote: d.quote.seats !== undefined ? withSeats(d.quote, d.quote.seats + 2) : { ...d.quote, lines: d.quote.lines.map((l, i) => i === 0 ? { ...l, qty: l.qty + 1 } : l) } } : d },
    { label: 'Price the quote', caption: 'The desk prices each line from the price book and checks the discount rules.', apply: d => d.kind === 'approval' ? { ...d, mode: 'quote', quoteRun: priceQuote(x, d.quote) } : d },
    { label: 'Approve as the sales manager', caption: 'A discount above the rep’s limit waits for the sales manager.', apply: d => d.kind === 'approval' && d.quoteRun ? { ...d, quoteRun: reviewQuote(x, d.quoteRun, 'approve') } : d },
    { label: 'Create quotation draft', caption: 'The quotation is drafted for review. Nothing is sent to the customer.', apply: d => d.kind === 'approval' && d.quoteRun ? { ...d, quoteRun: draftQuote(x, d.quoteRun) } : d },
  ];
  return [
    { label: 'Submit with OPS-99', caption: 'Validation catches a wrong cost centre before it reaches anyone.', apply: d => d.kind === 'approval' ? { ...d, mode: 'request', request: { ...d.request, costCentre: 'OPS-99' }, requestRun: submitRequest(x, { ...d.request, costCentre: 'OPS-99' }) } : d },
    { label: 'Submit with OPS-12', caption: 'The complete request routes to the right approver.', apply: d => d.kind === 'approval' ? { ...d, request: { ...d.request, costCentre: 'OPS-12' }, requestRun: submitRequest(x, { ...d.request, costCentre: 'OPS-12' }) } : d },
    { label: 'Approve as Dana Wells', caption: 'The approver decides; the requester sees the status without chasing.', apply: d => d.kind === 'approval' && d.requestRun ? { ...d, requestRun: reviewRequest(x, d.requestRun, 'approve') } : d },
    ...(on('execute') ? [{ label: 'Run the approved action', caption: 'Approved work is carried out without a second hand-off.', apply: (d: PlaygroundData) => d.kind === 'approval' && d.requestRun ? { ...d, requestRun: executeRequest(x, d.requestRun) } : d }] : []),
  ];
}
