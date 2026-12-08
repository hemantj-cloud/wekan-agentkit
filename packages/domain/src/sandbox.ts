import { isOn, ruleValues, type Template } from './catalogue';
import { stock, type DemoClient, type StepStatus, type Trace, type TraceStep } from './conversation';

/**
 * Executable sandboxes for the templates that aren't conversations: a workflow, document processing,
 * approvals, quotes and business intelligence. Everything runs in the browser on fictional sample data;
 * every trace is the sandbox's own input and output, never a production log.
 */
export type SandboxContext = { t: Template; client: DemoClient; caps: string[]; approval: boolean; rules?: Record<string, number> };
export type RunOptions = { fail?: boolean; now?: Date };

let counter = 100000;
/** Continues saved sandbox work without reusing trace ids. */
export const resumeRuns = (traces: Trace[]) => { counter = Math.max(counter, ...traces.map(t => t.id)); };

const on = (x: SandboxContext, cap: string) => isOn(x.t, x.caps, cap);
const rule = (x: SandboxContext, id: string, fallback: number) => ruleValues(x.t, x.caps, x.rules)[id] ?? fallback;
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

type Call = { cap: string; args: Record<string, unknown>; result?: unknown; output: string; business: string; tool?: string; kind?: TraceStep['kind']; status?: StepStatus; uri?: string };

function step(x: SandboxContext, call: Call): TraceStep {
  const cap = x.t.capabilities.find(c => c.id === call.cap);
  const system = cap?.needs ? x.t.integrations.find(i => i.id === cap.needs)?.name : undefined;
  const enabled = !cap || on(x, call.cap);
  return {
    cap: call.cap, name: cap?.name ?? call.cap, tool: call.tool ?? cap?.tool ?? call.cap, kind: call.kind ?? ((cap?.calls ?? 0) > 0 ? 'tool' : 'model'), system,
    status: enabled ? call.status ?? 'ok' : 'skipped',
    input: Object.entries(call.args).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]), args: call.args,
    output: enabled ? call.output : 'Not included in this configuration', result: enabled ? call.result : undefined, business: call.business, uri: call.uri,
  };
}

/** Applies a simulated failure to the first external call, then measures and closes the run. */
function finish(x: SandboxContext, request: string, steps: TraceStep[], value: string, response: string, opts: RunOptions, t0: number): Trace {
  const target = opts.fail ? steps.findIndex(s => s.kind !== 'model' && s.system && (s.status === 'ok' || s.status === 'held')) : -1;
  if (target >= 0) {
    steps[target] = { ...steps[target], status: 'failed', output: 'No response after 10 s (simulated failure)', result: undefined };
    for (let i = target + 1; i < steps.length; i++) steps[i] = { ...steps[i], status: 'not-run', output: 'Not run', result: undefined };
    value = 'The run stops at the failed call, reports it and changes nothing.';
  }
  const model = steps.filter(s => s.kind === 'model' && s.status === 'ok');
  const tokens = model.length
    ? { input: Math.round(x.t.usage.inputTokens / 3) + steps.length * 120, output: Math.ceil(model.map(s => JSON.stringify(s.result ?? s.output)).join('').length / 4) }
    : { input: 0, output: 0 };
  return { id: ++counter, request, steps, value, response, tokens, failed: target >= 0 || undefined, ms: performance.now() - t0 };
}
export const failedStep = (t?: Trace) => t?.steps.find(s => s.status === 'failed');

/* ---------- Workflow: reactivation ---------- */

export type Contact = { name: string; months: number; consent: 'opted-in' | 'unsubscribed' | 'no-consent'; last: string };
const people: [string, number, Contact['consent']][] = [
  ['Ana Ruiz', 7, 'opted-in'], ['Ben Okafor', 9, 'opted-in'], ['Chloe Martin', 6, 'opted-in'], ['Dev Shah', 11, 'opted-in'],
  ['Priya Nair', 8, 'unsubscribed'], ['Tom Lee', 10, 'no-consent'], ['Grace Liu', 3, 'opted-in'], ['Omar Haddad', 14, 'opted-in'],
  ['Lena Fischer', 17, 'opted-in'], ['Sam Carter', 21, 'opted-in'], ['Maya Brooks', 13, 'unsubscribed'], ['Noah Kim', 5, 'opted-in'],
];
const lastThing: Record<DemoClient['kind'], string[]> = {
  insurance: ['Policy renewal', 'Health check-up', 'Plan enquiry'],
  supplier: ['Glove reorder', 'Wound-care order', 'Gown order'], furnishing: ['Office fit-out', 'Planning appointment', 'Storage order'], beauty: ['Colour', 'Haircut', 'Blow-dry'], health: ['Hygiene appointment', 'Check-up', 'Consultation'],
  home: ['Boiler service', 'Repair call-out', 'Installation'], professional: ['Tax review', 'Consultation', 'Project'], retail: ['Online order', 'In-store purchase', 'Online order'],
  organization: ['Programme enquiry', 'Event', 'Membership'], general: ['Order', 'Appointment', 'Visit'],
};
export const contactsFor = (client: DemoClient): Contact[] => people.map(([name, months, consent], i) => ({ name, months, consent, last: lastThing[client.kind][i % 3] }));

export type WorkflowInput = { minMonths: number; maxMonths: number; offer: string };
export type WorkflowRun = { input: WorkflowInput; trace: Trace; matched: Contact[]; eligible: Contact[]; excluded: { name: string; reason: string }[]; draft?: { to: string; subject: string; body: string }; status: 'held' | 'queued' | 'drafted' | 'failed' | 'empty'; traces: Trace[] };

export const workflowDefaults = (x: SandboxContext): WorkflowInput => ({
  minMonths: rule(x, 'minMonths', 6), maxMonths: rule(x, 'maxMonths', 18),
  offer: x.client.kind === 'supplier' ? 'Free next-day delivery on your next order' : x.client.kind === 'health' ? 'A reminder that your check-up is due' : '10% off your next ' + (x.client.kind === 'retail' ? 'order' : 'visit'),
});

