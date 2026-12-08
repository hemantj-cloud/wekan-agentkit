import { isOn, requiredIntegrations, type Template } from './catalogue';

/**
 * The standard fields every template's demo is described by. The playground reveal, the “Why this solution?” overlay
 * and the reveal read these instead of writing their own copy. Nothing here is generated: each field is
 * written once per template (and per extension that reframes it) and names only what the sandbox actually does.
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
  quote: {
    actor: 'A sales coordinator preparing business quotations',
    trigger: 'A business customer sends its requirements: headcount, products and services',
    before: ['Customer requirements', 'Find products', 'Check pricing', 'Prepare quotation'],
    action: 'Change the workstations, quantities or discount, then price the quote',
    logic: 'Looks up each line in the price book, applies the discount rules, routes a discount above the rep’s limit to a manager and drafts the quotation',
    artifact: 'Draft quotation',
    after: ['Customer requirements', 'Ready-to-review quotation'],
    human: 'A sales manager approves any discount above the rep’s limit, and a person reviews the quotation before anything reaches the customer.',
  },
  requests: {
    actor: 'Employees raising requests, and the managers who approve them',
    trigger: 'Someone needs a licence, a purchase or access',
    before: ['Email the request', 'Chase missing details', 'Find the approver', 'Ask for status'],
    action: 'Fill in a request and submit it, then approve it as the manager',
    logic: 'Validates the fields and cost centre, looks up the approver for the amount and records each decision',
    artifact: 'Reviewed request',
    after: ['Complete request', 'Routed and tracked'],
    human: 'The approver decides. Nothing is carried out without a recorded approval.',
  },
  knowledge: {
    actor: 'Staff who need an answer from company documents',
    trigger: 'A question about a policy, a process or a system',
    before: ['Search shared drives', 'Ask a colleague', 'Wait for a reply', 'Switch tools to act'],
    action: 'Ask a question, or pick a suggested one',
    logic: 'Searches only the documents the person may see, cites the passage and offers an action that needs approval',
    artifact: 'Grounded answer',
    after: ['Question', 'Cited answer, with the next step ready'],
    human: 'People approve every action, such as a ticket, before it is created.',
  },
  data: {
    actor: 'Sales and service teams answering product and stock questions',
    trigger: 'A customer asks about availability, alternatives or pricing',
    before: ['Customer question', 'Ask the supply team', 'Check several systems', 'Reply to the customer'],
    action: 'Ask about stock, substitutes or pricing',
    logic: 'Reads product and inventory data read-only, filtered by role, and cites the source and time of each figure',
    artifact: 'Grounded answer',
    after: ['Customer question', 'Cited answer from live data'],
    human: 'Restricted data stays with the people allowed to see it, and follow-up actions wait for approval.',
  },
  leads: {
    actor: 'Visitors who want to book, and the team that takes the bookings',
    trigger: 'Someone asks a question or wants an appointment',
    before: ['Enquiry', 'Collect information', 'Qualify', 'Route to the right person'],
    action: 'Say what you need, send the enquiry, then pick a time',
    logic: 'Scores the enquiry against the qualifying rules, routes it to the right person and books only after the visitor confirms',
    artifact: 'Qualified lead and booking',
    after: ['Enquiry', 'Qualified lead, booked with the right person'],
    human: 'The team handles anything the assistant can’t answer, and pricing questions follow approved answers.',
  },
  consult: {
    actor: 'Visitors looking for health cover, and the advisors who call them',
    trigger: 'Someone wants to explore cover and asks to talk to an advisor',
    before: ['Enquiry', 'Collect information', 'Qualify', 'Route to an advisor'],
    action: 'Choose who needs cover, send the enquiry, then pick a time',
    logic: 'Scores the enquiry against the qualifying rules, matches the advisor for that kind of cover and offers free times from their calendar',
    artifact: 'Qualified lead and booked consultation',
    after: ['Enquiry', 'Qualified lead ready for an advisor'],
    human: 'The advisor gives the advice and recommends a plan. The assistant only collects details and books the call.',
  },
  policy: {
    actor: 'Advisors and service teams answering questions about cover',
    trigger: 'A customer asks what their policy covers',
    before: ['Customer question', 'Open the policy wording', 'Search for the clause', 'Explain and follow up'],
    action: 'Ask about cover, waiting periods or exclusions',
    logic: 'Searches only the approved policy wordings, cites the clause and prepares a follow-up for approval',
    artifact: 'Cited answer',
    after: ['Customer question', 'Answer with the clause cited'],
    human: 'Advisors confirm the answer against the customer’s own schedule, and a person approves every follow-up.',
  },
  shopify: {
    actor: 'Shoppers deciding what to buy',
    trigger: 'A shopper asks for help choosing',
    before: ['Browse the catalogue', 'Email a question', 'Wait for a reply', 'Decide'],
    action: 'Ask for a recommendation or a comparison',
    logic: 'Searches the product catalogue, compares options and checks stock before suggesting anything',
    artifact: 'Product recommendations',
    after: ['Shopper question', 'Recommendations with stock shown'],
    human: 'Refunds and exceptions go to a person.',
  },
  reactivation: {
    actor: 'The owner or marketer following up with past customers',
    trigger: 'A schedule, or a decision to win customers back',
    before: ['Export customers', 'Filter by hand', 'Write one email', 'Send to everyone'],
    action: 'Set the inactivity window and run the workflow',
    logic: 'Finds customers inactive in that window, removes anyone without consent and drafts a personal message',
    artifact: 'Prioritized follow-ups',
    after: ['Customer list', 'Consented, prioritized follow-ups'],
    human: 'A person approves every batch before anything is sent.',
  },
  onboarding: {
    actor: 'The office manager onboarding new people',
    trigger: 'A new client, hire or contractor starts',
    before: ['Email documents', 'Check by hand', 'Chase what’s missing', 'File everything'],
    action: 'Provide or change documents, then process them',
    logic: 'Reads each document, checks the required fields and expiry dates and lists what is missing',
    artifact: 'Validated checklist',
    after: ['Documents', 'Validated checklist with gaps flagged'],
    human: 'Staff review flagged and expiring documents and decide what happens next.',
  },
  briefing: {
    actor: 'Leaders who need a weekly picture of the business',
    trigger: 'Monday morning, or a question about the numbers',
    before: ['Export from each system', 'Paste into a sheet', 'Build a slide', 'Explain the changes'],
    action: 'Ask for the briefing or for anything unusual',
    logic: 'Reads each metric, compares it with the period before and flags unusual days for review',
    artifact: 'Briefing report',
    after: ['Business data', 'Briefing with changes flagged'],
    human: 'Flags are signals to review; people decide what they mean.',
  },
};

/** The story for a template as configured. An extension that reframes the template brings its own story. */
const keyOf = (t: Template, caps: string[]) => t.id === 'requests' && isOn(t, caps, 'quote') ? 'quote' : t.id === 'knowledge' && isOn(t, caps, 'policy') ? 'policy' : t.id === 'knowledge' && isOn(t, caps, 'data') ? 'data' : t.id === 'leads' && isOn(t, caps, 'consult') ? 'consult' : t.id;

