import { requiredIntegrations, type Template } from './catalogue';

/**
 * The standard fields every template's demo is described by. The playground reveal, the “Why this solution?” overlay
 * and the reveal read these instead of writing their own copy. Nothing here is generated: each field is
 * written once per template and names only what the sandbox actually does.
 */
export type Story = {
  /** Who does the work today. */
  actor: string;
  /** What starts it. */
  trigger: string;
  /** How it is done today, step by step. */
  before: string[];
  /** What the person does in the playground. */
  action: string;
  /** What the sandbox runs. */
  logic: string;
  /** The thing the run produces. */
  artifact: string;
  /** The same work with the solution. */
  after: string[];
  /** What stays with a person. */
  human: string;
  /** What production needs. */
  prerequisites: string[];
};

type Base = Omit<Story, 'prerequisites'>;

const stories: Record<string, Base> = {
  'database-connector': {
    actor: 'Operations, finance and support staff', trigger: 'A question about jobs, orders, invoices or tickets',
    before: ['Ask someone to run a query', 'Wait for an export', 'Filter the spreadsheet', 'Answer the question'],
    action: 'Ask a question in plain words, or open a record', logic: 'Searches only the approved entities with the person’s row filter and field masks, and never runs free SQL',
    artifact: 'Answer from approved data', after: ['Question', 'Filtered answer, table or chart'], human: 'The client decides which entities, fields and reports each role may use.',
  },
  'api-connector': {
    actor: 'Operations and service staff', trigger: 'A question that lives in a system with an API',
    before: ['Open the other system', 'Search for the reference', 'Copy the details', 'Answer the question'],
    action: 'Ask about a shipment, a work order or an account', logic: 'Calls only the curated endpoints, follows pagination, trims the response and reports outages plainly',
    artifact: 'Answer from the system’s API', after: ['Question', 'Answer from the system, in one place'], human: 'The client chooses the tools; nothing outside them can be called.',
  },
  'approved-actions': {
    actor: 'Staff who change records, and the people who approve them', trigger: 'A change someone needs made in a connected system',
    before: ['Find the record', 'Ask for approval by email', 'Make the change by hand', 'Note who approved it'],
    action: 'Ask for a change, then approve it on the card', logic: 'Validates and previews the change, waits for a person’s approval, runs it once with an idempotency key and logs every step',
    artifact: 'Approved change, executed once', after: ['Request', 'Approved, executed and logged'], human: 'A person approves every change; a second person above the threshold.',
  },
  'saas-app': {
    actor: 'The SaaS company’s customers', trigger: 'A customer working in ChatGPT or Claude needs something from the product',
    before: ['Leave the assistant', 'Log into the product', 'Find the project', 'Come back with the answer'],
    action: 'Ask about projects, or create a task', logic: 'Reads only the signed-in customer’s workspace and asks the customer to confirm every write',
    artifact: 'Task created from the conversation', after: ['Request in the assistant', 'Answer or task, confirmed'], human: 'The customer confirms every change in the host.',
  },
  'saas-readonly': {
    actor: 'The SaaS company’s customers', trigger: 'A customer wants to check what’s scheduled',
    before: ['Leave the assistant', 'Log into the product', 'Open the calendar', 'Find the post'],
    action: 'Ask what’s scheduled, or find a post', logic: 'Reads the customer’s calendar and items with read-only tools, and logs changes it can’t make',
    artifact: 'Answer from the customer’s schedule', after: ['Question in the assistant', 'Answer, read-only'], human: 'Changes stay in the product; unmet requests show the team what to build next.',
  },
  'servicing-desk': {
    actor: 'Servicing staff, with licensed agents approving', trigger: 'A customer asks for a policy change',
    before: ['Find the customer', 'Open each policy', 'Re-key the change', 'Write the reply'],
    action: 'Describe the request, then approve as the licensed agent', logic: 'Finds the customer without guessing, prepares the endorsement on every affected policy and drafts the reply from tool results; a licensed agent approves both',
    artifact: 'Approved endorsement', after: ['Customer request', 'Approved change and reply'], human: 'A licensed agent approves every change and every message; advice, binding and claims stay with people.',
  },
  'carrier-pack': {
    actor: 'Servicing staff, through the servicing desk', trigger: 'A policy detail or change that lives with the carrier',
    before: ['Log into the carrier portal', 'Find the policy', 'Read it in the carrier’s terms', 'Submit the change there'],
    action: 'Read a carrier policy, then submit an approved change', logic: 'Maps each carrier to one shape, submits endorsements only with a licensed approval and gives the manual route when a carrier can’t',
    artifact: 'Endorsement submitted to the carrier', after: ['Request', 'Carrier updated, status tracked'], human: 'A licensed agent approves every submission.',
  },
  'operations-desk': {
    actor: 'Customer service and operations staff', trigger: 'A customer calls about an order',
    before: ['Open the CRM', 'Open the ERP', 'Check stock', 'Change the order by hand'],
    action: 'Ask for the customer picture, then change an order', logic: 'Matches the customer across the CRM and ERP, answers in one picture and routes order changes for approval',
    artifact: 'Approved order change', after: ['Customer call', 'One picture, approved change'], human: 'A second person approves changes to large orders; prices and credit stay with finance.',
  },
  'quote-desk': {
    actor: 'Salespeople, with sales managers approving', trigger: 'A customer asks for a quote',
    before: ['Find each product', 'Check the price list', 'Calculate the totals', 'Email for discount approval'],
    action: 'Describe the quote, set a discount, then approve as the manager', logic: 'Prices each line from the price book, totals in code, checks the discount policy and routes larger discounts to a manager',
    artifact: 'Approved quote', after: ['Customer request', 'Priced, approved quote'], human: 'A sales manager approves discounts above the limit; nothing above the maximum is allowed.',
  },
  'legal-intake': {
    actor: 'Intake staff, with lawyers approving', trigger: 'A new enquiry arrives by email',
    before: ['Read the enquiry', 'Chase missing facts', 'Run the conflict check', 'Write the fee proposal'],
    action: 'Classify the enquiry, then draft and approve the proposal', logic: 'Suggests the practice area with its sentences, lists missing facts, shows conflict hits without a verdict and drafts the proposal from the fee table',
    artifact: 'Approved fee proposal', after: ['Enquiry', 'Draft matter and approved proposal'], human: 'A lawyer approves anything outbound and decides on every conflict hit.',
  },
};