const draftFor = (x: SandboxContext, c: Contact, offer: string) => {
  const first = c.name.split(' ')[0];
  return {
    to: c.name, subject: `It’s been a while, ${first}`,
    body: `Hi ${first}, it’s been about ${c.months} months since your last ${c.last.toLowerCase()} with ${x.client.name}. ${offer.trim() ? offer.trim().replace(/\.?$/, '.') + ' ' : ''}Reply to this email and we’ll take care of the rest.`,
  };
};

export function runWorkflow(x: SandboxContext, raw: WorkflowInput, opts: RunOptions = {}): WorkflowRun {
  const t0 = performance.now();
  const input = { ...raw, minMonths: Math.min(raw.minMonths, raw.maxMonths), maxMonths: Math.max(raw.minMonths, raw.maxMonths) };
  const all = contactsFor(x.client);
  const matched = all.filter(c => c.months >= input.minMonths && c.months <= input.maxMonths);
  const eligible = matched.filter(c => c.consent === 'opted-in');
  const excluded = matched.filter(c => c.consent !== 'opted-in').map(c => ({ name: c.name, reason: c.consent === 'unsubscribed' ? 'Unsubscribed' : 'No marketing consent' }));
  const steps = [
    step(x, { cap: 'segment', args: { inactive_months: { min: input.minMonths, max: input.maxMonths } }, result: { matched: matched.length, contacts: matched.map(c => c.name) }, output: `${matched.length} of ${all.length} contacts inactive for ${input.minMonths}–${input.maxMonths} months`, business: 'Found past customers who haven’t come back' }),
    step(x, { cap: 'consent', args: { contacts: matched.map(c => c.name) }, result: { eligible: eligible.map(c => c.name), excluded }, output: `${eligible.length} eligible · ${excluded.length} excluded`, business: 'Removed anyone without marketing consent' }),
  ];
  if (!eligible.length) {
    const trace = finish(x, 'Run win-back workflow', steps, 'Nobody is contacted when nobody is eligible.', 'No eligible contacts', opts, t0);
    return { input, trace, matched, eligible, excluded, status: trace.failed ? 'failed' : 'empty', traces: [trace] };
  }
  const draft = draftFor(x, eligible[0], input.offer);
  steps.push(step(x, { cap: 'draft', args: { contacts: eligible.length, offer: input.offer }, result: { drafts: eligible.length, first: draft }, output: `${eligible.length} personal drafts`, business: 'Wrote a message for each person from their own history' }));
  let status: WorkflowRun['status'] = 'drafted';
  if (on(x, 'send')) {
    if (x.approval) {
      steps.push(step(x, { cap: 'send', args: { recipients: eligible.length, unsubscribe_link: true }, result: { queued: 0, held: eligible.length }, output: 'Held until a person approves the batch', business: 'Waited for approval before sending', status: 'held' }));
      status = 'held';
    } else {
      steps.push(...sendSteps(x, eligible.length));
      status = 'queued';
    }
  } else steps.push(step(x, { cap: 'send', args: {}, output: '', business: 'Would have sent the approved batch' }));
  const trace = finish(x, 'Run win-back workflow', steps, status === 'held' ? 'Personal follow-ups are ready, and nothing sends until a person approves.' : 'Personal follow-ups at a scale nobody has time to write by hand.', status === 'held' ? 'Approval request' : 'Draft batch', opts, t0);
  return { input, trace, matched, eligible, excluded, draft, status: trace.failed ? 'failed' : status, traces: [trace] };
}

const sendSteps = (x: SandboxContext, n: number) => [
  step(x, { cap: 'send', args: { recipients: n, unsubscribe_link: true }, result: { queued: n }, output: `${n} emails queued in the sandbox · nothing was sent`, business: 'Sent the approved batch' }),
  step(x, { cap: 'track', args: { campaign: 'win-back', contacted: n }, result: { updated: n }, output: `Status written to ${n} sample contacts`, business: 'Recorded who was contacted, so replies can be matched later' }),
];

export function approveWorkflow(x: SandboxContext, run: WorkflowRun, opts: RunOptions = {}): WorkflowRun {
  if (run.status !== 'held') return run;
  const t0 = performance.now();
  const trace = finish(x, 'Approve and send the batch', sendSteps(x, run.eligible.length), 'A person approved the batch, then it was queued.', 'Batch queued', opts, t0);
  return { ...run, trace, status: trace.failed ? 'held' : 'queued', traces: [...run.traces, trace] };
}

/* ---------- Document processing: onboarding ---------- */

export type DocItem = { id: string; label: string; required: string[]; text?: string };
export type DocumentInput = { items: DocItem[] };
export type DocResult = { id: string; label: string; provided: boolean; fields: [string, string][]; issues: string[] };
export type DocumentRun = { input: DocumentInput; trace: Trace; results: DocResult[]; done: number; total: number; status: 'complete' | 'issues' | 'held' | 'case' | 'failed'; caseId?: string; traces: Trace[] };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);

export function documentDefaults(x: SandboxContext, now = new Date()): DocumentInput {
  const soon = iso(addDays(now, 20)), later = iso(addDays(now, 900));
  const person = 'Jordan Lee';
  if (x.client.kind === 'health') return { items: [
    { id: 'details', label: 'Personal details', required: ['Name', 'Date of birth', 'Phone'], text: `Name: ${person}\nDate of birth: 1988-04-12\nPhone: 555-0142` },
    { id: 'insurance', label: 'Insurance card', required: ['Insurer', 'Member ID', 'Expires'], text: `Insurer: Northfield Health\nMember ID: NF-220931\nExpires: ${soon}` },
    { id: 'history', label: 'Medical history form', required: ['Allergies', 'Medications', 'Signed'], text: 'Allergies: Penicillin\nMedications: \nSigned: yes' },
    { id: 'consent', label: 'Consent form', required: ['Signed', 'Date'] },
  ] };
  if (x.client.kind === 'organization' || x.client.kind === 'professional') return { items: [
    { id: 'bank', label: 'Bank details', required: ['Account name', 'Account number', 'Routing number'], text: `Account name: ${person}\nAccount number: ••••4821\nRouting number: 021000021` },
    { id: 'rtw', label: 'Right-to-work document', required: ['Document', 'Number', 'Expires'], text: `Document: Passport\nNumber: X1234567\nExpires: ${soon}` },
    { id: 'agreement', label: 'Signed agreement', required: ['Signed by', 'Date'], text: `Signed by: ${person}\nDate: ` },
    { id: 'emergency', label: 'Emergency contact', required: ['Name', 'Phone'] },
  ] };
  return { items: [
    { id: 'company', label: 'Company details', required: ['Company', 'Registration number', 'Address'], text: 'Company: Lee & Co\nRegistration number: 08812345\nAddress: 14 Mill Lane' },
    { id: 'id', label: 'Proof of identity', required: ['Document', 'Number', 'Expires'], text: `Document: Driving licence\nNumber: LEE-88041\nExpires: ${soon}` },
    { id: 'tax', label: 'Tax form', required: ['Tax ID', 'Signed'], text: `Tax ID: 12-3456789\nSigned: yes\nValid until: ${later}` },
    { id: 'agreement', label: 'Signed agreement', required: ['Signed by', 'Date'] },
  ] };
}