export function storyFor(t: Template, caps: string[]): Story {
  const key = keyOf(t, caps);
  const base = stories[key] ?? stories.knowledge;
  return { ...base, prerequisites: [...requiredIntegrations(t, caps).map(i => i.name + ' (' + i.scope.charAt(0).toLowerCase() + i.scope.slice(1) + ')'), ...t.prerequisites] };
}

const signals: Record<string, (name: string) => string> = {
  policy: n => `AI could help ${n}’s advisors answer questions about cover from the policy wordings, with the clause cited.`,
  consult: n => `AI could help ${n} qualify enquiries and book the right advisor.`,
  quote: n => `AI could help connect ${n}’s product information with customer requirements and business quotation preparation.`,
  requests: n => `AI could help ${n}’s requests arrive complete and reach the right approver.`,
  knowledge: n => `AI could help ${n}’s people get cited answers from their own documents, then act on them.`,
  data: n => `AI could help ${n}’s teams answer product and stock questions from their own data, with sources.`,
  leads: n => `AI could help ${n} answer enquiries and book appointments as they arrive.`,
  shopify: n => `AI could help ${n}’s shoppers find the right product, with stock checked.`,
  reactivation: n => `AI could help ${n} follow up with past customers who have consented.`,
  onboarding: n => `AI could help ${n} collect and check onboarding documents.`,
  briefing: n => `AI could help ${n}’s leaders get a weekly briefing from their own data.`,
};

