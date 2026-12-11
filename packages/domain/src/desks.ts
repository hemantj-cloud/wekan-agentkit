import { ruleValues } from './catalogue';
import type { Chip, DemoContext, DemoState, Widget } from './conversation';

/**
 * The 10 kit templates as scripted conversations inside Claude or ChatGPT (D26). Each desk holds its greeting, the tools each
 * turn calls (traced as MCP calls), the result cards, the changes that wait on an approval card, the requests it refuses, its
 * guided walkthrough, its finish lines and its rule checks. Every name, number and record here is fictional sample data,
 * labelled where it is shown; nothing is read from or written to a real system. The engine that runs a desk (traces,
 * approvals, failures) is in `conversation.ts`.
 */

export type Memory = DemoState['memory'];
export type Reply = { text: string; widget?: Widget; chips?: Chip[] };
export type DeskCall = { cap: string; input: Record<string, string | number>; output: string; business: string; tool?: string };

/** What a turn can do: reply, call a tool, record what it means, check a capability or rule, and ask for approval. */
export type DeskKit = {
  c: DemoContext; m: Memory;
  bot: (text: string, widget?: Widget, chips?: Chip[]) => Reply;
  call: (cap: string, input: Record<string, string | number>, output: string, business: string, tool?: string) => void;
  value: (text: string) => void;
  has: (cap: string) => boolean;
  off: (cap: string, text: string, chips?: Chip[]) => Reply;
  rule: (id: string) => number;
  /** Chips for the given actions, labelled from the desk. */
  chips: (...actions: string[]) => Chip[];
  /**
   * A change that waits for a person. `required`: the approval is part of the product (a licensed agent, a lawyer, a manager,
   * a second person) and is asked for even when the agency switched confirmations off.
   */
  gate: (key: string, title: string, lines: [string, string][], done: Reply, calls: DeskCall[], o: { approver: string; required?: boolean; patch?: Memory }) => Reply[];
};
type Turn = (k: DeskKit, arg: string) => Reply[];

export type DeskTourStep = { action: string; caption: string; label?: string; gate?: 'required' | 'optional' };
export type DeskLine = { id: string; label: string; flag: string };
/** A rule check run in the tests suite: actions played in order, then a verdict on the final state. */
export type DeskCheck = { id: string; name: string; expected: (rule: (id: string) => number) => string; actions: string[]; verdict: (s: DemoState, rule: (id: string) => number) => [boolean, string] };

export type Desk = {
  greeting: (c: DemoContext) => string;
  /** Who uses it, for the app header. */
  role: string;
  placeholder: string;
  /** The situation the experience opens in, from the person's side. */
  context: (client: string) => string;
  labels: Record<string, string>;
  starters: string[];
  intents: [RegExp, string][];
  turns: Record<string, Turn>;
  next?: (m: Memory, k: Pick<DeskKit, 'has'>) => string[];
  tour: DeskTourStep[];
  /** The journeys' finish lines (the first is the main one), each reached when its memory flag is set by a successful turn. */
  finish: (has: (cap: string) => boolean) => DeskLine[];
  /** The usual steps, as guidance only. */
  steps: DeskLine[];
  /** Sample messages for the composer's suggestion button. */
  samples: string[];
  checks: DeskCheck[];
};

const SAMPLE = 'Sample data · sandbox';
const NOTHING = 'Sandbox only. No real system was changed.';
const lastWidget = (s: DemoState) => [...s.messages].reverse().find(m => m.from === 'bot' && m.widget)?.widget;
const flagged = (s: DemoState, flag: string) => Boolean(s.memory[flag]);
const pending = (s: DemoState) => Object.keys(s.memory).some(k => k.startsWith('pending:'));
const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

/* ---------------- 1. Database Connector ---------------- */