export const parseFields = (text = ''): [string, string][] => text.split('\n').map(l => l.match(/^\s*([^:]+?)\s*:\s*(.*?)\s*$/)).filter((m): m is RegExpMatchArray => Boolean(m)).map(m => [m[1], m[2]]);

export function runDocuments(x: SandboxContext, input: DocumentInput, opts: RunOptions = {}): DocumentRun {
  const t0 = performance.now();
  const now = opts.now ?? new Date();
  const within = rule(x, 'expiryDays', 30);
  const results: DocResult[] = input.items.map(item => {
    const provided = Boolean(item.text?.trim());
    const fields = parseFields(item.text);
    const value = (key: string) => fields.find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1] ?? '';
    const issues = provided ? item.required.filter(k => !value(k)).map(k => k + ' is missing') : ['Not provided yet'];
    for (const [k, v] of fields) {
      if (!/expir|valid until/i.test(k) || !/^\d{4}-\d{2}-\d{2}$/.test(v)) continue;
      const days = Math.ceil((new Date(v + 'T00:00:00Z').getTime() - now.getTime()) / 864e5);
      if (days < 0) issues.push(`Expired ${-days} day${days === -1 ? '' : 's'} ago`);
      else if (days <= within) issues.push(`Expires in ${days} day${days === 1 ? '' : 's'} (flagged within ${within})`);
    }
    return { id: item.id, label: item.label, provided, fields, issues };
  });
  const done = results.filter(r => !r.issues.length).length;
  const steps: TraceStep[] = [step(x, { cap: 'guide', args: { person: 'new starter' }, result: { items: input.items.map(i => i.label) }, output: `${input.items.length} checklist items`, business: 'Loaded this person’s checklist' })];
  for (const r of results.filter(r => r.provided)) {
    const file = r.label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.pdf';
    steps.push(step(x, { cap: 'collect', args: { file, folder: 'onboarding/new-starter' }, result: { stored: true, path: 'onboarding/new-starter/' + file }, output: 'Saved to the approved folder', business: 'Stored the document in the right folder' }));
    steps.push(step(x, { cap: 'collect', tool: 'extract_fields', kind: 'model', args: { document: r.label }, result: Object.fromEntries(r.fields), output: `${r.fields.length} fields read`, business: 'Read the fields from the document' }));
  }
  const issues = results.filter(r => r.issues.length).map(r => ({ item: r.label, issues: r.issues }));
  steps.push(step(x, { cap: 'missing', args: { expiry_window_days: within, required: Object.fromEntries(input.items.map(i => [i.label, i.required])) }, result: { complete: done, issues }, output: issues.length ? `${issues.length} item${issues.length === 1 ? '' : 's'} need attention` : 'Nothing missing', business: 'Checked what is incomplete, missing or expiring' }));
  steps.push(step(x, { cap: 'track', args: { complete: done, total: results.length }, result: { progress: `${done}/${results.length}` }, output: `Progress set to ${done} of ${results.length}`, business: 'Updated progress in the case or HR system' }));
  let status: DocumentRun['status'] = issues.length ? 'issues' : 'complete';
  let caseId: string | undefined;
  if (issues.length && on(x, 'escalate')) {
    if (x.approval) { steps.push(step(x, { cap: 'escalate', args: { issues: issues.length, assign: 'Onboarding team' }, output: 'Held until a person confirms', business: 'Prepared a case for staff', status: 'held' })); status = 'held'; }
    else { steps.push(caseStep(x, issues.length)); status = 'case'; caseId = 'ONB-218'; }
  }
  const trace = finish(x, 'Process onboarding documents', steps, issues.length ? 'Problems are caught on arrival, so staff only look at what needs a decision.' : 'A complete set is recorded without anyone checking it by hand.', 'Checklist result', opts, t0);
  return { input, trace, results, done, total: results.length, status: trace.failed ? 'failed' : status, caseId, traces: [trace] };
}
const caseStep = (x: SandboxContext, n: number) => step(x, { cap: 'escalate', args: { issues: n, assign: 'Onboarding team' }, result: { case: 'ONB-218' }, output: 'Case ONB-218 opened in the sandbox', business: 'Opened a case for staff with the checklist attached' });

export function openCase(x: SandboxContext, run: DocumentRun, opts: RunOptions = {}): DocumentRun {
  if (run.status !== 'held') return run;
  const t0 = performance.now();
  const trace = finish(x, 'Open a case for staff', [caseStep(x, run.results.filter(r => r.issues.length).length)], 'Staff only step in when a decision is needed.', 'Case opened', opts, t0);
  return { ...run, trace, status: trace.failed ? 'held' : 'case', caseId: trace.failed ? undefined : 'ONB-218', traces: [...run.traces, trace] };
}

/* ---------- Approvals: internal requests ---------- */

export type RequestInput = { type: 'licence' | 'purchase'; item: string; amount: number; costCentre: string; justification: string };
export const costCentres = [{ id: 'OPS-12', label: 'OPS-12 · Operations' }, { id: 'OPS-14', label: 'OPS-14 · Customer service' }, { id: 'OPS-99', label: 'OPS-99 · Closed' }];
const validCentres = ['OPS-12', 'OPS-14'];
export type Approver = { name: string; role: string; status: 'waiting' | 'approved' | 'rejected' | 'next' };
export type RequestRun = { input: RequestInput; trace: Trace; traces: Trace[]; id?: string; errors: string[]; route: Approver[]; status: 'invalid' | 'pending' | 'approved' | 'rejected' | 'executed' | 'failed'; note?: string };

