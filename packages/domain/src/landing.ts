import { templateById, type Template } from './catalogue';
import { findingsFor, type FindingIcon, type SiteFinding } from './discovery';
import { baseFacts, intakeExcerpts, intakeSummary, type Client } from './model';

/**
 * The onboarding landing (client website → what we understand → the idea → sign-up). Content types, the copy rules every
 * generated line must pass, and the rule-based copy each kit template falls back to when no model writes it.
 */

export type AiType = 'AI assistant' | 'AI agent' | 'AI workflow';
/** One thing we understood about the client: a headline sentence, then what it means, with one phrase in bold. */
export type Point = { icon: FindingIcon; headline: string; subtext: string; bold?: string; source?: string; by?: SiteFinding['by'];
  /** For a model-written point: which of the website's findings it was written from. */
  finding?: number };
export type ActorKind = 'customer' | 'ai' | 'staff';
export type IdeaStep = { actor: string; kind: ActorKind; text: string };
export type BeforeAfterRow = { label: string; before: string; after: string; isEstimate: boolean };
/** A published figure with its source and year. Only from `stats` below, never from a model. */
export type Stat = { value: string; text: string; source: string };
export type Para = { headline: string; subtext: string; bold?: string };
export type IdeaCopy = {
  aiType: AiType; headline: string; description: string;
  problem: Para & { stat?: Stat }; solution: Para;
  steps: IdeaStep[]; beforeAfter: BeforeAfterRow[]; does: string[]; doesnt: string[];
};

export const BANNED_WORDS = ['free', 'full', 'all', 'seamless', 'seamlessly', 'leverage', 'empower', 'revolutionise', 'revolutionize', 'cutting-edge', 'game-changer', 'robust', 'streamline', 'effortless', 'effortlessly', 'magic'];
const MARKETING = /\b(largest|leading|best|no\.\s?1|number one|trusted|award-winning|world-class|first-ever|the first|our first)\b/i;
const BANNED = new RegExp('\\b(' + BANNED_WORDS.map(w => w.replace(/-/g, '\\-')).join('|') + ')\\b', 'i');
/** Words the understanding page never uses: it describes the business and sells nothing. */
const SELLING = /\b(AI|gaps?|problems?|opportunit(y|ies)|awards?|history|founded|since \d{4}|largest)\b/i;

/** Words, counting the client's name as one. */
export function wordsIn(text: string, name = '') {
  const t = name.trim() ? text.split(name.trim()).join('X') : text;
  return t.trim().split(/\s+/).filter(Boolean).length;
}
export const sentencesIn = (text: string) => (text.trim().match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [text]).filter(s => s.trim()).length;

/** Why a line breaks the copy rules, or nothing. */
export function copyProblem(text: string, opts: { maxWords: number; maxSentences?: number; name?: string; selling?: boolean }) {
  const t = text.trim();
  if (!t) return 'empty line';
  const banned = t.match(BANNED);
  if (banned) return `banned word "${banned[0]}"`;
  const claim = t.match(MARKETING);
  if (claim) return `marketing claim "${claim[0]}"`;
  if (opts.selling) { const s = t.match(SELLING); if (s) return `the understanding page doesn’t mention "${s[0]}"`; }
  if (wordsIn(t, opts.name) > opts.maxWords) return `more than ${opts.maxWords} words: "${t.slice(0, 60)}"`;
  if (opts.maxSentences && sentencesIn(t) > opts.maxSentences) return `more than ${opts.maxSentences} sentences`;
}

/** A bold phrase must be one phrase from the subtext, not the whole of it. */
export const boldProblem = (p: Para) => p.bold === undefined ? undefined
  : !p.bold.trim() || !p.subtext.includes(p.bold) ? 'the bold phrase isn’t in the subtext' : p.bold.trim() === p.subtext.trim() ? 'the bold phrase is the whole subtext' : undefined;

export function pointProblem(p: Point, name: string) {
  return copyProblem(p.headline, { maxWords: 12, maxSentences: 1, name, selling: true })
    ?? copyProblem(p.subtext, { maxWords: 35, maxSentences: 2, name, selling: true })
    ?? boldProblem(p);
}