export function storyFor(t: Template, caps: string[]): Story {
  const base = stories[t.id];
  return { ...base, prerequisites: [...requiredIntegrations(t, caps).map(i => i.name + ' (' + i.scope.charAt(0).toLowerCase() + i.scope.slice(1) + ')'), ...t.prerequisites] };
}

const signals: Record<string, (name: string) => string> = {
  'database-connector': n => `AI could help ${n}’s staff ask their own database questions, with their role’s access respected.`,
  'api-connector': n => `AI could help ${n}’s staff reach the system they work in from Claude or ChatGPT.`,
  'approved-actions': n => `AI could help ${n}’s staff make changes from the assistant, with a person approving each one.`,
  'saas-app': n => `AI could put ${n}’s product inside ChatGPT and Claude for its customers.`,
  'saas-readonly': n => `AI could let ${n}’s customers check their schedule from ChatGPT and Claude, read-only.`,
  'servicing-desk': n => `AI could help ${n}’s servicing team prepare changes and replies for a licensed agent to approve.`,
  'carrier-pack': n => `AI could help ${n}’s servicing team read and update carrier policies without each portal.`,
  'operations-desk': n => `AI could give ${n}’s team one picture of each customer across their CRM and ERP.`,
  'quote-desk': n => `AI could help ${n}’s salespeople build quotes from the price book, with discounts approved.`,
  'legal-intake': n => `AI could help ${n}’s intake team turn enquiries into draft matters for a lawyer to approve.`,
};