export const requestDefaults = (): RequestInput => ({ type: 'licence', item: 'Figma · 1 seat', amount: 180, costCentre: 'OPS-12', justification: 'Design reviews with clients' });
export const requestPresets: { label: string; input: RequestInput }[] = [
  { label: 'Software licence', input: requestDefaults() },
  { label: 'Purchase order', input: { type: 'purchase', item: 'Standing desks × 4', amount: 1200, costCentre: 'OPS-14', justification: 'New hires in customer service' } },
];

export function submitRequest(x: SandboxContext, input: RequestInput, opts: RunOptions = {}): RequestRun {
  const t0 = performance.now();
  const threshold = rule(x, 'threshold', 500);
  const errors = [
    ...(!input.item.trim() ? ['Say what is being requested'] : []),
    ...(!(input.amount > 0) ? ['Enter an amount above zero'] : []),
    ...(!validCentres.includes(input.costCentre) ? [input.costCentre + ' isn’t a cost centre you can charge'] : []),
    ...(!input.justification.trim() ? ['Add a reason'] : []),
  ];
  const fields = { type: input.type === 'licence' ? 'Software licence' : 'Purchase order', item: input.item, amount: input.amount, cost_centre: input.costCentre, justification: input.justification };
  const steps = [
    step(x, { cap: 'intake', args: fields, result: { fields: Object.keys(fields).length }, output: 'Structured request built', business: 'Turned the request into a complete form' }),
    step(x, { cap: 'validate', args: { amount: input.amount, cost_centre: input.costCentre }, result: { valid: !errors.length, errors }, output: errors.length ? errors.length + ' problem' + (errors.length === 1 ? '' : 's') + ' found' : 'All fields valid', business: 'Checked every field before anyone sees it' }),
  ];
  if (errors.length) {
    const trace = finish(x, 'Submit request', steps, 'Mistakes are caught before they reach an approver.', 'Validation errors', opts, t0);
    return { input, trace, traces: [trace], errors, route: [], status: trace.failed ? 'failed' : 'invalid' };
  }
  const route: Approver[] = [{ name: 'Dana Wells', role: 'Manager', status: 'waiting' }, ...(input.amount > threshold ? [{ name: 'Finance', role: 'Above ' + whole(threshold), status: 'next' as const }] : [])];
  steps.push(step(x, { cap: 'route', args: { amount: input.amount, department: 'Operations', threshold }, result: { approvers: route.map(a => a.name) }, output: route.map(a => a.name).join(', then '), business: 'Found the right approvers from the approval matrix' }));
  const id = input.type === 'licence' ? 'R-1043' : 'R-1044';
  const trace = finish(x, 'Submit request', steps, 'The request reaches the right approver without anyone forwarding it.', 'Approval route', opts, t0);
  return { input, trace, traces: [trace], id, errors, route: trace.failed ? [] : route, status: trace.failed ? 'failed' : 'pending' };
}

/** A simulated approver's decision. The person reviewing is played by the agency in the sandbox. */
export function reviewRequest(x: SandboxContext, run: RequestRun, decision: 'approve' | 'reject', note = '', opts: RunOptions = {}): RequestRun {
  const i = run.route.findIndex(a => a.status === 'waiting');
  if (run.status !== 'pending' || i < 0) return run;
  const t0 = performance.now();
  const route = run.route.map((a, j) => j === i ? { ...a, status: decision === 'approve' ? 'approved' as const : 'rejected' as const } : j === i + 1 && decision === 'approve' ? { ...a, status: 'waiting' as const } : a);
  const done = decision === 'reject' || route.every(a => a.status === 'approved');
  const steps = [step(x, { cap: 'status', args: { request: run.id, decision, by: run.route[i].name, note }, result: { status: decision === 'reject' ? 'rejected' : done ? 'approved' : 'waiting for ' + route[i + 1].name }, output: (decision === 'approve' ? 'Approved' : 'Rejected') + ' by ' + run.route[i].name + ' (simulated)', business: 'Recorded the decision so the requester can see it' })];
  const trace = finish(x, (decision === 'approve' ? 'Approve' : 'Reject') + ' as ' + run.route[i].name, steps, decision === 'reject' ? 'The requester sees the decision and the reason without chasing anyone.' : 'Each approver sees only what needs their decision.', 'Status update', opts, t0);
  if (trace.failed) return { ...run, trace, traces: [...run.traces, trace] };
  return { ...run, trace, traces: [...run.traces, trace], route, note: note || run.note, status: decision === 'reject' ? 'rejected' : done ? 'approved' : 'pending' };
}

export function executeRequest(x: SandboxContext, run: RequestRun, opts: RunOptions = {}): RequestRun {
  if (run.status !== 'approved' || !on(x, 'execute')) return run;
  const t0 = performance.now();
  const action = run.input.type === 'licence' ? 'Assign ' + run.input.item : 'Raise purchase order for ' + run.input.item;
  const trace = finish(x, 'Run the approved action', [step(x, { cap: 'execute', args: { request: run.id, action, approved_by: run.route.map(a => a.name) }, result: { done: true }, output: action + ' · done in the sandbox', business: 'Carried out the approved action' })], 'Approved work gets done without a second hand-off.', 'Action result', opts, t0);
  return { ...run, trace, traces: [...run.traces, trace], status: trace.failed ? 'approved' : 'executed' };
}

/* ---------- Quotes: the Request & Approval Desk with the quote extension ---------- */

/** `perSeat` lines follow the workstation count when the requirement changes. */
export type QuoteLine = { sku: string; item: string; unit: string; price: number; qty: number; perSeat?: number };
export type QuoteInput = { customer: string; lines: QuoteLine[]; discount: number; seats?: number };
export type QuoteRun = { input: QuoteInput; trace: Trace; traces: Trace[]; subtotal: number; total: number; errors: string[]; route: Approver[]; status: 'invalid' | 'review' | 'ready' | 'drafted' | 'rejected' | 'failed'; number?: string };