const advice = /\b(advi[cs]e|decid|negotiat)/i, money = /\b(price|prices|money|pay|payments?|fees?|billing|credit|premiums?|refunds?|costs?)\b/i, people = /\breplac/i;

export function ideaProblem(c: IdeaCopy, name: string) {
  if (!c.headline.startsWith('An ' + c.aiType + ' that ')) return 'the headline must start with “An ' + c.aiType + ' that”';
  const lines: [string, number, number?][] = [
    [c.headline, 10, 1], [c.description, 40, 3], [c.problem.headline, 12, 1], [c.problem.subtext, 50, 3], [c.solution.headline, 12, 1], [c.solution.subtext, 50, 3],
    ...c.steps.flatMap(s => [[s.text, 20, 2], [s.actor, 3]] as [string, number, number?][]),
    ...c.beforeAfter.flatMap(r => [[r.label, 6], [r.before, 6], [r.after, 3]] as [string, number][]),
    ...[...c.does, ...c.doesnt].map(x => [x, 10] as [string, number]),
  ];
  for (const [text, maxWords, maxSentences] of lines) { const p = copyProblem(text, { maxWords, maxSentences, name }); if (p) return p; }
  const bold = boldProblem(c.problem) ?? boldProblem(c.solution);
  if (bold) return bold;
  if (c.steps.length < 4 || c.steps.length > 5) return 'how it works needs 4 or 5 steps';
  if (c.beforeAfter.length < 3 || c.beforeAfter.length > 4) return 'before and after needs 3 or 4 rows';
  if (c.does.length !== 3 || c.doesnt.length !== 3) return 'does and doesn’t need exactly three lines each';
  const no = c.doesnt.join(' ');
  if (!advice.test(no)) return 'what it doesn’t do must cover advice';
  if (!money.test(no)) return 'what it doesn’t do must cover prices or money';
  if (!people.test(no)) return 'what it doesn’t do must cover replacing people';
}

/* ---------- points from findings (the rule-based version of “What we understand”) ---------- */

const firstSentence = (text: string) => text.trim().match(/^[^.!?]+[.!?]+(?=\s|$)/)?.[0].trim();

/** A finding as a point. The agency's own words are kept as written; a rule-based finding quotes the website. */
export function pointOf(f: SiteFinding, name: string): Point {
  const base = { icon: f.icon, source: f.source, by: f.by };
  if (f.by === 'rules') return { ...base, headline: ruleHeadline(f, name), subtext: 'Their website says: “' + f.text.trim() + '”' };
  const first = firstSentence(f.text);
  const rest = first ? f.text.trim().slice(first.length).trim() : '';
  if (first && rest && wordsIn(first, name) <= 12) return { ...base, headline: first, subtext: rest };
  return { ...base, headline: f.title?.trim() || first || f.text.trim(), subtext: f.title ? f.text.trim() : '' };
}

const ruleHeadlines: Record<string, (name: string) => string> = {
  'What the business does': n => `Here’s how ${n} describes what it offers.`,
  'How customers get started': () => 'Here’s how customers get started.',
  'How the team helps': n => `Here’s how ${n}’s team helps customers.`,
  'Ongoing service': () => 'Here’s what happens after someone buys.',
  'Customer support': n => `Here’s how customers reach ${n}.`,
};
const ruleHeadline = (f: SiteFinding, name: string) => ruleHeadlines[f.title ?? '']?.(name) ?? `Here’s what ${name}’s website says.`;

/** A stable key for a set of findings: points are written again only when the findings change. */
export function findingsKey(findings: SiteFinding[], name = '') {
  let h = 0x811c9dc5;
  for (const ch of name + '§' + findings.map(f => (f.title ?? '') + '|' + f.text).join('§')) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return findings.length + '-' + h.toString(36);
}

/** The findings “What we understand” is written from: the agency's corrections and additions, then the website's. */
export function understoodFindings(c: Client, contextFindings?: SiteFinding[]) {
  const base = c.findings ?? findingsFor(baseFacts(c));
  return intakeSummary(base, contextFindings ?? intakeExcerpts(c));
}
/** Only the website's own findings go to the model; the agency's words are shown as written (and stay private). */
export const fromWebsite = (f: SiteFinding) => f.by === 'ai' || f.by === 'rules';
const MAX_POINTS = 5;