/** The one-line opportunity signal on the understanding screen, framed as a possibility. */
export const signalFor = (t: Template, _caps: string[], name: string) => signals[t.id](name);

/**
 * The narration for the full-screen experience: what arrives (act 1), what the person does (act 2), what runs (act 3) and
 * what it produced (act 4). It belongs to the demonstration, never to the client's application, and describes an
 * illustrative situation, not the client's actual workflow.
 */
export type Scene = {
  title: string; detail: string;
  /** The incoming item shown in act 1. */
  item: { label: string; title: string; detail: string };
  experience: string; guidance: string; execution: string; outcome: string;
};
const scenes: Record<string, (n: string) => Scene> = {
  'database-connector': n => ({ title: 'A question about the week’s jobs.', detail: 'Someone at ' + n + ' needs to know what’s overdue.', item: { label: 'Question · just now', title: '“Which jobs are overdue?”', detail: 'From the operations team at ' + n }, experience: 'See how the connector answers.', guidance: 'You’re on the operations team. Ask, or pick a question.', execution: 'The connector is searching the approved entities with your role’s filter.', outcome: 'An answer from approved data.' }),
  'api-connector': n => ({ title: 'A customer asks where their shipment is.', detail: 'The answer lives in ' + n + '’s dispatch system.', item: { label: 'Customer call · now', title: '“Where is shipment SAMPLE-4471?”', detail: 'To the service team at ' + n }, experience: 'See how the connector finds it.', guidance: 'You’re on the service team. Ask about a shipment or work order.', execution: 'The connector is calling the dispatch system’s API.', outcome: 'An answer from the system.' }),
  'approved-actions': n => ({ title: 'A customer wants their delivery moved.', detail: 'The change needs approval at ' + n + '.', item: { label: 'Change request · now', title: 'Move order SAMPLE-88213 to Friday', detail: 'For the operations team at ' + n }, experience: 'See how the change is approved.', guidance: 'You request the change, then approve it on the card.', execution: 'The pack is validating the change and waiting for approval.', outcome: 'An approved change, executed once.' }),
  'saas-app': n => ({ title: 'A customer is working in ChatGPT.', detail: 'They need something from ' + n + ' without leaving.', item: { label: 'In ChatGPT · now', title: '“What’s due this week?”', detail: 'A customer of ' + n }, experience: 'See the product inside the assistant.', guidance: 'You’re the customer. Ask, or create a task.', execution: 'The app is reading your workspace.', outcome: 'A task created after you confirmed.' }),
  'saas-readonly': n => ({ title: 'A customer wants to check their schedule.', detail: 'They’re in ChatGPT, not in ' + n + '.', item: { label: 'In ChatGPT · now', title: '“What’s scheduled next week?”', detail: 'A customer of ' + n }, experience: 'See the read-only app answer.', guidance: 'You’re the customer. Ask what’s scheduled.', execution: 'The app is reading your calendar.', outcome: 'An answer from your schedule.' }),
  'servicing-desk': n => ({ title: 'A customer has moved.', detail: 'Their address must change on every policy at ' + n + '.', item: { label: 'Customer email · 10 min ago', title: '“I’ve moved to 1 Sample Street”', detail: 'To the servicing team at ' + n }, experience: 'See how the desk prepares the change.', guidance: 'You’re on the servicing team, then the licensed agent.', execution: 'The desk is finding the customer and their policies.', outcome: 'An approved endorsement and reply.' }),
  'carrier-pack': n => ({ title: 'A policy detail lives with the carrier.', detail: n + '’s servicing desk needs it without a portal login.', item: { label: 'Servicing request · now', title: 'Policy SAMPLE-77120 at Sample Carrier A', detail: 'For the servicing team at ' + n }, experience: 'See the carrier connection at work.', guidance: 'You’re on the servicing team. Read the policy, then submit a change.', execution: 'The pack is reading the carrier’s policy.', outcome: 'A change submitted to the carrier.' }),
  'operations-desk': n => ({ title: 'A customer is on the phone.', detail: 'Sample Customer A wants its delivery moved.', item: { label: 'Customer call · now', title: 'Sample Customer A, order SAMPLE-88213', detail: 'To customer service at ' + n }, experience: 'See one picture of the customer.', guidance: 'You’re in customer service. Ask, then change the order.', execution: 'The desk is matching the customer across the CRM and ERP.', outcome: 'An approved order change.' }),
  'quote-desk': n => ({ title: 'A customer wants a quote today.', detail: 'Sample Customer E asks ' + n + ' for two products.', item: { label: 'Quote request · just now', title: '200 × K-220, 50 × K-310', detail: 'For a salesperson at ' + n }, experience: 'See how the desk builds the quote.', guidance: 'You’re the salesperson, then the sales manager.', execution: 'The desk is pricing each line from the price book.', outcome: 'An approved quote.' }),
  'legal-intake': n => ({ title: 'A new enquiry arrives.', detail: 'A company writes to ' + n + ' about a lease deposit.', item: { label: 'Email · this morning', title: 'Sample Company A · deposit not returned', detail: 'To the intake team at ' + n }, experience: 'See how intake prepares the matter.', guidance: 'You’re on the intake team, then the partner.', execution: 'The desk is classifying the enquiry.', outcome: 'A fee proposal approved by a lawyer.' }),
};
export const sceneFor = (t: Template, _caps: string[], name: string): Scene => scenes[t.id](name);