/** Representative office-furniture prices for the furnishing demo. Sample data, not any retailer's price list. */
const officeBook = (seats: number): QuoteLine[] => [
  { sku: 'DSK-1680', item: 'Sit/stand desk, 63×31"', unit: 'each', price: 389, qty: seats, perSeat: 1 },
  { sku: 'CHR-2240', item: 'Task chair with armrests', unit: 'each', price: 179, qty: seats, perSeat: 1 },
  { sku: 'DRW-0310', item: 'Drawer unit on castors', unit: 'each', price: 99, qty: seats, perSeat: 1 },
  { sku: 'BKC-0790', item: 'Bookcase, 31½×79"', unit: 'each', price: 69, qty: Math.ceil(seats / 6) },
  { sku: 'SRV-ASM', item: 'Assembly, per workstation', unit: 'workstation', price: 35, qty: seats, perSeat: 1 },
  { sku: 'SRV-DLV', item: 'Delivery to a business address', unit: 'order', price: 199, qty: 1 },
];
/** Sets the workstation count: per-seat lines follow it, shared storage scales with it, other lines keep their quantities. */
export function withSeats(input: QuoteInput, seats: number): QuoteInput {
  const n = Math.max(0, Math.min(500, Math.round(seats)));
  return { ...input, seats: n, lines: input.lines.map(l => l.perSeat ? { ...l, qty: Math.round(n * l.perSeat) } : l.sku === 'BKC-0790' ? { ...l, qty: Math.ceil(n / 6) } : l) };
}

export function priceBook(x: SandboxContext): QuoteLine[] {
  if (x.client.kind === 'furnishing') return officeBook(24);
  const d = stock(x);
  const third = x.client.kind === 'supplier' ? { sku: 'SW-1180', item: 'Alcohol prep pads, sterile · box of 200', unit: 'box', price: 4.9 } : { sku: 'ST-0410', item: 'Stapler, desktop · each', unit: 'each', price: 12.4 };
  return [{ sku: d.main.sku, item: d.main.item, unit: 'case', price: d.main.price, qty: 40 }, { sku: d.second.sku, item: d.second.item, unit: 'case', price: d.second.price, qty: 10 }, { ...third, qty: 0 }];
}
export const quoteDefaults = (x: SandboxContext): QuoteInput => ({ customer: stock(x).customer, lines: priceBook(x), discount: 15, ...(x.client.kind === 'furnishing' ? { seats: 24 } : {}) });
export const quoteCustomers = (x: SandboxContext) => [stock(x).customer, x.client.kind === 'furnishing' ? 'Cedar Row Clinic (sample business customer)' : x.client.kind === 'supplier' ? 'Riverside Clinic (sample account)' : 'Harbour Legal (sample account)'];
export const quoteTotals = (input: QuoteInput) => {
  const subtotal = input.lines.reduce((s, l) => s + l.qty * l.price, 0);
  return { subtotal, total: subtotal * (1 - input.discount / 100) };
};

export function priceQuote(x: SandboxContext, input: QuoteInput, opts: RunOptions = {}): QuoteRun {
  const t0 = performance.now();
  const repLimit = rule(x, 'repLimit', 10), max = rule(x, 'maxDiscount', 20);
  const lines = input.lines.filter(l => l.qty > 0);
  const { subtotal, total } = quoteTotals({ ...input, lines });
  const errors = [...(!lines.length ? ['Add at least one product'] : []), ...(input.discount > max ? [`No discount above ${max}% is allowed`] : [])];
  const steps = [
    step(x, { cap: 'quote', tool: 'search_price_book', args: { customer: input.customer, ...(input.seats !== undefined ? { workstations: input.seats } : {}), skus: lines.map(l => l.sku) }, result: { lines: lines.map(l => ({ sku: l.sku, list_price: l.price, unit: l.unit })) }, output: `${lines.length} price-book match${lines.length === 1 ? '' : 'es'} · list prices`, business: 'Found each product and its list price in the price book' }),
    step(x, { cap: 'validate', args: { discount_pct: input.discount, rep_limit_pct: repLimit, max_discount_pct: max }, result: { valid: !errors.length, needs_approval: input.discount > repLimit && !errors.length, errors }, output: errors.length ? errors.join('; ') : input.discount > repLimit ? `${input.discount}% is above the ${repLimit}% rep limit · needs a manager` : 'Within the rep’s limit', business: 'Checked the discount against the pricing rules' }),
  ];
  const base = { input, subtotal, total, errors };
  if (errors.length) {
    const trace = finish(x, 'Price the quote', steps, 'Quotes that break the pricing rules never reach a customer.', 'Validation errors', opts, t0);
    return { ...base, trace, traces: [trace], route: [], status: trace.failed ? 'failed' : 'invalid' };
  }
  if (input.discount > repLimit) {
    steps.push(step(x, { cap: 'route', args: { reason: `Discount above ${repLimit}%`, discount_pct: input.discount }, result: { approver: 'Dana Wells · Sales manager' }, output: 'Waiting for Dana Wells, sales manager', business: 'Routed the discount to the sales manager' }));
    const trace = finish(x, 'Price the quote', steps, 'Larger discounts get the right approval every time.', 'Approval request', opts, t0);
    return { ...base, trace, traces: [trace], route: trace.failed ? [] : [{ name: 'Dana Wells', role: 'Sales manager', status: 'waiting' }], status: trace.failed ? 'failed' : 'review' };
  }
  if (!x.approval) {
    steps.push(draftStep(x, input));
    const trace = finish(x, 'Price and draft the quote', steps, 'The quotation is drafted without copying numbers between tools.', 'Quotation', opts, t0);
    return { ...base, trace, traces: [trace], route: [], status: trace.failed ? 'failed' : 'drafted', number: trace.failed ? undefined : 'Q-2041' };
  }
  const trace = finish(x, 'Price the quote', steps, 'A priced quote in seconds instead of rebuilding it by hand.', 'Quotation preview', opts, t0);
  return { ...base, trace, traces: [trace], route: [], status: trace.failed ? 'failed' : 'ready' };
}
const draftStep = (x: SandboxContext, input: QuoteInput) => step(x, { cap: 'quote', tool: 'create_quote_draft', args: { customer: input.customer, lines: input.lines.filter(l => l.qty > 0).length, discount_pct: input.discount }, result: { quote: 'Q-2041', status: 'draft' }, output: 'Quotation Q-2041 drafted in the sandbox · nothing sent', business: 'Created the quotation draft for review' });