/** The points on screen: the model's (when written for these findings) or the rule-based ones, then the agency's. `from`
 *  is the finding each point was written from, so an edit can correct it. */
export function pointsFor(c: Client, contextFindings?: SiteFinding[]): { key: string; items: Point[]; from: (SiteFinding | undefined)[]; by: 'ai' | 'rules' } {
  const findings = understoodFindings(c, contextFindings);
  const key = findingsKey(findings, c.name);
  const site = findings.filter(fromWebsite), agency = findings.filter(f => !fromWebsite(f));
  const ai = c.points?.key === key && c.points.by === 'ai';
  const web = ai ? c.points!.items.map(p => [p, p.finding === undefined ? undefined : site[p.finding]] as const) : site.map(f => [pointOf(f, c.name), f] as const);
  const all = [...web.slice(0, Math.max(0, MAX_POINTS - agency.length)), ...agency.map(f => [pointOf(f, c.name), f] as const)].slice(0, MAX_POINTS);
  return { key, by: ai ? 'ai' : 'rules', items: all.map(([p]) => p), from: all.map(([, f]) => f) };
}

/** The idea copy on screen: the copy written for this client and these findings, else the template's. */
export function ideaFor(t: Template, c: Client, contextFindings?: SiteFinding[]): { copy: IdeaCopy; by: 'ai' | 'rules'; key: string } {
  const key = findingsKey(understoodFindings(c, contextFindings), c.name);
  const saved = c.ideas?.[t.id];
  return saved?.key === key ? { copy: saved.copy, by: saved.by, key } : { copy: ideaCopyFor(t, c.name), by: 'rules', key };
}

/* ---------- the idea copy ---------- */

export const possessive = (name: string) => name.trim() + (/s$/i.test(name.trim()) ? '’' : '’s');

const aiTypes: Record<string, AiType> = {
  'database-connector': 'AI assistant', 'api-connector': 'AI assistant', 'saas-app': 'AI assistant', 'saas-readonly': 'AI assistant',
  'approved-actions': 'AI agent', 'servicing-desk': 'AI agent', 'operations-desk': 'AI agent', 'quote-desk': 'AI agent', 'legal-intake': 'AI agent',
  'carrier-pack': 'AI workflow',
};
/** An assistant talks with people; an agent does a task across tools; a workflow runs steps in the background. */
export const aiTypeOf = (t: Pick<Template, 'id'>): AiType => aiTypes[t.id] ?? 'AI assistant';

/** Published figures, each with its source and year. A template without one shows no stat. */
const leadResponse: Stat = {
  value: '7×',
  text: 'Businesses that replied to an enquiry within an hour were nearly 7× as likely to reach a real conversation as those that replied an hour later or more.',
  source: 'Harvard Business Review, “The Short Life of Online Sales Leads”, 2011',
};
const stats: Record<string, Stat> = { 'quote-desk': leadResponse, 'legal-intake': leadResponse };
export const statFor = (templateId: string): Stat | undefined => stats[templateId];

const s = (actor: string, kind: ActorKind, text: string): IdeaStep => ({ actor, kind, text });
const row = (label: string, before: string, after: string, isEstimate = true): BeforeAfterRow => ({ label, before, after, isEstimate });