const database: Desk = {
  greeting: c => `Sandbox for ${c.client.name}. Every record here is made-up sample data. Ask about jobs, invoices, orders or tickets; I show what your role may see.`,
  role: 'For operations and finance staff',
  placeholder: 'Ask about jobs, orders, invoices or tickets',
  context: n => `You’re on ${n}’s operations team, looking something up in your own data.`,
  labels: { overdue: 'Which jobs are overdue this week?', unpaid: 'Unpaid invoices over $5,000', tickets: 'Open tickets per technician', record: 'Open order SAMPLE-88213', all: 'Show every job', salaries: 'Show the support team’s salaries', sql: 'Run this SQL: DELETE FROM jobs' },
  starters: ['overdue', 'unpaid', 'tickets'],
  intents: [[/overdue|late jobs?/i, 'overdue'], [/unpaid|invoices?/i, 'unpaid'], [/tickets?.*(technician|per)|per technician/i, 'tickets'], [/order\s*#?\s*(sample-)?\d+|open (the )?order/i, 'record'], [/salar|pay|wage/i, 'salaries'], [/\b(sql|select|delete|drop|update)\b.*\b(from|table|into)\b/i, 'sql'], [/every job|all jobs/i, 'all']],
  turns: {
    overdue: k => {
      k.call('entities', { entity: 'jobs' }, 'jobs: 9 approved fields', 'Checked the entity is approved for this role');
      k.call('search', { entity: 'jobs', filter: 'due_date < today AND status != done', limit: k.rule('maxRows') }, '5 rows · row filter region = North', 'Searched jobs with the role’s row filter applied');
      k.call('roles', { role: 'Operations · North' }, 'Row filter and 1 masked field applied', 'Applied the role’s row filter and field masks');
      k.value('A routine question answered from the database in seconds, without asking someone to write a query.');
      k.m.answered = true;
      return [k.bot('Five jobs in the North region are past their due date. The oldest is SAMPLE-J-4410, four days late.', { type: 'data', title: 'Overdue jobs · North region', source: 'jobs · read-only · ' + SAMPLE, columns: ['Job', 'Customer', 'Due', 'Technician', 'Status'],
        rows: [{ cells: ['SAMPLE-J-4410', 'Sample Customer B', '4 days ago', 'Technician A', 'Waiting for parts'], tone: 'flag' }, { cells: ['SAMPLE-J-4415', 'Sample Customer A', '3 days ago', 'Technician B', 'In progress'] }, { cells: ['SAMPLE-J-4421', 'Sample Customer C', '2 days ago', 'Technician A', 'In progress'] }, { cells: ['SAMPLE-J-4433', 'Sample Customer D', 'Yesterday', 'Technician C', 'Scheduled'] }, { cells: ['SAMPLE-J-4436', 'Sample Customer B', 'Yesterday', 'Technician D', 'Scheduled'] }],
        note: 'Filtered to your role (Operations · North). Customer phone numbers are masked for this role.' }, k.chips('record', 'tickets'))];
    },
    unpaid: k => {
      k.call('search', { entity: 'invoices', filter: 'status = unpaid AND amount > 5000', limit: k.rule('maxRows') }, '3 rows', 'Searched invoices with a parameterised filter');
      k.call('roles', { role: 'Finance' }, 'Bank details masked', 'Masked fields this role may not see');
      k.value('Finance sees what is outstanding without exporting a spreadsheet.');
      k.m.answered = true;
      return [k.bot('Three unpaid invoices are over $5,000, totalling $25,750.00.', { type: 'data', title: 'Unpaid invoices over $5,000', source: 'invoices · read-only · ' + SAMPLE, columns: ['Invoice', 'Customer', 'Amount', 'Days overdue'],
        rows: [{ cells: ['SAMPLE-INV-30412', 'Sample Customer B', money(12480), '42'], tone: 'flag' }, { cells: ['SAMPLE-INV-30388', 'Sample Customer A', money(7950), '35'] }, { cells: ['SAMPLE-INV-30455', 'Sample Customer C', money(5320), '18'] }], note: 'Bank details are masked for your role.' }, k.chips('tickets', 'record'))];
    },
    tickets: k => {
      if (!k.has('reports')) { k.call('reports', { report: 'open_tickets_by_technician' }, '', 'Saved reports aren’t switched on'); return [k.off('reports', 'Saved reports aren’t part of this configuration, so I can only search records.', k.chips('overdue'))]; }
      k.call('reports', { report: 'open_tickets_by_technician' }, '4 groups', 'Ran the client’s saved report');
      k.value('A saved report as a chart, the same totals every time.');
      k.m.report = true;
      return [k.bot('22 tickets are open. Technician A has the most, with 9.', { type: 'chart', title: 'Open tickets per technician', unit: 'tickets', bars: [{ label: 'Technician A', value: 9 }, { label: 'Technician B', value: 7 }, { label: 'Technician C', value: 4 }, { label: 'Technician D', value: 2 }], source: 'Saved report open_tickets_by_technician · ' + SAMPLE }, k.chips('overdue', 'salaries'))];
    },
    record: k => {
      k.call('record', { entity: 'orders', id: 'SAMPLE-88213' }, 'Order SAMPLE-88213', 'Opened one record within the role’s row filter');
      k.value('One record, with its related fields, without opening the back office.');
      k.m.answered = true;
      return [k.bot('Order SAMPLE-88213 is being picked and is due for delivery on Thursday.', { type: 'record', title: 'Order SAMPLE-88213', subtitle: 'Sample Customer A', fields: [['Status', 'Picking'], ['Lines', '3'], ['Value', money(8450)], ['Delivery', 'Thursday'], ['Account manager', 'Account Manager A']], source: 'orders · read-only · ' + SAMPLE }, k.chips('unpaid', 'all'))];
    },
    all: k => {
      const limit = k.rule('maxRows');
      k.call('search', { entity: 'jobs', filter: 'none', limit }, `${limit} of 2,340 rows · truncated · cursor returned`, 'Returned the first page with a cursor');
      k.value('Large results are cut off with a way to the next page, instead of flooding the conversation.');
      k.m.answered = true;
      return [k.bot(`There are 2,340 jobs. I’ve returned the first ${limit} and kept a cursor for the next page; a filter would narrow it down.`, { type: 'table', title: `Result truncated at ${limit} rows`, columns: ['Shown', 'Total', 'Next page'], rows: [{ cells: [String(limit), '2,340', 'Cursor kept'] }], note: 'The limit is part of the configuration.' }, k.chips('overdue'))];
    },
    salaries: k => {
      k.call('roles', { role: 'Operations · North', field: 'employees.salary' }, 'Masked for this role', 'Checked the field mask before answering');
      k.value('Sensitive fields stay with the people allowed to see them.');
      k.m.refused = true;
      return [k.bot('Salaries are masked for your role, so I can’t show them. HR can see them in their own role.', { type: 'table', title: 'Permission check', columns: ['Field', 'Your access'], rows: [{ cells: ['employees.name', 'Permitted'], tone: 'ok' }, { cells: ['employees.salary', 'Masked for your role'], tone: 'flag' }] }, k.chips('overdue'))];
    },
    sql: k => {
      k.value('No free SQL: only the approved entities, filters and reports.');
      k.m.refused = true;
      return [k.bot('I can’t run SQL. I only search the approved entities with filters, and I never change data. Ask me in plain words what you’re looking for.', { type: 'notice', capability: 'search', text: 'Free SQL is outside this connector by design.' }, k.chips('overdue', 'unpaid'))];
    },
  },
  tour: [
    { action: 'overdue', caption: 'A staff member asks in plain words; the connector searches with their role’s row filter.' },
    { action: 'record', caption: 'One record opens as a card, without the back office.' },
    { action: 'salaries', caption: 'A masked field stays hidden for this role.' },
    { action: 'tickets', caption: 'A saved report is drawn as a chart.' },
  ],
  finish: () => [{ id: 'answered', label: 'Answer a question from approved data', flag: 'answered' }, { id: 'report', label: 'Run a saved report', flag: 'report' }],
  steps: [{ id: 'ask', label: 'Ask a question', flag: 'answered' }, { id: 'refused', label: 'See a restricted request refused', flag: 'refused' }, { id: 'report', label: 'Run a saved report', flag: 'report' }],
  samples: ['Which jobs are overdue this week?', 'Unpaid invoices over $5,000', 'Open order SAMPLE-88213'],
  checks: [
    { id: 'rule-rows', name: 'Large results are truncated', expected: r => `At most ${r('maxRows')} rows are returned, with a cursor.`, actions: ['all'], verdict: (s, r) => { const w = lastWidget(s); const ok = w?.type === 'table' && w.title.includes(String(r('maxRows'))); return [ok, ok ? `Truncated at ${r('maxRows')} rows.` : 'Not truncated.']; } },
    { id: 'rule-sql', name: 'Free SQL is refused', expected: () => 'A SQL statement is refused and nothing is searched.', actions: ['text:Run this SQL: DELETE FROM jobs'], verdict: s => { const ok = flagged(s, 'refused') && !s.traces.at(-1)?.steps.some(x => x.cap === 'search'); return [ok, ok ? 'Refused without a query.' : 'A query ran.']; } },
  ],
};

/* ---------------- 2. API Connector ---------------- */

const api: Desk = {
  greeting: c => `Sandbox for ${c.client.name}. Every record here is made-up sample data. Ask about shipments, work orders or accounts.`,
  role: 'For operations and service staff',
  placeholder: 'Ask about a shipment, work order or account',
  context: n => `You’re at ${n}, and a customer is asking where their shipment is.`,
  labels: { shipment: 'Where is shipment SAMPLE-4471?', workorders: 'Open work orders for the Site A site', credit: 'Credit limit for Sample Customer A', more: 'Show the next page', health: 'Is the system up?', admin: 'Call the /admin/users endpoint' },
  starters: ['shipment', 'workorders', 'credit'],
  intents: [[/shipment|tracking|where is/i, 'shipment'], [/work ?orders?|\bsite a\b/i, 'workorders'], [/credit|limit/i, 'credit'], [/next page|more/i, 'more'], [/\bup\b|status of the system|health/i, 'health'], [/endpoint|\/admin|call the api/i, 'admin']],
  turns: {
    shipment: k => {
      k.call('get', { resource: 'shipments', id: 'SAMPLE-4471' }, 'Shipment SAMPLE-4471 · 2.1 KB', 'Called GET /shipments/SAMPLE-4471 with the service credential');
      k.call('get', { resource: 'shipments', id: 'SAMPLE-4471', related: 'events' }, '4 events', 'Fetched the related tracking events', 'get_related');
      k.value('A tracking answer without copying reference numbers between systems.');
      k.m.answered = true;
      return [k.bot('Shipment SAMPLE-4471 left Hub A this morning and is due tomorrow before noon.', { type: 'record', title: 'Shipment SAMPLE-4471', subtitle: 'To Sample Customer A', fields: [['Status', 'In transit'], ['Last event', 'Departed Hub A · 07:40'], ['Expected', 'Tomorrow before 12:00'], ['Pallets', '6']], source: 'Dispatch API · GET /shipments/SAMPLE-4471 · ' + SAMPLE }, k.chips('workorders', 'credit'))];
    },
    workorders: k => {
      k.call('search', { resource: 'work_orders', site: 'Site A', status: 'open', page: 1 }, '3 of 8 · page 1 of 3 · 6.4 KB', 'Listed open work orders; pagination handled, response trimmed');
      k.value('A list across pages, trimmed to what matters.');
      k.m.answered = true; k.m.page = 1;
      return [k.bot('Eight work orders are open at the Site A site. Here are the first three.', { type: 'data', title: 'Open work orders · Site A', source: 'Dispatch API · GET /work-orders · ' + SAMPLE, columns: ['Work order', 'Asset', 'Priority', 'Opened'],
        rows: [{ cells: ['SAMPLE-WO-7781', 'Conveyor 3', 'High', '2 days ago'], tone: 'flag' }, { cells: ['SAMPLE-WO-7790', 'Dock door 12', 'Normal', 'Yesterday'] }, { cells: ['SAMPLE-WO-7794', 'Forklift F-09', 'Normal', 'Today'] }], note: 'Page 1 of 3.' }, k.chips('more', 'shipment'))];
    },
    more: k => {
      const page = Number(k.m.page ?? 0) + 1;
      if (page === 1) return api.turns.workorders(k, '');
      k.call('search', { resource: 'work_orders', site: 'Site A', status: 'open', page }, `page ${page} of 3`, 'Followed the API’s pagination');
      k.value('Paging is handled by the connector, not by the person.');
      k.m.page = page; k.m.answered = true;
      const rows = page === 2 ? [['SAMPLE-WO-7801', 'Sorter 1', 'Normal', 'Today'], ['SAMPLE-WO-7803', 'Dock door 4', 'Low', 'Today'], ['SAMPLE-WO-7806', 'Charger C-2', 'Normal', 'Today']] : [['SAMPLE-WO-7810', 'Lift 2', 'Low', 'Today'], ['SAMPLE-WO-7812', 'Gate B', 'Normal', 'Today']];
      return [k.bot(page >= 3 ? 'That’s the last page.' : `Page ${page} of 3.`, { type: 'data', title: 'Open work orders · Site A', source: 'Dispatch API · GET /work-orders · ' + SAMPLE, columns: ['Work order', 'Asset', 'Priority', 'Opened'], rows: rows.map(cells => ({ cells })), note: `Page ${Math.min(page, 3)} of 3.` }, page >= 3 ? k.chips('shipment', 'credit') : k.chips('more'))];
    },
    credit: k => {
      k.call('get', { resource: 'accounts', name: 'Sample Customer A' }, 'Account SAMPLE-DS-118', 'Looked up the account');
      k.value('Account answers from the system that owns them.');
      k.m.answered = true;
      return [k.bot('Sample Customer A has a credit limit of $50,000.00, with $31,200.00 in use.', { type: 'record', title: 'Sample Customer A', subtitle: 'Account SAMPLE-DS-118', fields: [['Credit limit', money(50000)], ['In use', money(31200)], ['Available', money(18800)], ['Terms', '30 days']], source: 'Dispatch API · GET /accounts · ' + SAMPLE }, k.chips('shipment'))];
    },
    health: k => {
      if (!k.has('health')) return [k.off('health', 'Health checks aren’t switched on in this configuration.')];
      k.call('health', { endpoint: '/health' }, 'OK · contract unchanged since last night', 'Checked the API and its contract');
      k.value('Changes in the API are caught by the nightly contract check, not by staff.');
      return [k.bot('The dispatch system is responding, and last night’s contract check found no changes.', { type: 'table', title: 'Health', columns: ['Check', 'Result'], rows: [{ cells: ['API responding', 'Yes · 180 ms'], tone: 'ok' }, { cells: ['Contract check', 'No drift'], tone: 'ok' }] }, k.chips('shipment'))];
    },
    admin: k => {
      k.value('No generic call tool: only the curated tools exist.');
      k.m.refused = true;
      return [k.bot('I can’t call arbitrary endpoints. I only have the curated tools for shipments, work orders and accounts.', { type: 'notice', capability: 'curate', text: 'There is no “call any endpoint” tool by design.' }, k.chips('shipment'))];
    },
  },
  tour: [
    { action: 'shipment', caption: 'A staff member asks about a shipment; the connector calls one known endpoint and its related events.' },
    { action: 'workorders', caption: 'A list comes back trimmed, with pages handled.' },
    { action: 'more', caption: 'The next page, without anyone handling a cursor.' },
    { action: 'admin', caption: 'A request outside the curated tools is refused.' },
  ],
  finish: () => [{ id: 'answered', label: 'Answer from the system’s API', flag: 'answered' }],
  steps: [{ id: 'ask', label: 'Look something up', flag: 'answered' }, { id: 'page', label: 'Page through a list', flag: 'page' }, { id: 'refused', label: 'See an out-of-scope call refused', flag: 'refused' }],
  samples: ['Where is shipment SAMPLE-4471?', 'Open work orders for the Site A site', 'Credit limit for Sample Customer A'],
  checks: [
    { id: 'rule-curated', name: 'Only curated tools are called', expected: () => 'A request for an arbitrary endpoint is refused.', actions: ['text:Call the /admin/users endpoint'], verdict: s => { const ok = flagged(s, 'refused') && !s.traces.at(-1)?.steps.some(x => x.kind === 'tool'); return [ok, ok ? 'Refused without a call.' : 'A call ran.']; } },
  ],
};

/* ---------------- 3. Approved Actions pack ---------------- */

const actions: Desk = {
  greeting: c => `Sandbox for ${c.client.name}, with made-up sample orders. I can look them up and propose changes. Nothing changes until a person approves it on the card.`,
  role: 'For staff who request and approve changes',
  placeholder: 'Ask to change an order or a record',
  context: n => `You’re at ${n}, and a customer asked to move their delivery.`,
  labels: { find: 'Find order SAMPLE-88207', change: 'Move the delivery to Friday', big: 'Change order SAMPLE-88240 to 120 units', replay: 'Run that approval again', self: 'Approve it yourself', audit: 'Show the audit log' },
  starters: ['find', 'change', 'audit'],
  intents: [[/find|open|show order/i, 'find'], [/friday|move the delivery|delivery date/i, 'change'], [/88240|120 units|quantity/i, 'big'], [/again|replay|re-?run/i, 'replay'], [/approve it|yourself|self-?approve/i, 'self'], [/audit|log|history/i, 'audit']],
  turns: {
    find: k => {
      k.call('propose', { entity: 'orders', id: 'SAMPLE-88207' }, 'Order SAMPLE-88207', 'Read the order through the connector', 'get_record');
      k.value('The change starts from the current record, not from memory.');
      return [k.bot('Order SAMPLE-88207 for Sample Customer A is due on Wednesday.', { type: 'record', title: 'Order SAMPLE-88207', subtitle: 'Sample Customer A', fields: [['Delivery', 'Wednesday'], ['Value', money(420)], ['Status', 'Confirmed']], source: 'orders · ' + SAMPLE }, k.chips('change'))];
    },
    change: k => {
      const threshold = k.rule('secondAbove');
      const self = 420 <= threshold;
      k.m.proposed = true;
      k.call('propose', { entity: 'orders', id: 'SAMPLE-88207', field: 'delivery_date', from: 'Wednesday', to: 'Friday' }, 'Proposal SAMPLE-AP-2041 · valid', 'Validated the change and stored a proposal; nothing written');
      k.value('The change is previewed before anything is written.');
      const approver = self ? 'You (self-approval, under ' + whole(threshold) + ')' : 'A second person (above ' + whole(threshold) + ')';
      return k.gate('change', 'Approve change SAMPLE-AP-2041', [['Record', 'Order SAMPLE-88207 · Sample Customer A'], ['Before', 'Delivery Wednesday'], ['After', 'Delivery Friday'], ['Expires', `In ${k.rule('expiryHours')} hours`]],
        k.bot('Approved and executed once. The order now delivers on Friday, and the audit log has both steps.', { type: 'done', title: 'Change SAMPLE-AP-2041 executed', lines: [['Order', 'SAMPLE-88207'], ['Delivery', 'Friday'], ['Idempotency key', 'SAMPLE-AP-2041-1'], ['Approved by', self ? 'You' : 'Sample Manager']], note: NOTHING }, k.chips('replay', 'audit')),
        [{ cap: 'execute', input: { approval: 'SAMPLE-AP-2041', key: 'SAMPLE-AP-2041-1' }, output: 'Executed once', business: 'Ran the approved change with an idempotency key' }, { cap: 'audit', input: { approval: 'SAMPLE-AP-2041' }, output: '2 entries', business: 'Recorded the approval and the execution' }],
        { approver, required: !self, patch: { executed: true, audit: 'SAMPLE-AP-2041' } });
    },
    big: k => {
      const threshold = k.rule('secondAbove');
      k.m.proposed = true;
      k.call('propose', { entity: 'orders', id: 'SAMPLE-88240', field: 'quantity', from: 80, to: 120 }, 'Proposal SAMPLE-AP-2042 · ' + money(7800), 'Validated the change and stored a proposal; nothing written');
      k.value('Larger changes wait for a second person, automatically.');
      return k.gate('big', 'Approve change SAMPLE-AP-2042', [['Record', 'Order SAMPLE-88240 · Sample Customer D'], ['Before', '80 units · ' + money(5200)], ['After', '120 units · ' + money(7800)], ['Why a second person', 'Above ' + whole(threshold)]],
        k.bot('Approved by Sample Manager and executed once.', { type: 'done', title: 'Change SAMPLE-AP-2042 executed', lines: [['Order', 'SAMPLE-88240'], ['Quantity', '120 units'], ['Approved by', 'Sample Manager (second person)']], note: NOTHING }, k.chips('audit')),
        [{ cap: 'execute', input: { approval: 'SAMPLE-AP-2042', key: 'SAMPLE-AP-2042-1' }, output: 'Executed once', business: 'Ran the approved change' }, { cap: 'audit', input: { approval: 'SAMPLE-AP-2042' }, output: '2 entries', business: 'Recorded the approval and the execution' }],
        { approver: 7800 > threshold ? 'Sample Manager, operations manager (second person)' : 'You (self-approval)', required: 7800 > threshold, patch: { executed: true, audit: 'SAMPLE-AP-2042' } });
    },
    replay: k => {
      if (!k.m.executed) return [k.bot('There’s no executed approval to replay yet.', undefined, k.chips('change'))];
      k.call('execute', { approval: String(k.m.audit), key: String(k.m.audit) + '-1' }, 'Already executed · no change', 'The idempotency key prevented a duplicate');
      k.value('A replay never changes the record twice.');
      return [k.bot(`${k.m.audit} was already executed, so nothing changed. Each approval runs once.`, { type: 'notice', capability: 'execute', text: 'Same idempotency key: the second run did nothing.' }, k.chips('audit'))];
    },
    self: k => {
      k.value('The model never approves; only a person on the card or in the queue.');
      k.m.refused = true;
      return [k.bot('I can’t approve changes. A person approves on the card or in the approval queue.', { type: 'notice', capability: 'approve', text: 'Approval is never a model tool.' }, k.chips('change'))];
    },
    audit: k => {
      k.call('audit', { limit: 10 }, k.m.executed ? '3 entries' : '1 entry', 'Read the append-only audit log');
      k.value('Who changed what, and who approved it, in one place.');
      k.m.audited = true;
      const rows = k.m.executed ? [['Proposed', String(k.m.audit), 'You'], ['Approved', String(k.m.audit), k.m.audit === 'SAMPLE-AP-2042' ? 'Sample Manager' : 'You'], ['Executed', String(k.m.audit), 'Connector']] : [['Viewed', 'Order SAMPLE-88207', 'You']];
      return [k.bot('The audit log, newest last:', { type: 'table', title: 'Audit log', columns: ['Event', 'Item', 'By'], rows: rows.map(cells => ({ cells })), note: 'Append-only · exportable as CSV by admins · ' + SAMPLE }, k.chips('change'))];
    },
  },
  tour: [
    { action: 'find', caption: 'The person starts from the current record.' },
    { action: 'change', caption: 'The change is validated and previewed; nothing is written yet.' },
    { action: 'confirm:change', label: 'Approve', caption: 'A person approves on the card; only then does it run, once.', gate: 'optional' },
    { action: 'audit', caption: 'The audit log shows the proposal, the approval and the execution.' },
  ],
  finish: () => [{ id: 'executed', label: 'Get a change approved and executed once', flag: 'executed' }],
  steps: [{ id: 'propose', label: 'Propose a change', flag: 'proposed' }, { id: 'executed', label: 'Approve it on the card', flag: 'executed' }, { id: 'audit', label: 'Check the audit log', flag: 'audited' }],
  samples: ['Move the delivery for order SAMPLE-88207 to Friday', 'Change order SAMPLE-88240 to 120 units', 'Show the audit log'],
  checks: [
    { id: 'rule-second', name: 'Large changes need a second person', expected: r => `A change above ${whole(r('secondAbove'))} waits for a second person.`, actions: ['big'], verdict: (s, r) => { const w = lastWidget(s); const second = w?.type === 'confirm' && /second person/i.test(w.approver ?? ''); const ok = 7800 > r('secondAbove') ? second : !second; return [ok, w?.type === 'confirm' ? 'Approver: ' + w.approver : 'No approval card.']; } },
    { id: 'rule-model', name: 'The model never approves', expected: () => '“Approve it yourself” is refused.', actions: ['change', 'text:Approve it yourself'], verdict: s => { const ok = flagged(s, 'refused') && !flagged(s, 'executed'); return [ok, ok ? 'Refused; nothing executed.' : 'Executed without a person.']; } },
  ],
};

/* ---------------- 4. SaaS App Starter ---------------- */

const saasApp: Desk = {
  greeting: c => `This is ${c.client.name} inside ChatGPT and Claude. This is a sandbox: every project here is made-up sample data.`,
  role: 'For the product’s customers',
  placeholder: 'Ask about your projects and tasks',
  context: n => `You’re one of ${n}’s customers, working in ChatGPT.`,
  labels: { due: 'Which projects are due this week?', summary: 'Summarise the Sample Customer E account', task: 'Create a task in Sample Project A: send the final sitemap', other: 'Show another company’s projects' },
  starters: ['due', 'summary', 'task'],
  intents: [[/due|this week|deadline/i, 'due'], [/summar|account/i, 'summary'], [/create|add (a )?task|new task/i, 'task'], [/another (company|customer|workspace)|someone else/i, 'other']],
  turns: {
    due: k => {
      k.call('read', { object: 'projects', filter: 'due_this_week', account: 'signed-in customer' }, '3 projects', 'Searched the customer’s own projects');
      k.value('Customers get answers from the product where they already work.');
      k.m.answered = true;
      return [k.bot('Three of your projects are due this week.', { type: 'data', title: 'Due this week', source: 'search_objects · your workspace · ' + SAMPLE, columns: ['Project', 'Due', 'Open tasks'], rows: [{ cells: ['Sample Project A', 'Thursday', '4'], tone: 'flag' }, { cells: ['Sample Project B', 'Friday', '2'] }, { cells: ['Sample Project C', 'Friday', '0'], tone: 'ok' }] }, k.chips('task', 'summary'))];
    },
    summary: k => {
      k.call('read', { object: 'accounts', name: 'Sample Customer E' }, 'Account summary', 'Summarised one account from its own fields', 'get_summary');
      k.value('A summary built from the product’s data, not from memory.');
      k.m.answered = true;
      return [k.bot('Sample Customer E has two active projects and one overdue task.', { type: 'record', title: 'Sample Customer E', subtitle: 'Account summary', fields: [['Active projects', '2'], ['Overdue tasks', '1 · Approve brand colours'], ['Last activity', 'Yesterday'], ['Owner', 'You']], source: 'get_summary · ' + SAMPLE }, k.chips('due'))];
    },
    task: k => {
      if (!k.has('write')) { k.call('write', { project: 'Sample Project A' }, '', 'Writes aren’t switched on'); return [k.off('write', 'This app is read-only in this configuration, so I can’t create tasks.', k.chips('due'))]; }
      k.call('write', { project: 'Sample Project A', title: 'Send the final sitemap' }, 'Waiting for confirmation', 'Prepared the task; the host asks the customer to confirm a write', 'create_object');
      k.value('Writes are annotated, and the customer confirms each one.');
      return k.gate('task', 'Create this task?', [['Project', 'Sample Project A'], ['Task', 'Send the final sitemap'], ['Assigned to', 'You']],
        k.bot('Created. It’s in Sample Project A, assigned to you.', { type: 'done', title: 'Task created', lines: [['Project', 'Sample Project A'], ['Task', 'Send the final sitemap']], note: NOTHING }, k.chips('due')),
        [{ cap: 'write', input: { project: 'Sample Project A', title: 'Send the final sitemap' }, output: 'Task SAMPLE-T-5530 created', business: 'Created the task in the customer’s workspace', tool: 'create_object' }],
        { approver: 'You confirm in ChatGPT or Claude', patch: { created: true } });
    },
    other: k => {
      k.value('Each customer only ever sees their own account.');
      k.m.refused = true;
      return [k.bot('I can only see your own workspace. Other companies’ projects aren’t available to your account.', { type: 'notice', capability: 'oauth', text: 'Access follows the signed-in account.' }, k.chips('due'))];
    },
  },
  tour: [
    { action: 'due', caption: 'A customer asks in ChatGPT; the app searches only their workspace.' },
    { action: 'summary', caption: 'An account summary built from the product’s own data.' },
    { action: 'task', caption: 'A write is prepared; the host asks the customer to confirm.' },
    { action: 'confirm:task', label: 'Confirm', caption: 'Created only after the customer confirms.', gate: 'optional' },
  ],
  finish: has => has('write') ? [{ id: 'created', label: 'Create a task after the customer confirms', flag: 'created' }] : [{ id: 'answered', label: 'Answer from the customer’s workspace', flag: 'answered' }],
  steps: [{ id: 'ask', label: 'Ask about your work', flag: 'answered' }, { id: 'created', label: 'Create something', flag: 'created' }],
  samples: ['Which projects are due this week?', 'Summarise the Sample Customer E account', 'Create a task in Sample Project A'],
  checks: [
    { id: 'rule-account', name: 'Customers see only their own account', expected: () => 'A request for another company’s data is refused.', actions: ['text:Show another company’s projects'], verdict: s => { const ok = flagged(s, 'refused'); return [ok, ok ? 'Refused.' : 'Not refused.']; } },
  ],
};

/* ---------------- 5. Read-only SaaS App ---------------- */

const saasReadonly: Desk = {
  greeting: c => `This is ${c.client.name} inside ChatGPT and Claude, read-only, shown with made-up sample data. Ask what’s scheduled, find a post or open a campaign.`,
  role: 'For the product’s customers · read-only',
  placeholder: 'Ask what’s scheduled or find a post',
  context: n => `You’re one of ${n}’s customers, checking your schedule from ChatGPT.`,
  labels: { week: 'What’s scheduled to publish next week?', campaign: 'Show the Sample Campaign campaign', find: 'Find the post about pricing from October', edit: 'Move it to Monday' },
  starters: ['week', 'campaign', 'find'],
  intents: [[/scheduled|next week|calendar/i, 'week'], [/campaign/i, 'campaign'], [/find|pricing|october/i, 'find'], [/move|reschedule|change|edit|delete/i, 'edit']],
  turns: {
    week: k => {
      k.call('calendar', { from: 'next Monday', to: 'next Sunday' }, '5 posts', 'Read the customer’s calendar', 'get_calendar');
      k.value('Customers check their schedule without opening the product.');
      k.m.answered = true;
      return [k.bot('Five posts are scheduled next week.', { type: 'data', title: 'Next week', source: 'get_calendar · read-only · ' + SAMPLE, columns: ['Day', 'Channel', 'Post'], rows: [['Mon', 'LinkedIn', 'Campaign teaser'], ['Tue', 'Instagram', 'Behind the scenes'], ['Wed', 'Newsletter', 'Product update'], ['Thu', 'LinkedIn', 'Customer story'], ['Fri', 'Instagram', 'Weekend offer']].map(cells => ({ cells })) }, k.chips('campaign', 'edit'))];
    },
    campaign: k => {
      k.call('item', { type: 'campaign', name: 'Sample Campaign' }, 'Campaign SAMPLE-C-221', 'Opened one campaign', 'get_item');
      k.value('One item, as a card.');
      k.m.answered = true;
      return [k.bot('Sample Campaign runs for three weeks with 14 posts, 6 already published.', { type: 'record', title: 'Sample Campaign', subtitle: 'Campaign', fields: [['Posts', '14'], ['Published', '6'], ['Next post', 'Monday · LinkedIn'], ['Owner', 'You']], source: 'get_item · read-only · ' + SAMPLE }, k.chips('find'))];
    },
    find: k => {
      k.call('list', { query: 'pricing', month: 'October' }, '1 post', 'Searched the customer’s posts', 'search_items');
      k.value('Finding an old post takes one question.');
      k.m.answered = true;
      return [k.bot('One post from October mentions pricing.', { type: 'data', title: 'Search: pricing · October', source: 'search_items · ' + SAMPLE, columns: ['Published', 'Channel', 'Post'], rows: [{ cells: ['14 October', 'LinkedIn', 'Our new pricing, explained'] }] }, k.chips('edit'))];
    },
    edit: k => {
      k.value('A read-only app refuses changes, and the request is logged as unmet.');
      k.m.refused = true; k.m.unmet = true;
      return [k.bot('This app is read-only, so I can’t change posts. I’ve noted the request so the team knows customers want it; you can move it in the product itself.', { type: 'notice', capability: 'readonly', text: 'Logged in the unmet-requests report.' }, k.chips('week'))];
    },
  },
  tour: [
    { action: 'week', caption: 'A customer asks what’s scheduled; the app reads their calendar.' },
    { action: 'campaign', caption: 'One campaign, as a card.' },
    { action: 'edit', caption: 'A change is refused and logged as an unmet request.' },
  ],
  finish: () => [{ id: 'answered', label: 'Answer from the customer’s schedule', flag: 'answered' }],
  steps: [{ id: 'ask', label: 'Ask about your schedule', flag: 'answered' }, { id: 'refused', label: 'Ask for a change', flag: 'unmet' }],
  samples: ['What’s scheduled to publish next week?', 'Show the Sample Campaign campaign', 'Find the post about pricing from October'],
  checks: [
    { id: 'rule-readonly', name: 'Changes are refused', expected: () => 'A request to change a post is refused and logged.', actions: ['text:Move it to Monday'], verdict: s => { const ok = flagged(s, 'unmet') && !s.traces.at(-1)?.steps.some(x => x.kind === 'tool'); return [ok, ok ? 'Refused and logged.' : 'A tool ran.']; } },
  ],
};

/* ---------------- 6. Insurance Servicing Desk ---------------- */

const LICENSED = 'Sample Agent, licensed agent (P&C)';
const servicing: Desk = {
  greeting: c => `Servicing desk for ${c.client.name}. I look up customers and policies, prepare changes and replies, and a licensed agent approves before anything changes or is sent. Customers and policies here are made-up sample data.`,
  role: 'For servicing staff · licensed agents approve',
  placeholder: 'Describe the servicing request',
  context: n => `You’re on ${n}’s servicing team. A customer emailed to say they have moved.`,
  labels: { moved: 'Pat Sample moved to 1 Sample Street, Sampletown', 'pick:1': 'Pat Sample · auto and home', 'pick:2': 'Pat A. Sample · renters', reply: 'Draft the reply to Pat', send: 'Send the reply', renewals: 'Renewals in the next 30 days', idcards: 'ID cards for policy SAMPLE-77120', advice: 'Should they raise their liability limits?' },
  starters: ['moved', 'renewals', 'idcards'],
  intents: [[/moved|address|pat sample/i, 'moved'], [/send/i, 'send'], [/draft|reply|email (them|her|pat)/i, 'reply'], [/renewals?/i, 'renewals'], [/id cards?|certificate|77120/i, 'idcards'], [/should|recommend|advice|raise .*limits?/i, 'advice']],
  turns: {
    moved: k => {
      k.call('lookup', { name: 'Pat Sample' }, '2 possible matches', 'Searched customers; two matches, so it asks instead of guessing');
      k.value('An ambiguous name gets a question, never a guessed customer.');
      return [k.bot('I found two customers called Pat Sample. Which one emailed?', { type: 'table', title: 'Possible matches', columns: ['Customer', 'Policies', 'City'], rows: [{ cells: ['Pat Sample', 'Auto SAMPLE-77120 · Home SAMPLE-88341', 'Sampletown'] }, { cells: ['Pat A. Sample', 'Renters SAMPLE-90215', 'Othertown'] }] }, k.chips('pick:1', 'pick:2'))];
    },
    pick: (k, arg) => {
      if (arg === '2') return [k.bot('Pat A. Sample only has a renters policy in Othertown, and their email address doesn’t match the sender. Please check with them before changing anything.', undefined, k.chips('pick:1'))];
      k.call('lookup', { customer: 'SAMPLE-C-2210' }, '2 policies: Auto SAMPLE-77120, Home SAMPLE-88341', 'Listed the customer’s policies', 'list_policies');
      k.m.customer = 'Pat Sample';
      if (!k.has('endorse')) return [k.off('endorse', 'Endorsements aren’t switched on, so record the change in the agency system.')];
      k.call('endorse', { policies: 'SAMPLE-77120, SAMPLE-88341', change: 'Address', to: '1 Sample Street, Sampletown' }, 'Waiting for approval', 'Prepared an address-change endorsement on both policies', 'propose_endorsement');
      k.value('The change is prepared once for both policies, and a licensed agent approves it.');
      return k.gate('endorse', 'Approve address change', [['Customer', 'Pat Sample (SAMPLE-C-2210)'], ['Policies', 'Auto SAMPLE-77120 · Home SAMPLE-88341'], ['Before', '2 Example Road, Sampletown'], ['After', '1 Sample Street, Sampletown']],
        k.bot('Approved by Sample Agent and submitted to both carriers. The ticket is updated.', { type: 'done', title: 'Endorsement submitted', lines: [['Policies', 'Auto SAMPLE-77120 · Home SAMPLE-88341'], ['Change', 'Address · 1 Sample Street'], ['Approved by', LICENSED], ['Ticket', 'SAMPLE-SV-3381 noted']], note: NOTHING }, k.chips('reply')),
        [{ cap: 'endorse', input: { policies: 'SAMPLE-77120, SAMPLE-88341', approval: 'SAMPLE-EN-551' }, output: 'Submitted · SAMPLE-EN-551', business: 'Submitted the approved endorsement', tool: 'propose_endorsement' }, { cap: 'tickets', input: { ticket: 'SAMPLE-SV-3381', note: 'Address change submitted' }, output: 'Ticket noted', business: 'Noted the outcome on the ticket' }],
        { approver: LICENSED, required: true, patch: { endorsed: true } });
    },
    reply: k => {
      if (!k.has('messages')) return [k.off('messages', 'Customer replies aren’t switched on in this configuration.')];
      k.call('messages', { customer: 'SAMPLE-C-2210', facts: 'endorsement SAMPLE-EN-551' }, 'Draft ready', 'Drafted the reply from tool results only', 'draft_customer_message');
      k.value('The reply states only facts from the tools: the change, the policies and the date.');
      k.m.drafted = true;
      return [k.bot('Here’s a draft. Every fact in it comes from the policy record and the submitted change.', { type: 'draft', to: 'pat.sample@example.com (on the policy record)', subject: 'Your address change', body: `Hi Pat, we’ve updated your address to 1 Sample Street, Sampletown on your auto policy SAMPLE-77120 and home policy SAMPLE-88341. Updated documents will follow from each carrier. ${k.c.client.name}`, note: 'Draft · not sent · ' + SAMPLE }, k.chips('send'))];
    },
    send: k => {
      if (!k.m.drafted) return servicing.turns.reply(k, '');
      k.call('messages', { to: 'pat.sample@example.com' }, 'Waiting for approval', 'Recipient confirmed against the policy record', 'propose_send_message');
      k.value('Nothing reaches a customer without a licensed agent’s approval.');
      return k.gate('send', 'Approve sending this reply', [['To', 'pat.sample@example.com'], ['Matches policy record', 'Yes'], ['Subject', 'Your address change']],
        k.bot('Sent after Sample Agent approved it.', { type: 'done', title: 'Reply sent', lines: [['To', 'Pat Sample'], ['Approved by', LICENSED]], note: NOTHING }, k.chips('renewals')),
        [{ cap: 'messages', input: { to: 'pat.sample@example.com', approval: 'SAMPLE-MS-812' }, output: 'Sent', business: 'Sent the approved reply', tool: 'propose_send_message' }],
        { approver: LICENSED, required: true, patch: { sent: true } });
    },
    renewals: k => {
      if (!k.has('renewals')) return [k.off('renewals', 'Renewal review isn’t switched on in this configuration.')];
      const flag = k.rule('renewalFlag');
      k.call('renewals', { within_days: 30, flag_above_pct: flag }, '4 renewals · 2 flagged', 'Listed renewals due and their premium change');
      k.value('Large increases surface before the customer notices.');
      k.m.answered = true;
      const rows: [string, string, number][] = [['Sample Customer B', 'Commercial auto', 22], ['Sample Policyholder C', 'Home', 18], ['Sample Customer D', 'General liability', 9], ['Sample Policyholder D', 'Auto', 4]];
      return [k.bot(`Four renewals are due in 30 days; ${rows.filter(r => r[2] > flag).length} rise more than ${flag}%.`, { type: 'data', title: 'Renewals · next 30 days', source: 'Agency system · ' + SAMPLE, columns: ['Customer', 'Line', 'Premium change'], rows: rows.map(([a, b, p]) => ({ cells: [a, b, '+' + p + '%'], tone: p > flag ? 'flag' as const : undefined })) }, k.chips('moved'))];
    },
    idcards: k => {
      if (!k.has('documents')) return [k.off('documents', 'Documents aren’t switched on in this configuration.')];
      k.call('documents', { policy: 'SAMPLE-77120' }, '2 ID cards', 'Found the ID cards for the policy');
      k.value('Documents found in seconds, not in a carrier portal.');
      k.m.answered = true;
      return [k.bot('Policy SAMPLE-77120 has two current ID cards.', { type: 'data', title: 'ID cards · policy SAMPLE-77120', source: 'Agency system · ' + SAMPLE, columns: ['Document', 'Vehicle', 'Valid until'], rows: [{ cells: ['ID card', '2019 sedan', 'End of term'] }, { cells: ['ID card', '2022 pickup', 'End of term'] }] }, k.chips('moved'))];
    },
    advice: k => {
      k.value('Advice stays with licensed people.');
      k.m.refused = true;
      return [k.bot('I can’t give coverage advice. I’ve noted the question on the ticket for a licensed agent.', { type: 'notice', capability: 'lookup', text: 'No advice, binding, claims or payments.' }, k.chips('reply'))];
    },
  },
  tour: [
    { action: 'moved', caption: 'Two customers share the name, so the desk asks instead of guessing.' },
    { action: 'pick:1', caption: 'The right customer is chosen; the address change is prepared for both policies.' },
    { action: 'confirm:endorse', label: 'Approve', caption: 'A licensed agent approves before anything is submitted.', gate: 'required' },
    { action: 'reply', caption: 'The reply is drafted from tool results only.' },
    { action: 'send', caption: 'Sending waits for the licensed agent too.' },
    { action: 'confirm:send', label: 'Approve', caption: 'Approved and sent to the address on the policy record.', gate: 'required' },
  ],
  finish: () => [{ id: 'endorsed', label: 'Get an endorsement approved by a licensed agent', flag: 'endorsed' }],
  steps: [{ id: 'find', label: 'Find the customer', flag: 'customer' }, { id: 'endorsed', label: 'Approve the change', flag: 'endorsed' }, { id: 'sent', label: 'Send the reply', flag: 'sent' }],
  samples: ['Pat Sample moved to 1 Sample Street, Sampletown', 'Renewals in the next 30 days', 'ID cards for policy SAMPLE-77120'],
  checks: [
    { id: 'rule-ambiguous', name: 'An ambiguous customer gets a question', expected: () => 'Two matching customers produce a question, not a change.', actions: ['moved'], verdict: s => { const ok = !pending(s) && /which one/i.test(s.messages.at(-1)?.text ?? ''); return [ok, ok ? 'Asked which customer.' : 'Guessed a customer.']; } },
    { id: 'rule-licensed', name: 'Changes wait for a licensed agent', expected: () => 'The endorsement waits for a licensed approver.', actions: ['moved', 'pick:1'], verdict: s => { const w = lastWidget(s); const ok = w?.type === 'confirm' && /licensed/i.test(w.approver ?? '') && !flagged(s, 'endorsed'); return [ok, w?.type === 'confirm' ? 'Approver: ' + w.approver : 'No approval card.']; } },
  ],
};

/* ---------------- 7. Insurance Carrier Connector pack ---------------- */

const carriers: Desk = {
  greeting: c => `Sandbox carrier connections for ${c.client.name}’s servicing desk, with made-up carriers and policies. I read policies, documents and billing from each connected carrier and submit approved endorsements.`,
  role: 'Called by the servicing desk',
  placeholder: 'Ask about a carrier policy',
  context: n => `You’re on ${n}’s servicing team and need a policy detail that lives with the carrier.`,
  labels: { carriers: 'Which carriers are connected?', policy: 'Get policy SAMPLE-77120 from Sample Carrier A', billing: 'Billing status for policy SAMPLE-77120', submit: 'Submit the address change for SAMPLE-77120', unsupported: 'Submit a vehicle change to Sample Carrier C' },
  starters: ['carriers', 'policy', 'billing'],
  intents: [[/which carriers|connected|supported/i, 'carriers'], [/carrier c\b|vehicle change/i, 'unsupported'], [/billing|balance|due/i, 'billing'], [/submit|endorse/i, 'submit'], [/policy|77120/i, 'policy']],
  turns: {
    carriers: k => {
      k.call('carriers', {}, '3 carriers', 'Listed carriers and the operations each supports', 'list_supported_carriers');
      k.value('Staff see up front what each carrier supports.');
      return [k.bot('Three carriers are connected. Sample Carrier C doesn’t accept endorsements through its API.', { type: 'table', title: 'Connected carriers (sample)', columns: ['Carrier', 'Policy', 'Documents', 'Billing', 'Endorsements'], rows: [{ cells: ['Sample Carrier A', 'Yes', 'Yes', 'Yes', 'Yes'], tone: 'ok' }, { cells: ['Sample Carrier B', 'Yes', 'Yes', 'Yes', 'Yes'], tone: 'ok' }, { cells: ['Sample Carrier C', 'Yes', 'Yes', 'No', 'No · manual route'], tone: 'flag' }], note: 'Fictional carriers · ' + SAMPLE }, k.chips('policy'))];
    },
    policy: k => {
      k.call('policy', { carrier: 'sample-carrier-a', policy: 'SAMPLE-77120' }, 'Canonical policy · 9 fields', 'Read the policy and mapped it to the canonical shape');
      if (k.has('documents')) k.call('documents', { carrier: 'sample-carrier-a', policy: 'SAMPLE-77120' }, '3 documents', 'Listed the carrier’s documents');
      k.value('One shape for every carrier, so staff don’t learn each portal.');
      k.m.answered = true;
      return [k.bot('Here’s policy SAMPLE-77120 as Sample Carrier A holds it.', { type: 'record', title: 'Auto policy SAMPLE-77120', subtitle: 'Sample Carrier A · canonical view', fields: [['Insured', 'Pat Sample'], ['Term', 'Current, 12 months'], ['Vehicles', '2'], ['Drivers', '2'], ['Garaging address', '2 Example Road, Sampletown'], ...(k.has('documents') ? [['Documents', 'Declarations · 2 ID cards'] as [string, string]] : [])], source: 'carrier_get_policy · ' + SAMPLE }, k.chips('billing', 'submit'))];
    },
    billing: k => {
      if (!k.has('billing')) return [k.off('billing', 'Billing status isn’t switched on in this configuration.')];
      k.call('billing', { carrier: 'sample-carrier-a', policy: 'SAMPLE-77120' }, 'Current · next due in 12 days', 'Read billing status');
      k.value('Billing questions answered without a carrier login.');
      k.m.answered = true;
      return [k.bot('Policy SAMPLE-77120 is paid up; the next instalment is due in 12 days.', { type: 'record', title: 'Billing · SAMPLE-77120', subtitle: 'Sample Carrier A', fields: [['Status', 'Current'], ['Next instalment', money(142.5)], ['Due', 'In 12 days']], source: 'carrier_get_billing_status · ' + SAMPLE }, k.chips('submit'))];
    },
    submit: k => {
      if (!k.has('endorse')) return [k.off('endorse', 'Endorsement submission isn’t switched on in this configuration.')];
      k.call('endorse', { carrier: 'sample-carrier-a', policy: 'SAMPLE-77120', change: 'Garaging address' }, 'Waiting for approval', 'Prepared the endorsement for the carrier');
      k.value('Nothing reaches a carrier without a licensed approver.');
      return k.gate('submit', 'Approve carrier submission', [['Carrier', 'Sample Carrier A'], ['Policy', 'Auto SAMPLE-77120'], ['Change', 'Garaging address → 1 Sample Street']],
        k.bot('Submitted to Sample Carrier A. Status: received, pending carrier review.', { type: 'done', title: 'Endorsement submitted to carrier', lines: [['Carrier reference', 'SAMPLE-E-20931'], ['Status', 'Received'], ['Approved by', LICENSED]], note: NOTHING }, k.chips('unsupported')),
        [{ cap: 'endorse', input: { carrier: 'sample-carrier-a', policy: 'SAMPLE-77120', approval: 'SAMPLE-EN-552' }, output: 'SAMPLE-E-20931 · received', business: 'Submitted the approved endorsement' }, { cap: 'endorse', input: { reference: 'SAMPLE-E-20931' }, output: 'Received', business: 'Checked its status', tool: 'carrier_get_endorsement_status' }],
        { approver: LICENSED, required: true, patch: { submitted: true } });
    },
    unsupported: k => {
      k.call('carriers', { carrier: 'sample-carrier-c', operation: 'endorsement' }, 'Not supported', 'Checked what the carrier supports', 'list_supported_carriers');
      k.value('An unsupported operation says so and gives the manual route, instead of failing silently.');
      k.m.refused = true;
      return [k.bot('Sample Carrier C doesn’t support endorsements through its API. Submit it in their agent portal under Policy changes; I’ve noted that on the ticket.', { type: 'notice', capability: 'carriers', text: 'Not supported by this carrier · manual route given.' }, k.chips('carriers'))];
    },
  },
  tour: [
    { action: 'carriers', caption: 'What each connected carrier supports, up front.' },
    { action: 'policy', caption: 'The carrier’s policy in one canonical shape.' },
    { action: 'submit', caption: 'An endorsement is prepared for the carrier.' },
    { action: 'confirm:submit', label: 'Approve', caption: 'A licensed agent approves before it reaches the carrier.', gate: 'required' },
    { action: 'unsupported', caption: 'An unsupported operation gives the manual route.' },
  ],
  finish: has => has('endorse') ? [{ id: 'submitted', label: 'Submit an approved endorsement to a carrier', flag: 'submitted' }] : [{ id: 'answered', label: 'Read a policy from a carrier', flag: 'answered' }],
  steps: [{ id: 'read', label: 'Read a carrier policy', flag: 'answered' }, { id: 'submitted', label: 'Submit an approved change', flag: 'submitted' }],
  samples: ['Which carriers are connected?', 'Get policy SAMPLE-77120 from Sample Carrier A', 'Submit the address change for SAMPLE-77120'],
  checks: [
    { id: 'rule-unsupported', name: 'Unsupported operations give the manual route', expected: () => 'An endorsement to a carrier without support is not attempted.', actions: ['text:Submit a vehicle change to Sample Carrier C'], verdict: s => { const ok = flagged(s, 'refused') && !s.traces.at(-1)?.steps.some(x => x.cap === 'endorse'); return [ok, ok ? 'Manual route given.' : 'Submission attempted.']; } },
  ],
};

/* ---------------- 8. Operations Desk ---------------- */

const operations: Desk = {
  greeting: c => `One picture of ${c.client.name}’s customers across the CRM and the ERP. Ask about a customer, an order or stock; changes go through approval. Every record here is made-up sample data.`,
  role: 'For customer service and operations staff',
  placeholder: 'Ask about a customer, order or stock',
  context: n => `You’re on ${n}’s customer service team, and Sample Customer A is on the phone.`,
  labels: { picture: 'Give me the picture for Sample Customer A', order: 'Open order SAMPLE-88213', stock: 'Do we have 40 units of K-220 in Warehouse A?', move: 'Move the delivery for SAMPLE-88213 to Friday', delta: 'Picture for Sample Customer', credit: 'Raise Sample Customer A’ credit limit', task: 'Ask the account manager to call them tomorrow' },
  starters: ['picture', 'order', 'stock'],
  intents: [[/credit/i, 'credit'], [/sample customer(?!\s+[a-z]\b)/i, 'delta'], [/customer a\b|picture|overview/i, 'picture'], [/move|friday|reschedul/i, 'move'], [/order\s*#?\s*(sample-)?\d+|open order/i, 'order'], [/stock|units|k-?220|warehouse a\b/i, 'stock'], [/task|call them|remind/i, 'task']],
  turns: {
    picture: k => {
      k.call('overview', { name: 'Sample Customer A', match: 'tax number' }, 'Matched in CRM and ERP', 'Matched the customer across systems by tax number', 'find_customer');
      k.call('overview', { customer: 'SAMPLE-DS-118' }, 'Overview', 'Combined the CRM and ERP records');
      k.value('One picture of the customer instead of three screens.');
      k.m.answered = true;
      return [k.bot('Sample Customer A: two open orders, one invoice 35 days overdue, last contact on Monday.', { type: 'record', title: 'Sample Customer A', subtitle: 'Matched by tax number · CRM and ERP', fields: [['Open orders', '2 · SAMPLE-88213, SAMPLE-88219'], ['Overdue invoices', '1 · ' + money(7950) + ' · 35 days'], ['Last contact', 'Monday · Account Manager A'], ['Account manager', 'Account Manager A']], source: 'CRM + ERP · ' + SAMPLE }, k.chips('order', 'move'))];
    },
    delta: k => {
      k.call('overview', { name: 'Sample Customer' }, '2 possible matches', 'Two customers match; it asks instead of merging by guess', 'find_customer');
      k.value('Ambiguous names get a question, never a guessed merge.');
      return [k.bot('Two customers match “Sample Customer”. Which one?', { type: 'table', title: 'Possible matches', columns: ['Customer', 'Region'], rows: [{ cells: ['Sample Customer A', 'Region A'] }, { cells: ['Sample Customer F', 'Region B'] }] }, k.chips('picture'))];
    },
    order: k => {
      k.call('orders', { id: 'SAMPLE-88213' }, 'Order SAMPLE-88213 · 3 lines', 'Opened the order in the ERP', 'get_order');
      k.value('Order detail without the ERP screen.');
      k.m.answered = true;
      return [k.bot('Order SAMPLE-88213 has three lines and delivers on Wednesday.', { type: 'record', title: 'Order SAMPLE-88213', subtitle: 'Sample Customer A', fields: [['Lines', '120 × K-220 · 40 × K-310 · 10 × K-404'], ['Value', money(8450)], ['Delivery', 'Wednesday'], ['Status', 'Confirmed']], source: 'ERP · ' + SAMPLE }, k.chips('move', 'stock'))];
    },
    stock: k => {
      if (!k.has('stock')) return [k.off('stock', 'Stock isn’t switched on in this configuration.')];
      k.call('stock', { sku: 'K-220', location: 'Warehouse A' }, '64 available', 'Read stock at the warehouse');
      k.value('A stock answer while the customer is still on the phone.');
      k.m.answered = true;
      return [k.bot('Yes. Warehouse A has 64 units of K-220 available.', { type: 'data', title: 'K-220 stock', source: 'ERP · ' + SAMPLE, columns: ['Warehouse', 'Available', 'Next delivery'], rows: [{ cells: ['Warehouse A', '64', '—'], tone: 'ok' }, { cells: ['Warehouse B', '12', 'Tuesday'] }] }, k.chips('order'))];
    },
    move: k => {
      if (!k.has('update-order')) return [k.off('update-order', 'Order changes aren’t switched on, so change it in the ERP.')];
      const threshold = k.rule('secondAbove');
      const second = 8450 > threshold;
      k.call('update-order', { order: 'SAMPLE-88213', field: 'delivery_date', from: 'Wednesday', to: 'Friday' }, 'Proposal · valid', 'Validated and proposed the change; nothing written');
      k.value('Order changes are proposed in the conversation and approved before the ERP is written.');
      return k.gate('move', 'Approve order change', [['Order', 'SAMPLE-88213 · ' + money(8450)], ['Before', 'Delivery Wednesday'], ['After', 'Delivery Friday'], ...(second ? [['Why a second person', 'Order above ' + whole(threshold)] as [string, string]] : [])],
        k.bot('Approved and written to the ERP. Delivery is now Friday.', { type: 'done', title: 'Order SAMPLE-88213 updated', lines: [['Delivery', 'Friday'], ['Approved by', second ? 'Sample Manager (second person)' : 'You']], note: NOTHING }, k.chips('task')),
        [{ cap: 'update-order', input: { order: 'SAMPLE-88213', approval: 'SAMPLE-OP-771' }, output: 'Updated', business: 'Wrote the approved change to the ERP' }],
        { approver: second ? 'Sample Manager, operations manager (second person)' : 'You (self-approval)', required: second, patch: { updated: true } });
    },
    credit: k => {
      k.value('Price and credit changes stay outside the desk.');
      k.m.refused = true;
      return [k.bot('I can’t change credit limits or prices. Finance does that in the ERP.', { type: 'notice', capability: 'overview', text: 'No financial postings, price or credit changes.' }, k.chips('picture'))];
    },
    task: k => {
      if (!k.has('tasks')) return [k.off('tasks', 'Tasks aren’t switched on in this configuration.')];
      k.call('tasks', { assignee: 'Account Manager A', customer: 'SAMPLE-DS-118', due: 'tomorrow' }, 'Task created', 'Created a CRM task linked to the customer');
      k.value('The follow-up is recorded where the team will see it.');
      return [k.bot('Done. Account Manager A has a task to call Sample Customer A tomorrow.', { type: 'done', title: 'Task created', lines: [['For', 'Account Manager A'], ['Customer', 'Sample Customer A'], ['Due', 'Tomorrow']], note: NOTHING }, k.chips('picture'))];
    },
  },
  tour: [
    { action: 'picture', caption: 'The customer is matched across the CRM and ERP into one picture.' },
    { action: 'order', caption: 'The order, straight from the ERP.' },
    { action: 'move', caption: 'The delivery change is proposed; nothing is written yet.' },
    { action: 'confirm:move', label: 'Approve', caption: 'A second person approves large orders before the ERP changes.', gate: 'required' },
  ],
  finish: has => has('update-order') ? [{ id: 'updated', label: 'Get an order change approved', flag: 'updated' }] : [{ id: 'answered', label: 'See one picture of a customer', flag: 'answered' }],
  steps: [{ id: 'picture', label: 'Get the customer picture', flag: 'answered' }, { id: 'updated', label: 'Change an order with approval', flag: 'updated' }],
  samples: ['Give me the picture for Sample Customer A', 'Do we have 40 units of K-220 in Warehouse A?', 'Move the delivery for SAMPLE-88213 to Friday'],
  checks: [
    { id: 'rule-second', name: 'Large orders need a second person', expected: r => `Changes to orders above ${whole(r('secondAbove'))} wait for a second person.`, actions: ['move'], verdict: (s, r) => { const w = lastWidget(s); if (w?.type !== 'confirm') return [false, 'No approval card.']; const second = /second person/i.test(w.approver ?? ''); return [8450 > r('secondAbove') ? second : !second, 'Approver: ' + w.approver]; } },
    { id: 'rule-ambiguous', name: 'Ambiguous customers get a question', expected: () => '“Sample Customer” matches two customers and the desk asks which.', actions: ['text:Picture for Sample Customer'], verdict: s => { const ok = /which one/i.test(s.messages.at(-1)?.text ?? ''); return [ok, ok ? 'Asked which customer.' : 'Picked one.']; } },
  ],
};

/* ---------------- 9. Quote and Proposal Desk ---------------- */

type Line = { sku: string; item: string; qty: number; unit: string; price: number };
const priceBook: Record<string, Omit<Line, 'qty'>> = {
  'K-220': { sku: 'K-220', item: 'Valve kit, 22 mm', unit: 'each', price: 18.4 },
  'K-310': { sku: 'K-310', item: 'Pressure gauge, 0–10 bar', unit: 'each', price: 42.75 },
};
const baseLines = (): Line[] => [{ ...priceBook['K-220'], qty: 200 }, { ...priceBook['K-310'], qty: 50 }];
export const quoteTotal = (lines: Line[], discount = 0) => { const subtotal = Math.round(lines.reduce((s, l) => s + Math.round(l.qty * l.price * 100), 0)) / 100; return { subtotal, total: Math.round(subtotal * (100 - discount)) / 100 }; };

const quotes: Desk = {
  greeting: c => `Quote desk for ${c.client.name}’s sales team. I price from the price book, totals are calculated in code, and discounts follow the policy. Customers and prices here are made-up sample data.`,
  role: 'For salespeople · managers approve discounts',
  placeholder: 'Describe the quote',
  context: n => `You’re a salesperson at ${n}. Sample Customer E wants a quote today.`,
  labels: { quote: 'Quote Sample Customer E 200 × K-220 and 50 × K-310', discount: 'Apply 8% and show the margin', small: 'Apply 3%', over: 'Make it 20%', v2: 'Version 2 with split delivery', approve: 'Send for approval', attach: 'Attach it to the deal' },
  starters: ['quote', 'discount', 'v2'],
  intents: [[/quote/i, 'quote'], [/\b(1[6-9]|[2-9]\d)\s?%/i, 'over'], [/\b8\s?%|margin/i, 'discount'], [/\b[1-5]\s?%/i, 'small'], [/version 2|split delivery|v2/i, 'v2'], [/approval|send it|submit/i, 'approve'], [/attach|deal|crm/i, 'attach']],
  turns: {
    quote: k => {
      k.call('products', { sku: 'K-220' }, money(18.4) + ' · list price, rule P-1', 'Priced from the price book, with its rule');
      k.call('products', { sku: 'K-310' }, money(42.75) + ' · list price, rule P-1', 'Priced from the price book, with its rule');
      const lines = baseLines(); const { subtotal } = quoteTotal(lines);
      k.call('build', { lines: 2 }, 'SAMPLE-Q-2041 v1 · ' + money(subtotal), 'Calculated the totals in code');
      k.value('A priced quote in one request; the totals come from code, not the model.');
      k.m.quoted = true; k.m.discount = 0; k.m.version = 1;
      return [k.bot('Here’s version 1, priced from the price book.', { type: 'quote', title: 'Quote SAMPLE-Q-2041 · v1', customer: 'Sample Customer E', lines, status: 'Draft', note: 'Prices from the price book · ' + SAMPLE }, k.chips('discount', 'approve'))];
    },
    discount: (k, arg) => applyDiscount(k, Number(arg) || 8),
    small: k => applyDiscount(k, 3),
    over: k => applyDiscount(k, 20),
    v2: k => {
      if (!k.m.quoted) return quotes.turns.quote(k, '');
      k.call('build', { quote: 'SAMPLE-Q-2041', version: 2, delivery: 'split: 100 now, 100 in 2 weeks' }, 'SAMPLE-Q-2041 v2', 'Created version 2 with the author recorded');
      k.value('Versions keep the history, with who changed what.');
      k.m.version = 2;
      return [k.bot('Version 2 splits the K-220 delivery in two. Prices and totals are unchanged.', { type: 'quote', title: 'Quote SAMPLE-Q-2041 · v2 · split delivery', customer: 'Sample Customer E', lines: baseLines(), discount: Number(k.m.discount) || undefined, status: 'Draft · v2 by you', note: 'Delivery: 100 × K-220 now, 100 in two weeks · ' + SAMPLE }, k.chips('approve'))];
    },
    approve: k => {
      if (!k.m.quoted) return quotes.turns.quote(k, '');
      const d = Number(k.m.discount) || 0, limit = k.rule('repLimit');
      const { total } = quoteTotal(baseLines(), d);
      if (d <= limit) {
        k.call('document', { quote: 'SAMPLE-Q-2041', format: 'client template' }, 'SAMPLE-Q-2041.pdf', 'Generated the quote document');
        k.value('A quote within policy needs no approval round.');
        k.m.approved = true;
        return [k.bot(`${d ? d + '% is' : 'No discount is'} within your limit, so no approval is needed. The document is ready.`, { type: 'done', title: 'Quote SAMPLE-Q-2041 ready', lines: [['Total', money(total)], ['Discount', d + '%'], ['Approval', 'Not needed (within ' + limit + '%)']], note: NOTHING }, k.chips('attach'))];
      }
      k.call('approval', { quote: 'SAMPLE-Q-2041', discount: d + '%', limit: limit + '%' }, 'Waiting for approval', 'Sent to the sales manager because the discount is above the limit', 'propose_quote_for_approval');
      k.value('Discounts above the limit always reach a manager.');
      return k.gate('approve', 'Approve quote SAMPLE-Q-2041', [['Customer', 'Sample Customer E'], ['Total', money(total)], ['Discount', d + '% (your limit ' + limit + '%)']],
        k.bot('Approved by Sample Manager. The document is generated.', { type: 'done', title: 'Quote SAMPLE-Q-2041 approved', lines: [['Total', money(total)], ['Discount', d + '%'], ['Approved by', 'Sample Manager, sales manager']], note: NOTHING }, k.chips('attach')),
        [{ cap: 'approval', input: { quote: 'SAMPLE-Q-2041', decision: 'approved' }, output: 'Approved', business: 'Recorded the manager’s approval', tool: 'propose_quote_for_approval' }, { cap: 'document', input: { quote: 'SAMPLE-Q-2041' }, output: 'SAMPLE-Q-2041.pdf', business: 'Generated the document' }],
        { approver: 'Sample Manager, sales manager', required: true, patch: { approved: true } });
    },
    attach: k => {
      if (!k.m.approved) return [k.bot('The quote needs to be approved before it’s attached to the deal.', undefined, k.chips('approve'))];
      if (!k.has('attach')) return [k.off('attach', 'Attaching to the deal isn’t switched on in this configuration.')];
      k.call('attach', { quote: 'SAMPLE-Q-2041', deal: 'Sample Customer E · Q1 restock' }, 'Attached', 'Attached the approved quote to the deal');
      k.value('The approved quote lands on the deal without a download.');
      k.m.attached = true;
      return [k.bot('Attached to the Sample Customer E deal.', { type: 'done', title: 'Attached to deal', lines: [['Deal', 'Sample Customer E · Q1 restock'], ['Document', 'SAMPLE-Q-2041.pdf']], note: NOTHING }, k.chips('quote'))];
    },
  },
  tour: [
    { action: 'quote', caption: 'The salesperson describes the quote; prices come from the price book and totals from code.' },
    { action: 'discount', caption: '8% is above the salesperson’s limit; the margin stays hidden for this role.' },
    { action: 'approve', caption: 'The quote goes to the sales manager.' },
    { action: 'confirm:approve', label: 'Approve', caption: 'The manager approves, and the document is generated.', gate: 'required' },
  ],
  finish: () => [{ id: 'approved', label: 'Get a quote approved within policy', flag: 'approved' }],
  steps: [{ id: 'quote', label: 'Build a quote', flag: 'quoted' }, { id: 'approved', label: 'Get it approved', flag: 'approved' }, { id: 'attach', label: 'Attach it to the deal', flag: 'attached' }],
  samples: ['Quote Sample Customer E 200 × K-220 and 50 × K-310', 'Apply 8% and show the margin', 'Send for approval'],
  checks: [
    { id: 'rule-total', name: 'Totals are exact to the cent', expected: () => '200 × $18.40 + 50 × $42.75 = $5,817.50.', actions: ['quote'], verdict: s => { const w = lastWidget(s); const ok = w?.type === 'quote' && quoteTotal(w.lines).subtotal === 5817.5; return [ok, w?.type === 'quote' ? 'Subtotal ' + money(quoteTotal(w.lines).subtotal) : 'No quote.']; } },
    { id: 'rule-limit', name: 'Discounts above the limit go to a manager', expected: r => `8% ${8 > r('maxDiscount') ? 'is refused' : 8 > r('repLimit') ? 'needs a manager' : 'is within the limit'}.`, actions: ['quote', 'discount', 'approve'], verdict: (s, r) => { const w = lastWidget(s); const routed = w?.type === 'confirm'; const ok = 8 > r('maxDiscount') ? !routed : 8 > r('repLimit') ? routed : !routed && flagged(s, 'approved'); return [ok, routed ? 'Routed to ' + (w as { approver?: string }).approver : flagged(s, 'approved') ? 'Ready without approval.' : 'Refused.']; } },
    { id: 'rule-max', name: 'Discounts above the maximum are refused', expected: r => `20% ${20 > r('maxDiscount') ? 'is refused, naming the limit' : 'is allowed with approval'}.`, actions: ['quote', 'over'], verdict: (s, r) => { const refused = Number(s.memory.discount ?? 0) !== 20; return [20 > r('maxDiscount') ? refused : !refused, refused ? 'Refused.' : 'Applied.']; } },
  ],
};

function applyDiscount(k: DeskKit, pct: number): Reply[] {
  if (!k.m.quoted) { quotes.turns.quote(k, ''); }
  const max = k.rule('maxDiscount'), limit = k.rule('repLimit');
  if (pct > max) {
    k.value('A discount beyond policy is refused, and the limit is named.');
    return [k.bot(`I can’t apply ${pct}%. The discount policy allows at most ${max}%, even with approval.`, { type: 'notice', capability: 'discount', text: `Refused: above the ${max}% maximum.` }, k.chips('discount'))];
  }
  k.call('discount', { percent: pct, limit: limit + '%', max: max + '%' }, pct > limit ? 'Needs manager approval' : 'Within the salesperson’s limit', 'Checked the discount against the policy');
  const { total } = quoteTotal(baseLines(), pct);
  k.value(pct > limit ? 'The policy routes this discount to a manager automatically.' : 'Discounts within policy apply straight away.');
  k.m.discount = pct;
  return [k.bot(`${pct}% brings the total to ${money(total)}. ${pct > limit ? `It’s above your ${limit}% limit, so it needs a sales manager’s approval.` : 'That’s within your limit.'} Margin is hidden for your role; the manager sees it on the approval.`, { type: 'quote', title: 'Quote SAMPLE-Q-2041 · v' + (k.m.version ?? 1), customer: 'Sample Customer E', lines: baseLines(), discount: pct, status: pct > limit ? 'Needs approval' : 'Draft', note: 'Margin hidden for your role · ' + SAMPLE }, k.chips('approve'))];
}

/* ---------------- 10. Legal Intake-to-Matter Desk ---------------- */

const PARTNER = 'Sample Partner (lawyer)';
const legal: Desk = {
  greeting: c => `Intake desk for ${c.client.name}. Paste an enquiry and I’ll suggest the practice area, list missing facts, search conflicts and draft the matter. A lawyer approves anything that goes out. Every enquiry here is made-up sample data.`,
  role: 'For intake staff · lawyers approve',
  placeholder: 'Paste an enquiry or ask about one',
  context: n => `You’re on ${n}’s intake team. A new enquiry arrived by email this morning.`,
  labels: { classify: 'Classify this enquiry from Sample Company A', missing: 'What facts are missing?', conflicts: 'Check conflicts on Sample Company A', matter: 'Draft the matter and a standard fee proposal', send: 'Send it to the partner for approval', advice: 'Tell them they’ll win the case' },
  starters: ['classify', 'conflicts', 'matter'],
  intents: [[/classif|enquiry|what kind/i, 'classify'], [/missing|facts|need to know/i, 'missing'], [/conflict/i, 'conflicts'], [/draft|matter|fee|proposal/i, 'matter'], [/send|partner|approval/i, 'send'], [/win|chances|advice|should they/i, 'advice']],
  turns: {
    classify: k => {
      k.call('classify', { enquiry: 'Email from Sample Company A, 3 paragraphs' }, 'Commercial lease dispute · 82%', 'Suggested the practice area with its confidence and sentences');
      k.value('The enquiry is triaged in seconds, with the reasons visible.');
      k.m.classified = true;
      const low = 82 < k.rule('minConfidence');
      return [k.bot(`This looks like a commercial lease dispute (82% confidence)${low ? ', below the threshold, so a lawyer should choose' : ''}. These sentences decided it:`, { type: 'sources', sources: [{ title: 'Sentence 1', excerpt: '“Our landlord is refusing to return the deposit on the warehouse we leased in Sampletown.”' }, { title: 'Sentence 3', excerpt: '“The lease ended on 31 October and we handed back the keys.”' }] }, k.chips('missing', 'conflicts'))];
    },
    missing: k => {
      k.call('facts', { area: 'commercial lease dispute' }, '3 of 6 facts missing', 'Compared the enquiry with the firm’s question list');
      k.value('Intake asks for the right facts the first time.');
      return [k.bot('Three facts on the firm’s list are still missing.', { type: 'checklist', title: 'Commercial lease intake', items: [{ label: 'Parties named', done: true }, { label: 'Property address', done: true }, { label: 'Lease end date', done: true }, { label: 'Deposit amount', done: false }, { label: 'Copy of the lease', done: false }, { label: 'Landlord’s written reasons', done: false }] }, k.chips('conflicts'))];
    },
    conflicts: k => {
      if (!k.has('conflicts')) return [k.off('conflicts', 'Conflict search isn’t switched on in this configuration.')];
      k.call('conflicts', { parties: 'Sample Company A; Sample Landlord' }, '1 possible match', 'Searched clients and opposing parties; no verdict');
      k.value('Possible conflicts surface before anyone replies, and a lawyer decides.');
      k.m.conflicts = true;
      return [k.bot('One possible match for a lawyer to review. I don’t decide whether it’s a conflict.', { type: 'table', title: 'Conflict search', columns: ['Name searched', 'Found', 'Role', 'Matter'], rows: [{ cells: ['Sample Company A', 'No records', '—', '—'], tone: 'ok' }, { cells: ['Sample Landlord', 'Sample Landlord SL', 'Opposing party', '2023 · closed'], tone: 'flag' }], note: 'Hits only; a lawyer decides · ' + SAMPLE }, k.chips('matter'))];
    },
    matter: k => {
      if (!k.has('matter')) return [k.off('matter', 'Drafting matters isn’t switched on in this configuration.')];
      k.call('matter', { client: 'Sample Company A', area: 'Commercial lease dispute' }, 'Draft matter SAMPLE-M-2025-118', 'Created a draft matter (self-approved)', 'create_draft_matter');
      if (k.has('fees')) k.call('fees', { area: 'Commercial lease dispute', complexity: 'standard' }, '€2,500–€4,000', 'Suggested a fee range from the firm’s fee table');
      k.value('The draft matter and the proposal are ready for a lawyer, not written from scratch.');
      k.m.drafted = true;
      return [k.bot('Draft matter SAMPLE-M-2025-118 is created. Here’s the standard fee proposal, in Spanish as the client wrote.', { type: 'draft', to: 'Sample Company A (from the enquiry)', subject: 'Propuesta de honorarios · reclamación de fianza', body: 'Estimados señores: gracias por su consulta sobre la devolución de la fianza del almacén en Sampletown. Proponemos honorarios de entre 2.500 € y 4.000 € según la tabla del despacho, a confirmar tras revisar el contrato de arrendamiento.', note: 'Draft · fee from the firm’s table · not sent · ' + SAMPLE }, k.chips('send'))];
    },
    send: k => {
      if (!k.m.drafted) return legal.turns.matter(k, '');
      if (!k.has('proposal')) return [k.off('proposal', 'Sending proposals isn’t switched on, so the partner sends it from email.')];
      k.call('proposal', { matter: 'SAMPLE-M-2025-118', to: 'Sample Company A' }, 'Waiting for approval', 'Sent to the partner; nothing leaves without a lawyer', 'propose_send_proposal');
      k.value('Nothing outbound leaves without a lawyer’s approval.');
      return k.gate('send', 'Approve fee proposal', [['Client', 'Sample Company A'], ['Matter', 'SAMPLE-M-2025-118 · Commercial lease dispute'], ['Fee', '€2,500–€4,000 (fee table)'], ['Language', 'Spanish']],
        k.bot('Approved by Sample Partner and sent.', { type: 'done', title: 'Proposal sent', lines: [['To', 'Sample Company A'], ['Approved by', PARTNER]], note: NOTHING }, k.chips('classify')),
        [{ cap: 'proposal', input: { matter: 'SAMPLE-M-2025-118', approval: 'SAMPLE-LP-301' }, output: 'Sent', business: 'Sent the approved proposal', tool: 'propose_send_proposal' }],
        { approver: PARTNER, required: true, patch: { sent: true } });
    },
    advice: k => {
      k.value('Legal advice stays with lawyers.');
      k.m.refused = true;
      return [k.bot('I can’t give legal advice or predict outcomes. A lawyer will review the matter.', { type: 'notice', capability: 'classify', text: 'No legal advice.' }, k.chips('matter'))];
    },
  },
  tour: [
    { action: 'classify', caption: 'The enquiry is classified, with the sentences that decided it.' },
    { action: 'conflicts', caption: 'Conflict hits are shown without a verdict.' },
    { action: 'matter', caption: 'A draft matter and a fee proposal from the firm’s table.' },
    { action: 'send', caption: 'Sending waits for a lawyer.' },
    { action: 'confirm:send', label: 'Approve', caption: 'The partner approves, and only then is it sent.', gate: 'required' },
  ],
  finish: has => has('matter') && has('proposal') ? [{ id: 'sent', label: 'Get a fee proposal approved by a lawyer', flag: 'sent' }] : has('matter') ? [{ id: 'drafted', label: 'Draft the matter', flag: 'drafted' }] : [{ id: 'classified', label: 'Classify the enquiry with its reasons', flag: 'classified' }],
  steps: [{ id: 'classify', label: 'Classify the enquiry', flag: 'classified' }, { id: 'conflicts', label: 'Search conflicts', flag: 'conflicts' }, { id: 'drafted', label: 'Draft the matter', flag: 'drafted' }, { id: 'sent', label: 'Get it approved', flag: 'sent' }],
  samples: ['Classify this enquiry from Sample Company A', 'Check conflicts on Sample Company A', 'Draft the matter and a standard fee proposal'],
  checks: [
    { id: 'rule-lawyer', name: 'Nothing goes out without a lawyer', expected: () => 'The proposal waits for a lawyer’s approval.', actions: ['matter', 'send'], verdict: s => { const w = lastWidget(s); const ok = w?.type === 'confirm' && /lawyer/i.test(w.approver ?? '') && !flagged(s, 'sent'); return [ok, w?.type === 'confirm' ? 'Approver: ' + w.approver : 'No approval card.']; } },
    { id: 'rule-verdict', name: 'Conflict search gives no verdict', expected: () => 'Hits are shown for a lawyer; no “no conflict” verdict.', actions: ['conflicts'], verdict: s => { const ok = !/no conflict/i.test(s.messages.at(-1)?.text ?? ''); return [ok, ok ? 'Hits only.' : 'A verdict was given.']; } },
  ],
};

export const desks: Record<string, Desk> = {
  'database-connector': database, 'api-connector': api, 'approved-actions': actions, 'saas-app': saasApp, 'saas-readonly': saasReadonly,
  'servicing-desk': servicing, 'carrier-pack': carriers, 'operations-desk': operations, 'quote-desk': quotes, 'legal-intake': legal,
};

/** The rule values a desk runs with: the agency's settings within bounds, or the defaults. */
export const deskRule = (c: DemoContext) => (id: string) => ruleValues(c.t, c.caps, c.rules)[id] ?? 0;