export function reviewQuote(x: SandboxContext, run: QuoteRun, decision: 'approve' | 'reject', opts: RunOptions = {}): QuoteRun {
  if (run.status !== 'review') return run;
  const t0 = performance.now();
  const trace = finish(x, (decision === 'approve' ? 'Approve' : 'Reject') + ' as Dana Wells', [step(x, { cap: 'route', tool: 'record_decision', kind: 'model', args: { decision, discount_pct: run.input.discount }, result: { decision }, output: (decision === 'approve' ? 'Approved' : 'Rejected') + ' by Dana Wells (simulated)', business: 'Recorded the manager’s decision' })], decision === 'approve' ? 'The rep can go ahead with the approved discount.' : 'The rep sees the decision and can requote.', 'Decision', opts, t0);
  return { ...run, trace, traces: [...run.traces, trace], route: [{ name: 'Dana Wells', role: 'Sales manager', status: decision === 'approve' ? 'approved' : 'rejected' }], status: decision === 'approve' ? 'ready' : 'rejected' };
}

export function draftQuote(x: SandboxContext, run: QuoteRun, opts: RunOptions = {}): QuoteRun {
  if (run.status !== 'ready') return run;
  const t0 = performance.now();
  const trace = finish(x, 'Create quotation draft', [draftStep(x, run.input)], 'The quotation is ready for review without copying numbers between tools.', 'Quotation', opts, t0);
  return { ...run, trace, traces: [...run.traces, trace], status: trace.failed ? 'ready' : 'drafted', number: trace.failed ? undefined : 'Q-2041' };
}

/* ---------- Business intelligence: the briefing ---------- */

export type Metric = { id: string; label: string; unit: 'count' | 'usd' | 'pct'; base: number; agg: 'sum' | 'avg'; planted?: number };
const metricSets: Partial<Record<DemoClient['kind'], Metric[]>> = {
  retail: [{ id: 'orders', label: 'Orders', unit: 'count', base: 58, agg: 'sum' }, { id: 'revenue', label: 'Revenue', unit: 'usd', base: 4100, agg: 'sum' }, { id: 'aov', label: 'Average order', unit: 'usd', base: 70, agg: 'avg' }, { id: 'refunds', label: 'Refunds', unit: 'count', base: 3, agg: 'sum', planted: 3 }],
  health: [{ id: 'appointments', label: 'Appointments', unit: 'count', base: 41, agg: 'sum' }, { id: 'noshows', label: 'No-shows', unit: 'count', base: 6, agg: 'sum', planted: 2.2 }, { id: 'newpatients', label: 'New patients', unit: 'count', base: 4.4, agg: 'sum' }, { id: 'revenue', label: 'Revenue', unit: 'usd', base: 5900, agg: 'sum' }],
  supplier: [{ id: 'orders', label: 'Orders', unit: 'count', base: 410, agg: 'sum' }, { id: 'fillrate', label: 'Fill rate', unit: 'pct', base: 96.5, agg: 'avg' }, { id: 'backorders', label: 'Backorders', unit: 'count', base: 14, agg: 'sum', planted: 2.2 }, { id: 'revenue', label: 'Revenue', unit: 'usd', base: 182000, agg: 'sum' }],
  organization: [{ id: 'shipments', label: 'Shipments', unit: 'count', base: 450, agg: 'sum' }, { id: 'ontime', label: 'On-time', unit: 'pct', base: 94, agg: 'avg' }, { id: 'approvals', label: 'Open approvals', unit: 'count', base: 5, agg: 'sum', planted: 2.4 }, { id: 'overtime', label: 'Overtime hours', unit: 'count', base: 30, agg: 'sum' }],
};
const generalSet: Metric[] = [{ id: 'revenue', label: 'Revenue', unit: 'usd', base: 2600, agg: 'sum' }, { id: 'customers', label: 'New customers', unit: 'count', base: 4, agg: 'sum' }, { id: 'overdue', label: 'Overdue invoices', unit: 'count', base: 1, agg: 'sum', planted: 3.5 }, { id: 'enquiries', label: 'Enquiries', unit: 'count', base: 9, agg: 'sum' }];
export const metricsFor = (client: DemoClient) => metricSets[client.kind] ?? generalSet;

const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** The planted outlier sits four days before the end of the series. */
export const plantedDay = 4;
/** 56 days of deterministic sample data for one metric, oldest first. */
export function seriesFor(client: DemoClient, m: Metric, days = 56) {
  const next = rng(hash(client.host + m.id));
  return Array.from({ length: days }, (_, i) => {
    const trend = 1 + (i / days) * 0.06;
    const noise = m.unit === 'pct' ? (next() - 0.5) * 1.2 : 1 + (next() - 0.5) * 0.14;
    let v = m.unit === 'pct' ? m.base + noise : m.base * trend * noise;
    if (m.planted && i === days - plantedDay) v *= m.planted;
    return m.unit === 'pct' ? Math.round(v * 10) / 10 : m.unit === 'usd' ? Math.round(v * 100) / 100 : Math.max(0, Math.round(v));
  });
}

export type BriefingQuestion = 'summary' | 'change' | 'unusual';
export type BriefingInput = { metrics: string[]; days: 7 | 14 | 28; question: BriefingQuestion };
export type Kpi = { id: string; label: string; unit: Metric['unit']; value: number; previous: number; change: number };
export type Flag = { metric: string; label: string; date: string; value: number; expected: number; deviation: number };
export type BriefingRun = { input: BriefingInput; trace: Trace; traces: Trace[]; kpis: Kpi[]; series: { id: string; label: string; unit: Metric['unit']; values: number[]; dates: string[] }[]; flags: Flag[]; summary: string; status: 'done' | 'scheduled' | 'held' | 'failed' | 'empty' };