/** Each template's copy, with the client's name. Counted rows come from the template's own steps; the rest are estimates. */
const copies: Record<string, (n: string, p: string) => Omit<IdeaCopy, 'aiType'>> = {
  'database-connector': (n, p) => ({
    headline: 'An AI assistant that answers staff questions from company records',
    description: `Staff at ${n} ask a question in Claude or ChatGPT and get a table, a record or a chart. It only reads what their role may see.`,
    problem: { headline: `${p} staff wait for someone to look up their records`, subtext: `When a staff member needs an order or an invoice, they ask someone who can query the database, or export a spreadsheet and filter it. Simple questions wait for the one person who can run a query.`, bold: 'Simple questions wait for the one person who can run a query.' },
    solution: { headline: `${p} staff ask in plain words and get the answer`, subtext: `A staff member types a question in Claude or ChatGPT, and the assistant answers from the approved records as a table, a record card or a chart. It only shows what that person’s role may see.`, bold: 'answers from the approved records' },
    steps: [s('Staff member', 'staff', 'Needs the open orders for one customer before a call.'), s('Staff member', 'staff', 'Asks, “Which orders for this customer are still open?”'),
      s('AI assistant', 'ai', 'Searches only the records this role may see, and keeps hidden fields hidden.'), s('AI assistant', 'ai', 'Shows the open orders as a table, with a chart if asked.'),
      s('IT lead', 'staff', 'Chooses which records and reports each role can use.')],
    beforeAfter: [row('Steps to an answer', '4', '1', false), row('Who finds the answer', 'Someone who can query', 'The staff member'), row('Time to an answer', 'When someone can help', 'Seconds')],
    does: ['Answer questions from approved records', 'Show tables, record cards and charts', 'Hide fields a role may not see'],
    doesnt: ['Give advice or make decisions for staff', 'Change records, prices or invoices', 'Replace the people who look after the data'],
  }),
  'api-connector': (n, p) => ({
    headline: 'An AI assistant that answers staff from their key system',
    description: `Staff at ${n} ask about a shipment, a work order or an account in Claude or ChatGPT. The assistant looks it up in their system and answers in one place.`,
    problem: { headline: `${p} staff switch systems for every look-up`, subtext: `To answer one question, a staff member opens the other system, searches for the reference and copies the details back. Every look-up means leaving the conversation they are in.`, bold: 'Every look-up means leaving the conversation they are in.' },
    solution: { headline: `${p} staff get the answer without switching screens`, subtext: `The assistant calls a small set of chosen tools in the system and answers in the same conversation. When the system is down, it says so plainly instead of guessing.`, bold: 'answers in the same conversation' },
    steps: [s('Service staff', 'staff', 'Gets a call about a delayed shipment.'), s('Service staff', 'staff', 'Asks, “Where is this shipment now?”'),
      s('AI assistant', 'ai', 'Calls one chosen tool in the system and reads the latest events.'), s('AI assistant', 'ai', 'Answers with the status and the next event, in the same chat.'),
      s('IT lead', 'staff', 'Chooses the tools; nothing outside them can be called.')],
    beforeAfter: [row('Steps to an answer', '4', '1', false), row('Screens per look-up', '2', '1', false), row('When the system is down', 'Staff find out', 'Told plainly')],
    does: ['Look up records through chosen tools', 'Handle long lists page by page', 'Say plainly when the system is down'],
    doesnt: ['Give advice or make decisions for staff', 'Change records, prices or payments', 'Replace the staff who use the system'],
  }),
  'approved-actions': (n, p) => ({
    headline: 'An AI agent that prepares changes for people to approve',
    description: `Staff at ${n} ask for a change in Claude or ChatGPT. The agent shows a before-and-after preview, waits for a person to approve, then makes the change once.`,
    problem: { headline: `${p} staff make changes by hand after email approvals`, subtext: `A staff member finds the record, asks for approval by email, then makes the change in another system. Nobody can easily see who changed what, or who approved it.`, bold: 'Nobody can easily see who changed what, or who approved it.' },
    solution: { headline: `${p} changes get approved and logged in one place`, subtext: `The agent previews the change before anything is written. A person approves it on a card, it runs once, and the audit log records each step. Larger changes need a second person.`, bold: 'previews the change before anything is written' },
    steps: [s('Staff member', 'staff', 'Needs a customer’s delivery address updated.'), s('AI agent', 'ai', 'Finds the record and shows the change, before and after.'),
      s('Approver', 'staff', 'Checks the preview and approves it on the card.'), s('AI agent', 'ai', 'Makes the change once and writes it to the audit log.')],
    beforeAfter: [row('Steps done by hand', '4', '1', false), row('Where approval happens', 'Email', 'On the card'), row('Record of who approved', 'Hard to find', 'The audit log')],
    does: ['Preview each change before it is made', 'Wait for a person to approve', 'Log the request, approval and change'],
    doesnt: ['Give advice or approve its own changes', 'Make payments or refunds', 'Replace the people who approve'],
  }),
  'saas-app': (n, p) => ({
    headline: `An AI assistant that puts ${n} inside ChatGPT and Claude`,
    description: `${p} customers use the product’s most common actions in ChatGPT and Claude, signed in with their own account. Every change waits for the customer to confirm.`,
    problem: { headline: `${p} customers leave the assistant to use the product`, subtext: `A customer working in ChatGPT or Claude needs something from ${n}. They log in, find the project and come back with the answer. The product isn’t there when they ask.`, bold: 'The product isn’t there when they ask.' },
    solution: { headline: `${p} customers get answers and tasks inside the assistant`, subtext: `The app searches only the customer’s own workspace and shows the answer as a card in the chat. When it creates something, the host asks the customer to confirm first.`, bold: 'shows the answer as a card in the chat' },
    steps: [s('Customer', 'customer', 'Is planning the week in ChatGPT.'), s('Customer', 'customer', 'Asks, “What’s due on the launch project this week?”'),
      s('AI assistant', 'ai', 'Reads only this customer’s workspace and shows a summary card.'), s('AI assistant', 'ai', 'Prepares a new task, and ChatGPT asks the customer to confirm.'),
      s('Customer', 'customer', 'Confirms, and the task appears in the product.')],
    beforeAfter: [row('Steps for the customer', '4', '2', false), row('Apps to open', '2', '1', false), row('Changes are made', 'In the product', 'After confirming')],
    does: ['Answer from the customer’s own workspace', 'Create tasks after the customer confirms', 'Show results as cards in the chat'],
    doesnt: ['Give advice on the customer’s work', 'Take payments or change billing', `Replace ${p} support team`],
  }),
  'saas-readonly': (n, p) => ({
    headline: 'An AI assistant that answers schedule questions inside ChatGPT',
    description: `${p} customers ask what’s scheduled, find an item or get a summary in ChatGPT and Claude. It reads their account and never changes anything.`,
    problem: { headline: `${p} customers open the product just to check a date`, subtext: `To see what’s scheduled, a customer leaves the assistant, logs in and opens the calendar. A quick check becomes four steps in another app.`, bold: 'A quick check becomes four steps in another app.' },
    solution: { headline: `${p} customers check their schedule without leaving the chat`, subtext: `The app reads the customer’s own calendar and answers in the chat, with one card for an item. If someone asks for a change, it says no and logs the request for ${p} team.`, bold: 'reads the customer’s own calendar' },
    steps: [s('Customer', 'customer', 'Asks in Claude, “What’s going out on Thursday?”'), s('AI assistant', 'ai', 'Reads this customer’s calendar and lists Thursday’s items.'),
      s('Customer', 'customer', 'Asks to move one post to Friday.'), s('AI assistant', 'ai', 'Explains it can’t change things, and logs the request.'),
      s('Product team', 'staff', 'Reads the logged requests and decides what to build next.')],
    beforeAfter: [row('Steps to check a date', '4', '1', false), row('Apps to open', '2', '1', false), row('Where they ask', 'In the product', 'In the chat')],
    does: ['Read the customer’s own schedule', 'Show one item as a card', 'Log requests it can’t do'],
    doesnt: ['Give advice or change anything', 'Handle billing or payments', `Replace ${p} support team`],
  }),
  'servicing-desk': (n, p) => ({
    headline: 'An AI agent that prepares policy changes for agent approval',
    description: `${p} servicing staff find the customer and policy, then get the change and the reply ready in one place. A licensed agent approves before anything is sent.`,
    problem: { headline: `${p} staff re-type each policy change in several systems`, subtext: `When a customer asks for a change, a staff member finds them, opens each policy and re-types the same details in the agency system, insurer portals and email. One change can mean several screens.`, bold: 're-types the same details' },
    solution: { headline: `${p} staff prepare each change and reply once`, subtext: `The agent finds the customer and policy and prepares the change and the reply together. A licensed agent approves before anything changes or is sent.`, bold: 'prepares the change and the reply together' },
    steps: [s('Customer', 'customer', 'Emails asking to change their address on two policies.'), s('Servicing staff', 'staff', 'Asks the desk to find the customer.'),
      s('AI agent', 'ai', 'Finds two customers with that name and asks which one, instead of guessing.'), s('AI agent', 'ai', 'Prepares the address change for both policies and drafts the reply.'),
      s('Licensed agent', 'staff', 'Approves the change and the reply before anything is sent.')],
    beforeAfter: [row('Steps done by hand', '4', '1 review', false), row('Times details are typed', 'Once per system', 'Once'), row('Reply to the customer', 'Written from scratch', 'Drafted for approval')],
    does: ['Find the customer and their policies', 'Prepare changes and draft replies', 'Wait for a licensed agent to approve'],
    doesnt: ['Give advice, bind cover or handle claims', 'Take payments', `Replace ${p} licensed agents`],
  }),
  'carrier-pack': (n, p) => ({
    headline: 'An AI workflow that brings insurer policies into one place',
    description: `It reads policies, documents and billing from each supported insurance company in the same shape, and sends changes once a licensed agent at ${n} approves.`,
    problem: { headline: `${p} staff log into a different portal for each insurer`, subtext: `To read one policy, a staff member logs into that insurance company’s portal and translates its words for the same thing. Each insurer has its own screens.`, bold: 'translates its words for the same thing' },
    solution: { headline: `${p} staff see each insurer’s policies the same way`, subtext: `The workflow reads policies, documents and billing from each supported insurer in one shape. Changes go to the insurer after a licensed agent approves. When an insurer can’t do something, it says so.`, bold: 'from each supported insurer in one shape' },
    steps: [s('Servicing staff', 'staff', 'Needs the cover dates on a customer’s car policy.'), s('AI workflow', 'ai', 'Reads the policy from the insurer’s system in the usual shape.'),
      s('AI workflow', 'ai', 'Prepares the change in the insurer’s format.'), s('Licensed agent', 'staff', 'Approves before it reaches the insurer.'),
      s('AI workflow', 'ai', 'Tracks the status of the change with the insurer.')],
    beforeAfter: [row('Steps done by hand', '4', '1', false), row('Portals to log into', 'One per insurer', 'None'), row('Unsupported requests', 'Found by trying', 'Said up front')],
    does: ['Read policies, documents and billing', 'Send changes after approval', 'Say when an insurer can’t do something'],
    doesnt: ['Give advice or bind cover', 'Take payments or change premiums', `Replace ${p} servicing staff`],
  }),
  'operations-desk': (n, p) => ({
    headline: 'An AI agent that answers order questions from each system',
    description: `${p} staff ask about a customer, an order or stock in Claude or ChatGPT and get one answer. Order changes are proposed and approved in the conversation.`,
    problem: { headline: `${p} staff open three screens to answer one customer`, subtext: `When a customer calls about an order, a staff member opens the customer records, then the order system, then the stock screen. Changes go back into each system by hand.`, bold: 'Changes go back into each system by hand.' },
    solution: { headline: `${p} staff see the customer, order and stock together`, subtext: `The agent matches the customer across systems and shows one picture in the chat. A change to an order is proposed first, and a second person approves large orders.`, bold: 'shows one picture in the chat' },
    steps: [s('Customer', 'customer', 'Calls to move Friday’s delivery to Monday.'), s('Service staff', 'staff', 'Asks the desk about the customer’s open order.'),
      s('AI agent', 'ai', 'Finds the customer in both systems and shows the order and stock.'), s('AI agent', 'ai', 'Proposes the new delivery date; nothing changes yet.'),
      s('Operations lead', 'staff', 'Approves the change for a large order, and the order system updates.')],
    beforeAfter: [row('Screens per question', '3', '1', false), row('Steps done by hand', '4', '1', false), row('Order changes', 'Typed by hand', 'Proposed, then approved')],
    does: ['Find the customer across systems', 'Show orders and stock together', 'Propose order changes for approval'],
    doesnt: ['Give advice or decide for staff', 'Change prices, credit or payments', `Replace ${p} service team`],
  }),
  'quote-desk': (n, p) => ({
    headline: 'An AI agent that prices quotes from the price book',
    description: `${p} salespeople describe a quote in Claude or ChatGPT. Prices come from the price book, totals are worked out in code, and a manager approves larger discounts.`,
    problem: { headline: `${p} customers wait while quotes are built by hand`, subtext: `A customer asks for a quote. A salesperson finds each product, checks the price list and works out the totals, then waits on email for discount approval. The customer can look elsewhere in the meantime.`, bold: 'waits on email for discount approval' },
    solution: { headline: `${p} customers get a priced, approved quote sooner`, subtext: `A salesperson describes the quote, and the agent prices it from the price book, with totals worked out in code. A sales manager approves discounts above the limit.`, bold: 'prices it from the price book' },
    steps: [s('Customer', 'customer', 'Asks for a quote on 40 units with a discount.'), s('Salesperson', 'staff', 'Describes the quote to the desk in plain words.'),
      s('AI agent', 'ai', 'Prices each line from the price book and works out the totals in code.'), s('AI agent', 'ai', 'Sees the discount is above the limit and sends it to the manager.'),
      s('Sales manager', 'staff', 'Approves, and the quote document is created.')],
    beforeAfter: [row('Steps done by hand', '4', '1', false), row('Prices come from', 'Copied by hand', 'The price book'), row('Totals', 'Worked out by hand', 'Calculated in code'), row('Discount approval', 'Over email', 'On a card')],
    does: ['Price each line from the price book', 'Work out totals in code', 'Send larger discounts for approval'],
    doesnt: ['Give advice or negotiate with customers', 'Set prices or go past the discount limit', `Replace ${p} salespeople`],
  }),
  'legal-intake': (n, p) => ({
    headline: 'An AI agent that turns new enquiries into draft matters',
    description: `${p} intake staff paste an enquiry and get the practice area, the missing facts, conflict-check hits and a draft fee proposal. A lawyer approves before anything goes out.`,
    problem: { headline: `People who contact ${n} wait while each enquiry is handled by hand`, subtext: `Someone sends ${n} an enquiry. Intake staff read it, chase missing facts, check for conflicts and write a fee proposal from scratch. The person can contact other firms while they wait.`, bold: 'The person can contact other firms while they wait.' },
    solution: { headline: `People who contact ${n} get a reviewed reply sooner`, subtext: `The agent turns each enquiry into a draft matter and fee proposal, with the facts still missing and any conflict hits. A lawyer decides on each conflict and approves before anything is sent.`, bold: 'turns each enquiry into a draft matter and fee proposal' },
    steps: [s('Prospective client', 'customer', 'Emails about a dispute with a former employer.'), s('Intake staff', 'staff', 'Pastes the enquiry into the desk.'),
      s('AI agent', 'ai', 'Suggests employment law, shows the sentences that decided it, and lists missing facts.'), s('AI agent', 'ai', 'Shows conflict-check hits and drafts the fee proposal from the firm’s table.'),
      s('Lawyer', 'staff', 'Decides on the conflict hits and approves the proposal before it is sent.')],
    beforeAfter: [row('Steps done by hand', '4', '1', false), row('Fee proposal', 'Written from scratch', 'Drafted for review'), row('Conflict check', 'Run by hand', 'Hits shown'), row('Missing facts', 'Found by reading', 'Listed')],
    does: ['Suggest the practice area with reasons', 'List missing facts and conflict hits', 'Draft the matter and fee proposal'],
    doesnt: ['Give legal advice or clear conflicts', 'Set fees outside the firm’s table', `Replace ${p} lawyers`],
  }),
};

/** The idea copy a template falls back to, with the client's name and the template's published stat, if any. */
export function ideaCopyFor(t: Template, clientName: string): IdeaCopy {
  const n = clientName.trim() || 'your client';
  const make = copies[t.id] ?? copies[templateById('quote-desk')!.id];
  const c = make(n, possessive(n));
  const stat = statFor(t.id);
  return { aiType: aiTypeOf(t), ...c, problem: { ...c.problem, ...(stat ? { stat } : {}) } };
}

/** The template ids with rule-based copy: every kit template. */
export const ideaCopyIds = Object.keys(copies);