/** The one-line opportunity signal on the understanding screen, framed as a possibility. */
export function signalFor(t: Template, caps: string[], name: string) {
  return (signals[keyOf(t, caps)] ?? signals.knowledge)(name);
}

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
  consult: n => ({ title: 'A new insurance enquiry arrives.', detail: 'A customer wants to explore health insurance for their family.', item: { label: 'New enquiry · just now', title: 'Health cover for a family of four', detail: 'From ' + n + '’s website · after hours' }, experience: 'See how the assistant handles the enquiry.', guidance: 'You’re the customer. Choose who needs cover, then send the enquiry.', execution: 'The assistant is preparing the enquiry for the right advisor.', outcome: 'The advisor now has an actionable enquiry.' }),
  leads: n => ({ title: 'A new enquiry arrives.', detail: 'Someone on ' + n + '’s website wants to book, after hours.', item: { label: 'New enquiry · just now', title: 'Wants to book an appointment', detail: 'From ' + n + '’s website · after hours' }, experience: 'See how the assistant handles the enquiry.', guidance: 'You’re the visitor. Say what you need, then send it.', execution: 'The assistant is qualifying the enquiry and finding a time.', outcome: 'The team now has a qualified, booked enquiry.' }),
  policy: n => ({ title: 'A customer asks about their cover.', detail: 'An advisor is on the phone and needs the answer from the policy wording.', item: { label: 'Customer call · in progress', title: '“Is maternity covered on my family plan?”', detail: 'Taken by an advisor at ' + n }, experience: 'See how the advisor gets the answer.', guidance: 'You’re the advisor. Ask a question, or pick one.', execution: 'The assistant is searching the approved policy wordings.', outcome: 'The advisor has a cited answer for the customer.' }),
  data: n => ({ title: 'A customer asks about stock.', detail: 'A sales rep at ' + n + ' needs to know what’s available before replying.', item: { label: 'Customer email · 2 min ago', title: '“Can you ship this week?”', detail: 'To a sales rep at ' + n }, experience: 'See how the rep gets the answer.', guidance: 'You’re the rep. Ask about stock, substitutes or pricing.', execution: 'The assistant is reading product and stock data.', outcome: 'The rep has a grounded answer to send.' }),
  knowledge: n => ({ title: 'A colleague needs an answer.', detail: 'Someone at ' + n + ' would usually search the drives or ask around.', item: { label: 'Question · just now', title: '“What can I expense on a trip?”', detail: 'From a colleague at ' + n }, experience: 'See how they get the answer.', guidance: 'You’re the employee. Ask a question, or pick one.', execution: 'The assistant is searching the documents they may see.', outcome: 'They have a cited answer, and the next step ready.' }),
  quote: n => ({ title: 'A business customer asks for a quote.', detail: 'Their requirements arrive: headcount, products and services.', item: { label: 'Quote request · just now', title: 'Workstations for a new office', detail: 'For a sales coordinator at ' + n }, experience: 'See how the desk builds the quotation.', guidance: 'You’re the coordinator. Adjust the lines or the discount, then price it.', execution: 'The desk is pricing each line and checking the discount rules.', outcome: 'A quotation is ready for review.' }),
  requests: n => ({ title: 'A new request comes in.', detail: 'An employee at ' + n + ' needs a software licence approved.', item: { label: 'Request · just now', title: 'Design software licence', detail: 'From an employee at ' + n }, experience: 'See how the request is captured and approved.', guidance: 'You’re the requester, then the approver.', execution: 'The desk is validating the request and finding the approver.', outcome: 'The request is decided, with every step recorded.' }),
  shopify: n => ({ title: 'A shopper needs help choosing.', detail: 'They’re comparing products on ' + n + ' and about to leave.', item: { label: 'Shopper · browsing now', title: '“Which one should I get?”', detail: 'On ' + n + '’s store' }, experience: 'See how the assistant helps them decide.', guidance: 'You’re the shopper. Ask for a recommendation.', execution: 'The app is searching the catalogue and checking stock.', outcome: 'The shopper has recommendations they can buy.' }),
  reactivation: n => ({ title: 'Past customers have gone quiet.', detail: 'Some of ' + n + '’s customers haven’t been back for months.', item: { label: 'Monthly check · scheduled', title: 'Who should we win back?', detail: n + '’s customer list' }, experience: 'See how the workflow finds who to contact.', guidance: 'Set the inactivity window, then run it.', execution: 'The workflow is finding customers and checking consent.', outcome: 'Consented, prioritised follow-ups are ready to approve.' }),
  onboarding: n => ({ title: 'A new customer sends their documents.', detail: 'Some are missing, and one is close to expiring.', item: { label: 'Documents · just now', title: '4 documents received', detail: 'For onboarding at ' + n }, experience: 'See how the desk checks them.', guidance: 'Change what was provided, then process the documents.', execution: 'The desk is reading each document and checking the requirements.', outcome: 'A validated checklist, with the gaps flagged.' }),
  briefing: n => ({ title: 'It’s Monday morning.', detail: n + '’s leaders want to know how last week went.', item: { label: 'Weekly briefing · due 9:00', title: 'How did last week go?', detail: 'For ' + n + '’s leadership team' }, experience: 'See how the briefing comes together.', guidance: 'Ask for the briefing, or for anything unusual.', execution: 'The assistant is reading each metric and comparing it with the week before.', outcome: 'The briefing is ready, with changes flagged.' }),
};
export const sceneFor = (t: Template, caps: string[], name: string): Scene => (scenes[keyOf(t, caps)] ?? scenes.knowledge)(name);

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
  consult: { intro: 'Experience how an AI assistant could understand your requirements and help you reach the right advisor.', happened: 'A customer enquiry became a qualified consultation.',
    receives: [['Customer requirements', ' are collected before the consultation.'], ['Structured information', ' reaches the right advisor.'], ['A confirmed time', ' the customer chose themselves.']],
    why: ['The team can focus on advising', ', rather than repeatedly collecting basic details.'],
    friction: 'Details are gathered by phone and email, then passed along by hand', handles: ['Collects requirements', 'Answers general questions, with sources', 'Books the consultation'],
    outcome: 'A qualified consultation, ready for an advisor', value: 'Advisors receive better-prepared enquiries and can focus on customer consultations.' },
  leads: { intro: 'Experience how an AI assistant could answer a visitor, qualify the enquiry and book a time.', happened: 'A website enquiry became a qualified, booked appointment.',
    receives: [['The visitor’s needs', ' are captured in one place.'], ['A qualified enquiry', ' arrives with nothing left to chase.'], ['A confirmed booking', ' is made with the right person.']],
    why: ['The team spends its time with customers', ', not chasing details across messages.'],
    friction: 'Enquiries wait for someone to reply, ask questions and find a time', handles: ['Replies at any hour', 'Qualifies the enquiry', 'Offers and books a time'],
    outcome: 'A qualified, booked enquiry', value: 'Enquiries arrive qualified and booked, so the team can focus on the visit itself.' },
  policy: { intro: 'Experience how an AI assistant could find the answer in the policy wording and cite it.', happened: 'A customer’s question became a cited answer.',
    receives: [['An answer', ' drawn from the approved wording.'], ['The source', ' is cited, so it can be checked.'], ['A follow-up', ' is prepared for a person to approve.']],
    why: ['Advisors answer with confidence', ', and every answer can be traced to its source.'],
    friction: 'Advisors search long policy documents while the customer waits', handles: ['Searches the approved wordings', 'Cites the clause', 'Prepares the follow-up'],
    outcome: 'A cited answer the advisor can share', value: 'Advisors give answers they can check and explain, without searching documents mid-call.' },
  knowledge: { intro: 'Experience how an AI assistant could answer from company documents, with the source cited.', happened: 'A question became a cited answer, with the next step ready.',
    receives: [['An answer', ' from the documents the person may see.'], ['Citations', ' so the answer can be checked.'], ['The next step', ' is ready for approval.']],
    why: ['People get answers they can trust', ' without searching drives or waiting on colleagues.'],
    friction: 'People search shared drives and wait on colleagues for answers', handles: ['Searches permitted documents', 'Cites the passage', 'Prepares the next action'],
    outcome: 'A grounded answer', value: 'Staff find answers they can trust on their own, with the source one click away.' },
  data: { intro: 'Experience how an AI assistant could answer stock and pricing questions from the business’s own data.', happened: 'A customer’s question became a grounded answer.',
    receives: [['Current stock and pricing', ' read from the source data.'], ['Substitutes', ' when an item is short.'], ['A reply', ' ready for the rep to send.']],
    why: ['Reps answer from the data itself', ', not from memory or a chain of emails.'],
    friction: 'Reps check several systems and ask other teams before replying', handles: ['Reads product and stock data', 'Suggests substitutes', 'Drafts the reply'],
    outcome: 'A grounded answer to send', value: 'Reps reply with answers drawn from the data, and specialists handle only the exceptions.' },
  shopify: { intro: 'Experience how a shopping assistant could recommend products and build a cart.', happened: 'A shopper’s question became recommendations they can buy.',
    receives: [['Recommendations', ' matched to what the shopper asked.'], ['Stock', ' checked before anything is suggested.'], ['A cart', ' built from the conversation.']],
    why: ['Shoppers get help while they’re deciding', ', instead of leaving to wait for an email reply.'],
    friction: 'Shoppers email questions and wait, or leave without deciding', handles: ['Searches the catalogue', 'Checks stock', 'Compares and adds to the cart'],
    outcome: 'A cart ready for checkout', value: 'Shoppers get answers while they decide, and the team keeps refunds and exceptions.' },
  reactivation: { intro: 'Experience how a workflow could find past customers to contact and prepare the follow-ups.', happened: 'A customer list became consented, prioritised follow-ups.',
    receives: [['Who to contact', ', prioritised by inactivity.'], ['Consent', ' checked for every customer.'], ['Personal messages', ' ready for approval.']],
    why: ['The team reaches the right past customers', ', and only those who agreed to hear from them.'],
    friction: 'Lists are exported, filtered by hand and one email goes to everyone', handles: ['Finds inactive customers', 'Checks consent', 'Drafts each follow-up'],
    outcome: 'Follow-ups ready to approve', value: 'Follow-ups are targeted and consented, and a person still approves every batch.' },
  onboarding: { intro: 'Experience how a document desk could read, check and flag a new customer’s documents.', happened: 'A set of documents became a validated checklist.',
    receives: [['Each document', ' read and matched to a requirement.'], ['Gaps and expiries', ' flagged clearly.'], ['A checklist', ' the team can act on.']],
    why: ['Staff focus on the flagged exceptions', ', not on checking every page by hand.'],
    friction: 'Documents arrive by email and are checked and chased by hand', handles: ['Reads each document', 'Checks the requirements', 'Flags what’s missing or expiring'],
    outcome: 'A validated checklist', value: 'Staff review only what’s flagged, and every decision stays with them.' },
  briefing: { intro: 'Experience how an assistant could prepare a weekly briefing from business data.', happened: 'Last week’s data became a briefing with the changes flagged.',
    receives: [['Key metrics', ' read from the business data.'], ['Changes', ' compared with the week before.'], ['Unusual movements', ' flagged for review.']],
    why: ['Leaders start the week with what changed', ', instead of assembling it from exports.'],
    friction: 'Data is exported, pasted into sheets and turned into slides', handles: ['Reads each metric', 'Compares with last week', 'Flags unusual changes'],
    outcome: 'A briefing, ready to read', value: 'Leaders get a consistent briefing, and people decide what the flags mean.' },
  quote: { intro: 'Experience how a quote desk could price a business customer’s requirements.', happened: 'A customer’s requirements became a draft quotation.',
    receives: [['Every line priced', ' from the price book.'], ['Discount rules', ' applied and checked.'], ['A draft quotation', ' ready for review.']],
    why: ['Coordinators review and send quotations', ' instead of assembling them line by line.'],
    friction: 'Coordinators find products, check pricing and build quotes by hand', handles: ['Looks up each product', 'Applies the discount rules', 'Drafts the quotation'],
    outcome: 'A quotation ready for review', value: 'Quotations follow the price book, and managers approve only the exceptions.' },
  requests: { intro: 'Experience how a request desk could capture a request and route it for approval.', happened: 'A request was captured, routed and decided.',
    receives: [['A complete request', ' with nothing to chase.'], ['The right approver', ', found from the amount.'], ['A recorded decision', ', with every step tracked.']],
    why: ['Approvers decide on complete requests', ', and everyone can see where each one stands.'],
    friction: 'Requests arrive by email, incomplete, and someone has to find the approver', handles: ['Validates the request', 'Finds the approver', 'Records each decision'],
    outcome: 'A decided, tracked request', value: 'Requests arrive complete and reach the right approver, who still makes every decision.' },
};
/**
 * The visual impact and comparison screens: one value statement (emphasis, rest), the result the new process ends in,
 * the people who stay responsible and one closing line. Qualitative only; no savings or performance is claimed.
 */