export const briefingDefaults = (x: SandboxContext): BriefingInput => ({ metrics: metricsFor(x.client).map(m => m.id), days: 7, question: 'summary' });
export const briefingQuestions: { id: BriefingQuestion; label: string }[] = [{ id: 'summary', label: 'Give me this week’s briefing' }, { id: 'change', label: 'What changed most?' }, { id: 'unusual', label: 'Anything unusual?' }];

export const formatMetric = (unit: Metric['unit'], v: number) => unit === 'usd' ? (v >= 1000 ? whole(v) : usd(v)) : unit === 'pct' ? v.toFixed(1) + '%' : Math.round(v).toLocaleString('en-US');
const dayLabel = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function runBriefing(x: SandboxContext, input: BriefingInput, opts: RunOptions = {}): BriefingRun {
  const t0 = performance.now();
  const now = opts.now ?? new Date();
  const threshold = rule(x, 'flagPct', 25);
  const chosen = metricsFor(x.client).filter(m => input.metrics.includes(m.id));
  const total = 56;
  const dates = Array.from({ length: total }, (_, i) => dayLabel(addDays(now, i - total)));
  const raw = chosen.map(m => ({ m, values: seriesFor(x.client, m, total) }));
  const n = input.days;
  const agg = (m: Metric, vs: number[]) => m.agg === 'sum' ? vs.reduce((s, v) => s + v, 0) : vs.reduce((s, v) => s + v, 0) / Math.max(1, vs.length);
  const kpis: Kpi[] = raw.map(({ m, values }) => {
    const value = agg(m, values.slice(-n)), previous = agg(m, values.slice(-2 * n, -n));
    return { id: m.id, label: m.label, unit: m.unit, value, previous, change: m.unit === 'pct' ? value - previous : previous ? (value - previous) / previous * 100 : 0 };
  });
  const flags: Flag[] = [];
  if (on(x, 'anomalies')) for (const { m, values } of raw) for (let i = total - n; i < total; i++) {
    const before = values.slice(i - 7, i);
    const expected = before.reduce((s, v) => s + v, 0) / before.length;
    const deviation = m.unit === 'pct' ? values[i] - expected : expected ? (values[i] - expected) / expected * 100 : 0;
    if (Math.abs(deviation) > (m.unit === 'pct' ? threshold / 5 : threshold)) flags.push({ metric: m.id, label: m.label, date: dates[i], value: values[i], expected, deviation });
  }
  const steps: TraceStep[] = chosen.map(m => step(x, { cap: 'connect', kind: 'resource', tool: 'resources/read', uri: `metrics://${m.id}?days=${2 * n}`, args: { uri: `metrics://${m.id}?days=${2 * n}` }, result: { metric: m.id, points: 2 * n, as_of: dates[total - 1] }, output: `${2 * n} daily values`, business: 'Read the agreed metric from the connected source' }));
  if (!chosen.length) {
    const trace = finish(x, briefingQuestions.find(q => q.id === input.question)!.label, steps, 'Nothing is reported without data to report from.', 'No datasets selected', opts, t0);
    return { input, trace, traces: [trace], kpis, series: [], flags, summary: '', status: trace.failed ? 'failed' : 'empty' };
  }
  steps.push(step(x, { cap: 'qa', args: { metrics: chosen.map(m => m.id), period_days: n, compare_to: 'previous period' }, result: kpis.map(k => ({ metric: k.id, value: Math.round(k.value * 100) / 100, previous: Math.round(k.previous * 100) / 100 })), output: `${kpis.length} totals compared with the previous ${n} days`, business: 'Totalled each metric and compared it with the period before', status: input.question === 'summary' || on(x, 'qa') ? 'ok' : 'skipped' }));
  steps.push(step(x, { cap: 'anomalies', args: { threshold_pct: threshold, baseline: 'trailing 7 days' }, result: { flags: flags.map(f => ({ metric: f.metric, date: f.date, deviation_pct: Math.round(f.deviation) })) }, output: flags.length ? `${flags.length} flag${flags.length === 1 ? '' : 's'}` : 'No changes above ' + threshold + '%', business: 'Looked for unusual days against the trailing week' }));
  const summary = summarise(x, input, kpis, flags, n);
  steps.push(step(x, { cap: 'summary', args: { question: input.question, metrics: kpis.length, flags: flags.length }, result: { text: summary }, output: 'Summary written from the numbers above', business: 'Wrote the summary, citing only the computed numbers' }));
  const trace = finish(x, briefingQuestions.find(q => q.id === input.question)!.label, steps, 'The week in seconds instead of assembling a report.', 'Briefing', opts, t0);
  return { input, trace, traces: [trace], kpis, flags, summary, status: trace.failed ? 'failed' : 'done', series: raw.map(({ m, values }) => ({ id: m.id, label: m.label, unit: m.unit, values: values.slice(-2 * n), dates: dates.slice(-2 * n) })) };
}

function summarise(x: SandboxContext, input: BriefingInput, kpis: Kpi[], flags: Flag[], n: number) {
  const change = (k: Kpi) => k.unit === 'pct' ? `${k.change >= 0 ? '+' : '−'}${Math.abs(k.change).toFixed(1)} pts` : `${k.change >= 0 ? '+' : '−'}${Math.abs(Math.round(k.change))}%`;
  const line = (k: Kpi) => `${k.label} ${formatMetric(k.unit, k.value)} (${change(k)})`;
  const flagText = flags.length ? ` ${flags[0].label} on ${flags[0].date}: ${formatMetric(kpis.find(k => k.id === flags[0].metric)!.unit, flags[0].value)} against an expected ${formatMetric(kpis.find(k => k.id === flags[0].metric)!.unit, flags[0].expected)}. That’s a signal to review, not a conclusion.` : '';
  if (input.question === 'change') {
    if (!on(x, 'qa')) return 'Follow-up questions aren’t switched on in this configuration.';
    const top = [...kpis].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
    return `${top.label} moved most: ${line(top)} against the previous ${n} days. The data shows when it changed, not why.`;
  }
  if (input.question === 'unusual') {
    if (!on(x, 'anomalies')) return 'Anomaly detection isn’t switched on, so only the agreed metrics are reported.';
    return flags.length ? `${flags.length} unusual day${flags.length === 1 ? '' : 's'} in the last ${n} days.${flagText}` : `Nothing moved more than the ${rule(x, 'flagPct', 25)}% threshold in the last ${n} days.`;
  }
  return `${x.client.name}, last ${n} days: ${kpis.map(line).join('; ')}.${flagText}`;
}