/**
 * Why the result matters, per template: the line for the context modal, what the business receives, why it matters, and the
 * comparison's lanes and closing statement. Qualitative only: no savings, times or revenue are claimed anywhere.
 * `receives` pairs an emphasised phrase with the rest of the sentence.
 */
export type Value = {
  intro: string; happened: string; receives: [string, string][]; why: [string, string];
  friction: string; handles: string[]; outcome: string; value: string;
};
const values: Record<string, Value> = {
  'database-connector': { intro: 'Experience how staff could ask their own database questions in Claude or ChatGPT, safely.', happened: 'A question became an answer from approved data.',
    receives: [['An answer', ' from the approved entities only.'], ['Role filters and masks', ' applied before anything is shown.'], ['Tables, records and charts', ' instead of exports.']],
    why: ['Staff answer routine questions themselves', ', without free SQL or a spreadsheet export.'],
    friction: 'Staff wait for someone who can query the database', handles: ['Searches approved entities', 'Applies role filters', 'Draws tables and charts'], outcome: 'An answer from approved data', value: 'Staff answer routine questions themselves, and access follows their role.' },
  'api-connector': { intro: 'Experience how staff could reach a system with an API from Claude or ChatGPT.', happened: 'A question became an answer from the system’s API.',
    receives: [['Curated tools', ' instead of a generic API call.'], ['Pages and trimming', ' handled by the connector.'], ['Plain errors', ' when the system is down.']],
    why: ['Staff stop copying reference numbers between systems', ', and outages are reported, not guessed around.'],
    friction: 'Staff switch to another system for every look-up', handles: ['Calls curated endpoints', 'Handles pages', 'Reports errors plainly'], outcome: 'An answer from the system', value: 'Staff get answers from the system they rely on, without switching screens.' },
  'approved-actions': { intro: 'Experience how a change could be proposed in the assistant and approved by a person.', happened: 'A request became an approved change, executed once.',
    receives: [['A preview', ' of the change before anything is written.'], ['A person’s approval', ', with a second person above the threshold.'], ['An audit log', ' of every step.']],
    why: ['Changes are made where the work happens', ', and every one has an approver and a record.'],
    friction: 'Approvals happen over email and changes are made by hand', handles: ['Validates and previews', 'Waits for approval', 'Executes once and logs it'], outcome: 'An approved, logged change', value: 'Changes are faster and safer, and a person approves every one.' },
  'saas-app': { intro: 'Experience the product inside ChatGPT and Claude, as its customers would.', happened: 'A customer’s request became a confirmed task.',
    receives: [['The customer’s own data', ', through their own sign-in.'], ['Cards', ' inside the conversation.'], ['Writes', ' only after the customer confirms.']],
    why: ['Customers use the product where they already work', ', which keeps it part of their day.'],
    friction: 'Customers leave the assistant to open the product', handles: ['Reads the workspace', 'Shows cards', 'Creates after confirmation'], outcome: 'A confirmed task', value: 'The product is present in the assistants its customers use every day.' },
  'saas-readonly': { intro: 'Experience a read-only app inside ChatGPT and Claude.', happened: 'A question became an answer from the customer’s schedule.',
    receives: [['The schedule', ' from the customer’s own account.'], ['One card', ' for an item.'], ['Unmet requests', ' logged for the team.']],
    why: ['Customers check their work without opening the product', ', with no risk of changes.'],
    friction: 'Customers open the product just to check a date', handles: ['Reads the calendar', 'Finds items', 'Refuses and logs changes'], outcome: 'An answer, read-only', value: 'A safe first presence in the assistants, with a clear list of what to build next.' },
  'servicing-desk': { intro: 'Experience how a servicing request could be prepared for a licensed agent in minutes.', happened: 'A customer’s request became an approved endorsement.',
    receives: [['The right customer', ', never a guessed match.'], ['The change on every policy', ' prepared once.'], ['A reply', ' built only from tool results.']],
    why: ['Servicing staff stop re-keying the same details', ', and a licensed agent approves every change.'],
    friction: 'Staff re-key changes across the agency system, portals and email', handles: ['Finds customer and policies', 'Prepares the endorsement', 'Drafts the reply'], outcome: 'An approved endorsement and reply', value: 'Servicing requests are handled faster, and licensed agents keep every decision.' },
  'carrier-pack': { intro: 'Experience how carrier policies could be read and updated without each carrier’s portal.', happened: 'A policy change reached the carrier after approval.',
    receives: [['One shape', ' for every carrier.'], ['Approved submissions', ' with status tracked.'], ['The manual route', ' where a carrier can’t.']],
    why: ['Staff stop learning each carrier’s portal', ', and unsupported cases are clear.'],
    friction: 'Staff log into a different portal for every carrier', handles: ['Reads the carrier policy', 'Submits approved changes', 'Gives the manual route'], outcome: 'A change submitted to the carrier', value: 'Carrier work happens from one desk, with approvals kept.' },
  'operations-desk': { intro: 'Experience one picture of a customer across the CRM and ERP.', happened: 'A customer call became an approved order change.',
    receives: [['One customer picture', ' across both systems.'], ['Orders and stock', ' while the customer waits.'], ['Changes', ' approved before the ERP is written.']],
    why: ['Staff answer in one place', ', and changes follow the approval rules.'],
    friction: 'Staff open three screens to answer one customer', handles: ['Matches the customer', 'Reads orders and stock', 'Routes changes for approval'], outcome: 'An approved order change', value: 'Customers get answers on the first call, and changes follow the rules.' },
  'quote-desk': { intro: 'Experience how a quote could be priced, approved and generated in the assistant.', happened: 'A customer’s request became an approved quote.',
    receives: [['Prices', ' from the price book, with the rule shown.'], ['Totals', ' calculated in code, to the cent.'], ['Discounts', ' checked against the policy.']],
    why: ['Salespeople quote in minutes', ', and managers approve only what needs them.'],
    friction: 'Quotes are rebuilt by hand and discounts approved over email', handles: ['Prices from the price book', 'Checks the discount policy', 'Routes to the manager'], outcome: 'An approved quote', value: 'Quotes are consistent and fast, and managers keep control of discounts.' },
  'legal-intake': { intro: 'Experience how an enquiry could become a draft matter and fee proposal for a lawyer to approve.', happened: 'An enquiry became a fee proposal approved by a lawyer.',
    receives: [['A practice area', ' with the sentences behind it.'], ['Conflict hits', ' for a lawyer to judge.'], ['A fee proposal', ' from the firm’s own table.']],
    why: ['Intake moves from first email to proposal quickly', ', and lawyers keep every judgement.'],
    friction: 'Intake reads, chases and drafts every enquiry by hand', handles: ['Classifies the enquiry', 'Searches conflicts', 'Drafts the matter and proposal'], outcome: 'A proposal approved by a lawyer', value: 'New enquiries get a faster, consistent response, and lawyers approve everything that goes out.' },
};
/**
 * The visual impact and comparison screens: one value statement (emphasis, rest), the result the new process ends in,
 * the people who stay responsible and one closing line. Qualitative only; no savings or performance is claimed.
 */