export type Visual = { impact: [string, string]; result: string; person: string; gain: string };
const visuals: Record<string, Visual> = {
  consult: { impact: ['The advisor receives a qualified customer', ' with their requirements already captured.'], result: 'Qualified consultation', person: 'Advisors give the advice and recommend the plan.', gain: 'Less repetitive enquiry handling. More focus on customer consultations.' },
  leads: { impact: ['The team receives a qualified, booked visitor', ' with their needs already captured.'], result: 'Booked appointment', person: 'Staff run the visit and handle the exceptions.', gain: 'Fewer back-and-forth messages. More time with customers.' },
  policy: { impact: ['The advisor receives an answer they can cite', ', with the follow-up already prepared.'], result: 'Cited answer', person: 'Advisors confirm the wording and approve follow-ups.', gain: 'Less searching mid-call. More answers advisors can stand behind.' },
  knowledge: { impact: ['The employee receives an answer they can check', ', and the next step is already raised.'], result: 'Answer and next step', person: 'Document owners keep approvals and judgement calls.', gain: 'Less searching and waiting. More answers people can trust.' },
  data: { impact: ['The rep receives an answer from the data itself', ', ready to send.'], result: 'Grounded answer', person: 'Specialists handle the exceptions.', gain: 'Fewer internal hand-offs. More replies grounded in the data.' },
  shopify: { impact: ['The store receives a ready cart', ' built from what the shopper asked for.'], result: 'Cart ready for checkout', person: 'The team keeps refunds and exceptions.', gain: 'Less waiting for answers. More help while shoppers decide.' },
  reactivation: { impact: ['The team receives consented, personal follow-ups', ' ready to approve.'], result: 'Approved follow-ups', person: 'A person approves every batch.', gain: 'Less list work by hand. More relevant, consented outreach.' },
  onboarding: { impact: ['Staff receive a validated checklist', ' with only the exceptions flagged.'], result: 'Validated checklist', person: 'Staff decide every exception.', gain: 'Less checking page by page. More attention on the exceptions.' },
  briefing: { impact: ['Leaders receive the week’s changes', ' with the unusual days flagged.'], result: 'Weekly briefing', person: 'People decide what the flags mean.', gain: 'Less assembling reports. More time on what changed.' },
  quote: { impact: ['The coordinator receives a priced, checked quotation', ' ready for review.'], result: 'Draft quotation', person: 'Managers approve discounts; nothing is sent automatically.', gain: 'Less building quotes line by line. More time for customers.' },
  requests: { impact: ['The approver receives a complete request', ', routed to them automatically.'], result: 'Decided request', person: 'Approvers make every decision.', gain: 'Less chasing approvals. More visibility into every request.' },
};
export const valueFor = (t: Template, caps: string[]): Value & Visual => ({ ...(values[keyOf(t, caps)] ?? values.knowledge), ...(visuals[keyOf(t, caps)] ?? visuals.knowledge) });

/** The kind of business object a template's emblem shows (moved from v34's `Stationery.tsx`, M32). */
export type Archetype = 'consult' | 'profile' | 'knowledge' | 'document' | 'briefing' | 'approval' | 'quote' | 'shop' | 'outreach';

export function archetypeOf(t: Template, caps: string[]): Archetype {
  if (t.id === 'leads') return caps.includes('book') || caps.includes('consult') ? 'consult' : 'profile';
  if (t.id === 'knowledge') return 'knowledge';
  if (t.id === 'shopify') return 'shop';
  if (t.id === 'reactivation') return 'outreach';
  if (t.id === 'briefing') return 'briefing';
  if (t.id === 'requests') return caps.includes('quote') ? 'quote' : 'approval';
  return 'document';
}