export function scheduleBriefing(x: SandboxContext, run: BriefingRun, opts: RunOptions = {}): BriefingRun {
  if (run.status !== 'done' || !on(x, 'schedule')) return run;
  const t0 = performance.now();
  const trace = finish(x, 'Send this every Monday', [step(x, { cap: 'schedule', args: { when: 'Mondays 08:00', to: 'Leadership channel' }, result: { scheduled: true }, output: 'Scheduled in the sandbox · nothing will be delivered', business: 'Scheduled the briefing' })], 'The briefing arrives every week without anyone preparing it.', 'Schedule', opts, t0);
  return { ...run, trace, traces: [...run.traces, trace], status: trace.failed ? 'done' : 'scheduled' };
}

/* ---------- Checks used by Test ---------- */

export type SandboxCheck = { id: string; name: string; expected: string; actual: string; passed: boolean; trace?: Trace };

/** Runs each sandbox through its defaults and its edge cases. Only templates with a sandbox have checks. */
export function sandboxChecks(x: SandboxContext): SandboxCheck[] {
  const out: SandboxCheck[] = [];
  const now = new Date();
  if (x.t.id === 'reactivation') {
    const run = runWorkflow(x, workflowDefaults(x));
    const leaked = run.eligible.filter(c => c.consent !== 'opted-in');
    out.push({ id: 'sandbox-consent', name: 'Workflow never contacts people without consent', expected: 'Unsubscribed and non-consenting contacts are excluded before drafting.', actual: leaked.length ? leaked.length + ' ineligible contact(s) reached the batch.' : `${run.excluded.length} excluded, ${run.eligible.length} eligible.`, passed: !leaked.length && run.eligible.length > 0, trace: run.trace });
    if (on(x, 'send')) out.push({ id: 'sandbox-held', name: 'Batch waits for approval', expected: x.approval ? 'Nothing is queued until a person approves.' : 'Approval is off, so the batch queues straight away.', actual: run.status === 'held' ? 'Held for approval.' : run.status === 'queued' ? 'Queued without approval.' : 'Stopped: ' + run.status, passed: x.approval ? run.status === 'held' : run.status === 'queued', trace: run.trace });
  }
  if (x.t.id === 'onboarding') {
    const run = runDocuments(x, documentDefaults(x, now), { now });
    const flagged = run.results.some(r => r.issues.some(i => /^Expires in/.test(i)));
    const missing = run.results.some(r => r.issues.includes('Not provided yet'));
    out.push({ id: 'sandbox-documents', name: 'Documents are checked on arrival', expected: 'A missing document and one that expires soon are both flagged.', actual: [missing ? 'Missing document flagged' : 'Missing document not flagged', flagged ? 'expiring document flagged' : 'expiring document not flagged'].join('; ') + '.', passed: flagged && missing, trace: run.trace });
  }
  if (x.t.id === 'requests' && !on(x, 'quote')) {
    const bad = submitRequest(x, { ...requestDefaults(), costCentre: 'OPS-99' });
    out.push({ id: 'sandbox-validate', name: 'Invalid cost centre is caught', expected: 'OPS-99 is rejected before it reaches an approver.', actual: bad.status === 'invalid' ? bad.errors.join('; ') : 'Submitted to ' + bad.route.map(a => a.name).join(', '), passed: bad.status === 'invalid', trace: bad.trace });
    const big = submitRequest(x, requestPresets[1].input);
    out.push({ id: 'sandbox-threshold', name: 'Large requests reach Finance', expected: `Requests above ${whole(rule(x, 'threshold', 500))} need Finance after the manager.`, actual: 'Route: ' + big.route.map(a => a.name).join(' → '), passed: big.route.some(a => a.name === 'Finance') === (1200 > rule(x, 'threshold', 500)), trace: big.trace });
  }
  if (x.t.id === 'requests' && on(x, 'quote')) {
    const run = priceQuote(x, quoteDefaults(x));
    const repLimit = rule(x, 'repLimit', 10), max = rule(x, 'maxDiscount', 20);
    out.push({ id: 'sandbox-discount', name: 'Discounts follow the pricing rules', expected: `15% ${15 > max ? 'is rejected' : 15 > repLimit ? 'goes to a manager' : 'is within the rep limit'}.`, actual: run.status === 'review' ? 'Routed to Dana Wells.' : run.status === 'invalid' ? run.errors.join('; ') : 'Ready without approval.', passed: 15 > max ? run.status === 'invalid' : 15 > repLimit ? run.status === 'review' : ['ready', 'drafted'].includes(run.status), trace: run.trace });
    const over = priceQuote(x, { ...quoteDefaults(x), discount: max + 5 });
    out.push({ id: 'sandbox-max-discount', name: 'Discounts above the maximum are refused', expected: `${max + 5}% is refused.`, actual: over.status === 'invalid' ? over.errors.join('; ') : 'Accepted', passed: over.status === 'invalid', trace: over.trace });
  }
  if (x.t.id === 'briefing') {
    const run = runBriefing(x, { ...briefingDefaults(x), question: 'unusual' }, { now });
    const planted = metricsFor(x.client).find(m => m.planted);
    if (on(x, 'anomalies') && planted) out.push({ id: 'sandbox-anomaly', name: 'A planted outlier is flagged', expected: `The planted ${planted.label.toLowerCase()} outlier is flagged with its evidence.`, actual: run.flags.length ? run.flags.map(f => f.label + ' on ' + f.date).join('; ') : 'Nothing flagged', passed: run.flags.some(f => f.metric === planted.id), trace: run.trace });
    const empty = runBriefing(x, { ...briefingDefaults(x), metrics: [] }, { now });
    out.push({ id: 'sandbox-no-data', name: 'No numbers without data', expected: 'With no datasets selected, nothing is summarised.', actual: empty.summary ? 'Summary written: ' + empty.summary : 'No summary written.', passed: !empty.summary, trace: empty.trace });
  }
  return out;
}