export type Visual = { impact: [string, string]; result: string; person: string; gain: string };
const visuals: Record<string, Visual> = {
  'database-connector': { impact: ['Staff receive answers from their own data', ', filtered by their role.'], result: 'Answer from approved data', person: 'The client decides who may see what.', gain: 'Less waiting on queries. More answers people can check.' },
  'api-connector': { impact: ['Staff receive answers from the system they rely on', ' without switching screens.'], result: 'Answer from the system', person: 'The client chooses the tools.', gain: 'Less copying between systems. Clearer answers when something is down.' },
  'approved-actions': { impact: ['The change is made once, with an approver', ' and a complete audit log.'], result: 'Approved change', person: 'A person approves every change.', gain: 'Less approval by email. Every change on record.' },
  'saas-app': { impact: ['Customers act on the product', ' without leaving the assistant.'], result: 'Confirmed task', person: 'Customers confirm every change.', gain: 'Less switching for customers. More presence where they work.' },
  'saas-readonly': { impact: ['Customers check their work', ' from the assistant, read-only.'], result: 'Answer from the schedule', person: 'Changes stay in the product.', gain: 'Fewer logins just to check a date. A clear list of what to build next.' },
  'servicing-desk': { impact: ['The licensed agent receives a prepared change', ' and a reply ready to approve.'], result: 'Approved endorsement', person: 'Licensed agents approve every change and message.', gain: 'Less re-keying. More time for customers.' },
  'carrier-pack': { impact: ['The carrier receives an approved change', ' without a portal login.'], result: 'Submitted to the carrier', person: 'Licensed agents approve every submission.', gain: 'Fewer portals. Clear manual routes when needed.' },
  'operations-desk': { impact: ['Staff see the whole customer', ' and change orders with approval.'], result: 'Approved order change', person: 'A second person approves large orders.', gain: 'Fewer screens per call. Changes that follow the rules.' },
  'quote-desk': { impact: ['The manager receives a priced, checked quote', ' ready to approve.'], result: 'Approved quote', person: 'Managers approve discounts above the limit.', gain: 'Less building quotes by hand. Discounts that follow policy.' },
  'legal-intake': { impact: ['The lawyer receives a prepared matter', ' and a proposal ready to approve.'], result: 'Approved fee proposal', person: 'Lawyers approve everything outbound and judge every conflict.', gain: 'Less reading and drafting. Faster first responses.' },
};
export const valueFor = (t: Template, _caps: string[]): Value & Visual => ({ ...values[t.id], ...visuals[t.id] });

/** The kind of business object a template's emblem shows (moved from v34's `Stationery.tsx`, M32). */
export type Archetype = 'knowledge' | 'document' | 'briefing' | 'approval' | 'quote' | 'profile';

const archetypes: Record<string, Archetype> = {
  'database-connector': 'briefing', 'api-connector': 'knowledge', 'approved-actions': 'approval', 'saas-app': 'profile', 'saas-readonly': 'knowledge',
  'servicing-desk': 'approval', 'carrier-pack': 'document', 'operations-desk': 'profile', 'quote-desk': 'quote', 'legal-intake': 'document',
};
export const archetypeOf = (t: Template, _caps: string[]): Archetype => archetypes[t.id] ?? 'document';
