import type { Kind } from './discovery';

export type Surface = 'website' | 'chatgpt' | 'internal' | 'console';

/** How an opportunity reads when an extension capability is switched on. */
export type Framing = { name?: string; noun?: string; problem?: string; outcome?: string; tagline?: string };

export type Capability = {
  id: string;
  name: string;
  detail: string;
  core?: boolean;
  on: boolean;
  hours: number;
  calls: number;
  needs?: string;
  consequential?: boolean;
  /** MCP tool name shown in the technical view. Capabilities with no platform calls run inside the model. */
  tool: string;
  test: string;
  /** Extensions start switched on for clients of these kinds. */
  suggest?: Kind[];
  framing?: Framing;
};

export type Integration = { id: string; name: string; examples: string; scope: string };

export type Category = 'automation' | 'cx' | 'revenue' | 'productivity';
export const categoryLabel: Record<Category, string> = { cx: 'Customer experience', revenue: 'Revenue growth', automation: 'Automation', productivity: 'Internal productivity' };

export type ValueInput = { key: string; label: string; value: number; unit?: '$' | '%' };

export type Template = {
  id: string;
  name: string;
  tagline: string;
  buyer: string;
  audience: string;
  problem: string;
  outcome: string;
  surface: Surface;
  surfaceLabel: string;
  /** Who talks to the solution, in plain words. */
  users: string;
  categories: Category[];
  hue: string;
  capabilities: Capability[];
  integrations: Integration[];
  usage: { unit: string; volume: number; inputTokens: number; outputTokens: number; calls: number };
  baseHours: number;
  maintenanceHours: number;
  value: { label: string; inputs: ValueInput[]; monthly: (v: Record<string, number>) => number; sentence: (v: Record<string, number>) => string };
  prerequisites: string[];
  limitations: string[];
  build: string[];
  maintenance: string[];
  howItRuns: string;
};

export const templates: Template[] = [
  {
    id: 'knowledge',
    name: 'Knowledge & Action Assistant',
    tagline: 'Cited answers from company knowledge, plus approved actions',
    buyer: 'Operations or IT leaders at companies with roughly 200–300 staff',
    audience: 'Organizations with internal documents, policies and operational systems',
    problem: 'Staff lose hours searching documents and asking colleagues routine questions, then switch tools to act on the answer.',
    outcome: 'Staff get a cited answer in seconds and can raise a ticket or book a meeting without leaving the conversation.',
    surface: 'internal', surfaceLabel: 'Internal assistant · optional ChatGPT app',
    users: 'Staff', categories: ['productivity', 'automation'],
    hue: '#4f6bed',
    capabilities: [
      { id: 'search', name: 'Permission-aware search', detail: 'Searches only the sources each person is allowed to see.', core: true, on: true, hours: 10, calls: 1, needs: 'docs', tool: 'search_documents', test: 'A user without access to HR files gets no HR content.' },
      { id: 'cite', name: 'Answers with citations', detail: 'Every answer links to the passage it came from.', core: true, on: true, hours: 4, calls: 0, tool: 'cite_sources', test: 'Each answer includes at least one source excerpt.' },
      { id: 'data', name: 'Query business data', detail: 'Answers from product, inventory and order data, read-only and filtered by role, with the source table and time shown.', on: false, hours: 10, calls: 1, needs: 'database', tool: 'query_database', test: 'A stock question returns figures with their source and timestamp, and restricted fields stay hidden.', suggest: ['supplier', 'furnishing'],
        framing: { noun: 'knowledge & action assistant', tagline: 'Cited answers from product, inventory and order data, with permissions respected and actions one step away', problem: 'Sales and service teams wait on colleagues, or switch between systems, to answer product, stock and order questions, then switch tools again to act on the answer.', outcome: 'Anyone can ask in plain words and get a cited answer from live product, inventory and order data, with permissions respected, then act on it without leaving the conversation.' } },
      { id: 'policy', name: 'Policy and coverage answers', detail: 'Answers advisors’ and service teams’ questions about plans, cover, waiting periods and exclusions from the approved policy wordings, citing the clause.', on: false, hours: 6, calls: 1, needs: 'docs', tool: 'search_policy_wordings', test: 'A coverage question cites the clause from the current policy wording, and anything outside the wordings goes to a person.', suggest: ['insurance'],
        framing: { name: 'Policy Knowledge Assistant', noun: 'policy assistant', tagline: 'Cited answers from policy wordings for advisors and service teams', problem: 'Advisors and service teams search long policy wordings while a customer waits, and answers about cover vary from person to person.', outcome: 'An advisor asks in plain words and gets the answer from the approved policy wording with the clause cited, then raises the follow-up in the same place.' } },
      { id: 'tickets', name: 'Create tickets', detail: 'Prepares a ticket and files it after approval.', on: true, hours: 6, calls: 1, needs: 'ticketing', consequential: true, tool: 'create_ticket', test: 'A ticket is filed only after the user approves it.' },
      { id: 'meetings', name: 'Book meetings', detail: 'Finds a free slot and books after approval.', on: false, hours: 6, calls: 1, needs: 'calendar', consequential: true, tool: 'book_meeting', test: 'A meeting is booked only after the user approves it.' },
      { id: 'records', name: 'Update records', detail: 'Edits an approved field in a connected system.', on: false, hours: 8, calls: 1, needs: 'records', consequential: true, tool: 'update_record', test: 'Record changes show a before-and-after for approval.' },
      { id: 'chatgpt', name: 'ChatGPT app surface', detail: 'The same tools exposed as a ChatGPT app over MCP, where the client’s plan allows it.', on: false, hours: 8, calls: 0, tool: 'chatgpt_app', test: 'The ChatGPT surface returns the same cited answer as the internal assistant.' },
    ],
    integrations: [
      { id: 'docs', name: 'Knowledge sources', examples: 'Google Drive, SharePoint, Confluence', scope: 'Read access to approved folders, with per-user permissions' },
      { id: 'database', name: 'Business database', examples: 'ERP, inventory or order database (SAP, Oracle, PostgreSQL, Snowflake)', scope: 'Read-only access to approved tables and views' },
      { id: 'ticketing', name: 'Ticketing', examples: 'Jira Service Management, Zendesk, Freshservice', scope: 'Create tickets in one queue' },
      { id: 'calendar', name: 'Calendar', examples: 'Google Calendar, Outlook', scope: 'Read availability and create events' },
      { id: 'records', name: 'System of record', examples: 'HubSpot, Salesforce, an HRIS', scope: 'Update a short list of approved fields' },
    ],
    usage: { unit: 'questions', volume: 6000, inputTokens: 6000, outputTokens: 500, calls: 2 },
    baseHours: 16, maintenanceHours: 4,
    value: {
      label: 'Staff time saved',
      inputs: [
        { key: 'people', label: 'Staff using it', value: 250 },
        { key: 'minutes', label: 'Minutes saved per person each week', value: 15 },
        { key: 'cost', label: 'Loaded staff cost per hour', value: 35, unit: '$' },
      ],
      monthly: v => v.people * v.minutes / 60 * 4.33 * v.cost,
      sentence: v => `${Math.round(v.people * v.minutes / 60 * 4.33).toLocaleString()} staff hours a month`,
    },
    prerequisites: ['A list of approved knowledge sources', 'Single sign-on or an identity provider for permissions', 'A named owner for each action'],
    limitations: ['Answers only cover connected, authorized sources.', 'Actions run through approved connectors and need user approval.', 'ChatGPT app availability depends on the client’s ChatGPT plan and app review.'],
    build: ['Connect the approved knowledge sources with per-user permissions.', 'Choose which actions are allowed and who approves them.', 'Load ten real questions and check every answer cites the right source.'],
    maintenance: ['Re-index sources when folders change.', 'Review unanswered questions monthly.', 'Rotate connector credentials before they expire.'],
    howItRuns: 'An MCP server exposes search, citation and action tools. The internal assistant and the optional ChatGPT app call the same tools.',
  },
  {
    id: 'leads',
    name: 'Lead Qualification & Booking Desk',
    tagline: 'Answers enquiries, qualifies them and books the right appointment',
    buyer: 'Owners of service businesses and sales teams that rely on inbound enquiries',
    audience: 'Businesses that receive inbound leads, calls or booking requests',
    problem: 'Enquiries arrive while the team is busy, go unanswered after hours, or reach sales without the details needed to act.',
    outcome: 'Every enquiry gets an immediate answer, qualified leads book themselves in, and the right person gets a complete record.',
    surface: 'website', surfaceLabel: 'Website assistant',
    users: 'Website visitors', categories: ['cx', 'revenue'],
    hue: '#e0603a',
    capabilities: [
      { id: 'respond', name: 'Instant replies', detail: 'Answers enquiries at any hour from approved business information.', core: true, on: true, hours: 4, calls: 0, tool: 'answer_question', test: 'An after-hours enquiry gets a reply within seconds.' },
      { id: 'qualify', name: 'Qualify the lead', detail: 'Asks the client’s qualifying questions and scores the answers.', core: true, on: true, hours: 4, calls: 0, tool: 'score_lead', test: 'A lead missing required details is asked for them before booking.' },
      { id: 'book', name: 'Book appointments', detail: 'Offers real availability and books the chosen slot.', on: true, hours: 6, calls: 2, needs: 'calendar', consequential: true, tool: 'find_slots', test: 'Only free slots are offered and the customer confirms before booking.' },
      { id: 'consult', name: 'Advisor consultations', detail: 'Captures the cover a visitor wants, matches the right advisor and books a consultation in their calendar.', on: false, hours: 5, calls: 1, needs: 'calendar', consequential: true, tool: 'book_consultation', test: 'A consultation is booked only in a free advisor slot after the visitor confirms, with the cover needs attached.', suggest: ['insurance'],
        framing: { name: 'Lead Qualification & Consultation Desk', noun: 'consultation desk', tagline: 'Qualifies insurance enquiries and books the right advisor', problem: 'Callback requests wait in a queue, and advisors spend the first minutes of every call collecting details a form could have captured.', outcome: 'A visitor says who they want to cover; the desk qualifies the enquiry, matches the right advisor and books a consultation, so the advisor starts with a complete profile.' } },
      { id: 'route', name: 'Route to the right person', detail: 'Assigns the lead using the client’s routing rules.', on: true, hours: 3, calls: 0, tool: 'assign_owner', test: 'A lead for each service reaches its named owner.' },
      { id: 'crm', name: 'Update the CRM', detail: 'Creates or updates the contact with the conversation summary.', on: true, hours: 5, calls: 1, needs: 'crm', consequential: true, tool: 'upsert_contact', test: 'A contact record is created once, without duplicates.' },
    ],
    integrations: [
      { id: 'calendar', name: 'Booking calendar', examples: 'Google Calendar, Outlook, Calendly', scope: 'Read availability and create bookings' },
      { id: 'crm', name: 'CRM', examples: 'HubSpot, Salesforce, Pipedrive', scope: 'Create and update contacts and deals' },
    ],
    usage: { unit: 'conversations', volume: 600, inputTokens: 2500, outputTokens: 350, calls: 2 },
    baseHours: 14, maintenanceHours: 2,
    value: {
      label: 'Recovered bookings',
      inputs: [
        { key: 'missed', label: 'Enquiries missed or delayed each month', value: 40 },
        { key: 'rate', label: 'Share that would book', value: 30, unit: '%' },
        { key: 'worth', label: 'Gross profit per booking', value: 80, unit: '$' },
      ],
      monthly: v => v.missed * v.rate / 100 * v.worth,
      sentence: v => `${Math.round(v.missed * v.rate / 100)} extra bookings a month`,
    },
    prerequisites: ['The client’s qualifying questions and routing rules', 'Calendar access for each bookable person', 'CRM access if records should be updated'],
    limitations: ['Bookings need live calendar access; the preview uses sample slots.', 'Pricing and policy answers come only from information the client approves.'],
    build: ['Write the qualifying questions with the client.', 'Connect the booking calendar and set bookable hours.', 'Map each service to an owner and test the handoff.'],
    maintenance: ['Update services, prices and hours when they change.', 'Review unqualified and dropped conversations monthly.'],
    howItRuns: 'A website chat calls MCP tools for availability, booking and CRM updates. The hosted chat can be embedded on the client’s site.',
  },
  {
    id: 'reactivation',
    name: 'Follow-up & Reactivation Engine',
    tagline: 'Finds past customers worth contacting and drafts consent-safe follow-ups',
    buyer: 'Owners and marketing leads sitting on a database of past customers or stale leads',
    audience: 'Businesses with previous customers, inactive prospects or stale lead lists',
    problem: 'Past customers and old leads go quiet because nobody has time to work out who to contact and what to say.',
    outcome: 'Eligible contacts get relevant, personal follow-ups, opt-outs are respected and every reply is tracked.',
    surface: 'console', surfaceLabel: 'Campaign console',
    users: 'Marketing team', categories: ['revenue', 'automation'],
    hue: '#c99a1e',
    capabilities: [
      { id: 'segment', name: 'Find reactivation opportunities', detail: 'Segments contacts by last activity, purchase and interest.', core: true, on: true, hours: 6, calls: 1, needs: 'crm', tool: 'query_contacts', test: 'Only contacts matching the segment rules are selected.' },
      { id: 'consent', name: 'Respect consent', detail: 'Excludes unsubscribed and opted-out contacts before anything is drafted.', core: true, on: true, hours: 4, calls: 1, needs: 'email', tool: 'check_consent', test: 'An unsubscribed contact never enters a campaign.' },
      { id: 'draft', name: 'Personalized follow-ups', detail: 'Drafts a message for each contact from their history.', core: true, on: true, hours: 4, calls: 0, tool: 'draft_message', test: 'Each draft references the contact’s own history.' },
      { id: 'send', name: 'Automated outreach', detail: 'Sends approved batches through the client’s email provider.', on: true, hours: 5, calls: 1, needs: 'email', consequential: true, tool: 'send_batch', test: 'Nothing sends until a person approves the batch.' },
      { id: 'track', name: 'Track replies and conversions', detail: 'Records replies, bookings and unsubscribes back in the CRM.', on: true, hours: 4, calls: 1, needs: 'crm', tool: 'log_outcome', test: 'A reply updates the contact’s status once.' },
    ],
    integrations: [
      { id: 'crm', name: 'CRM or customer list', examples: 'HubSpot, Salesforce, Shopify customers', scope: 'Read contacts and history, write campaign status' },
      { id: 'email', name: 'Email provider with consent data', examples: 'Mailchimp, Klaviyo, HubSpot email', scope: 'Read consent, send approved batches' },
    ],
    usage: { unit: 'contacts processed', volume: 1500, inputTokens: 1200, outputTokens: 250, calls: 2 },
    baseHours: 12, maintenanceHours: 3,
    value: {
      label: 'Reactivated customers',
      inputs: [
        { key: 'contacts', label: 'Eligible contacts reached each month', value: 400 },
        { key: 'rate', label: 'Share who come back', value: 3, unit: '%' },
        { key: 'worth', label: 'Gross profit per returning customer', value: 120, unit: '$' },
      ],
      monthly: v => v.contacts * v.rate / 100 * v.worth,
      sentence: v => `${Math.round(v.contacts * v.rate / 100)} returning customers a month`,
    },
    prerequisites: ['Consent and unsubscribe records for every contact', 'Approved message guidelines', 'A person who approves each batch'],
    limitations: ['Contacts without recorded consent are excluded.', 'Sending follows the client’s email provider limits and local marketing law.'],
    build: ['Connect the contact source and confirm consent fields.', 'Agree segment rules and message guidelines with the client.', 'Approve a first batch of drafts before enabling sending.'],
    maintenance: ['Review reply and unsubscribe rates after each batch.', 'Refresh segment rules quarterly.'],
    howItRuns: 'MCP tools read contacts and consent, draft messages and send approved batches through the client’s email provider.',
  },
  {
    id: 'onboarding',
    name: 'Onboarding & Documentation Desk',
    tagline: 'Guides new customers, staff or vendors and chases missing documents',
    buyer: 'Operations and HR leads who onboard people every week',
    audience: 'Businesses onboarding customers, employees or vendors',
    problem: 'New people stall because requirements, documents and owners are scattered across emails, and staff chase the same missing items repeatedly.',
    outcome: 'Each person sees exactly what is left, uploads documents in one place, and staff only step in when something needs a decision.',
    surface: 'website', surfaceLabel: 'Onboarding portal assistant',
    users: 'New customers, staff or vendors', categories: ['cx', 'automation'],
    hue: '#8b5cc7',
    capabilities: [
      { id: 'guide', name: 'Guided onboarding', detail: 'Walks each person through their checklist.', core: true, on: true, hours: 4, calls: 0, tool: 'get_checklist', test: 'A new person sees their own checklist in order.' },
      { id: 'collect', name: 'Collect information and documents', detail: 'Accepts uploads into approved storage.', core: true, on: true, hours: 6, calls: 1, needs: 'storage', tool: 'store_document', test: 'Uploads land in the approved folder for that person.' },
      { id: 'missing', name: 'Spot missing requirements', detail: 'Checks what is incomplete and explains what is needed.', core: true, on: true, hours: 3, calls: 0, tool: 'check_requirements', test: 'A missing document is named with the reason it is needed.' },
      { id: 'answer', name: 'Answer onboarding questions', detail: 'Answers from the client’s approved onboarding guide.', on: true, hours: 3, calls: 1, tool: 'search_guide', test: 'Questions outside the guide are passed to staff.' },
      { id: 'track', name: 'Track completion', detail: 'Updates progress in the client’s case or HR system.', on: true, hours: 4, calls: 1, needs: 'tracker', tool: 'update_progress', test: 'Completion status updates once per step.' },
      { id: 'escalate', name: 'Trigger human review', detail: 'Opens a case for staff when an exception needs a decision.', on: true, hours: 3, calls: 1, needs: 'tracker', consequential: true, tool: 'open_case', test: 'Exceptions create one case with the full context.' },
    ],
    integrations: [
      { id: 'storage', name: 'Document storage', examples: 'Google Drive, SharePoint, Box', scope: 'Write to one onboarding folder per person' },
      { id: 'tracker', name: 'Case or HR system', examples: 'BambooHR, Zendesk, Asana', scope: 'Update onboarding status and open cases' },
    ],
    usage: { unit: 'onboarding sessions', volume: 400, inputTokens: 3000, outputTokens: 400, calls: 2 },
    baseHours: 12, maintenanceHours: 2,
    value: {
      label: 'Staff time saved',
      inputs: [
        { key: 'people', label: 'People onboarded each month', value: 30 },
        { key: 'hours', label: 'Staff hours saved per person', value: 2 },
        { key: 'cost', label: 'Loaded staff cost per hour', value: 40, unit: '$' },
      ],
      monthly: v => v.people * v.hours * v.cost,
      sentence: v => `${Math.round(v.people * v.hours)} staff hours a month`,
    },
    prerequisites: ['An approved onboarding checklist', 'Document storage with a retention policy', 'A staff owner for exceptions'],
    limitations: ['Sensitive documents need the client’s approved storage and retention rules.', 'The assistant does not approve exceptions; staff do.'],
    build: ['Turn the client’s checklist into steps and required documents.', 'Connect storage with one folder per person.', 'Test an incomplete submission end to end.'],
    maintenance: ['Update the checklist when requirements change.', 'Review escalations monthly.'],
    howItRuns: 'A portal assistant calls MCP tools for checklist state, uploads and case creation.',
  },
  {
    id: 'briefing',
    name: 'Business Briefing Assistant',
    tagline: 'A weekly briefing from the client’s own systems, with the evidence attached',
    buyer: 'Owners, managing directors and operations leaders',
    audience: 'Management teams who rely on reports from several systems',
    problem: 'Leaders spend hours assembling reports from different tools and still miss the changes that need action.',
    outcome: 'Leaders get a short briefing with the numbers that moved, why it matters, and a link to the evidence.',
    surface: 'internal', surfaceLabel: 'Briefing assistant',
    users: 'Owners and managers', categories: ['productivity'],
    hue: '#2f8f83',
    capabilities: [
      { id: 'connect', name: 'Consolidate business systems', detail: 'Reads agreed metrics from connected systems.', core: true, on: true, hours: 8, calls: 2, needs: 'data', tool: 'read_metrics', test: 'Every metric shows its source and timestamp.' },
      { id: 'summary', name: 'Business summaries', detail: 'Writes a short summary of what changed.', core: true, on: true, hours: 4, calls: 0, tool: 'write_summary', test: 'Every claim in the summary links to a number.' },
      { id: 'qa', name: 'Answer performance questions', detail: 'Answers follow-up questions about the data.', on: true, hours: 4, calls: 1, tool: 'query_metrics', test: 'A question outside the data says so instead of guessing.' },
      { id: 'anomalies', name: 'Highlight anomalies', detail: 'Flags unusual changes and trends for review.', on: true, hours: 5, calls: 1, tool: 'detect_anomalies', test: 'A planted outlier is flagged with its evidence.' },
      { id: 'schedule', name: 'Scheduled briefings', detail: 'Delivers the briefing by email or chat on a schedule.', on: true, hours: 3, calls: 1, needs: 'delivery', tool: 'schedule_delivery', test: 'The briefing is delivered once per schedule.' },
    ],
    integrations: [
      { id: 'data', name: 'Reporting sources', examples: 'Google Sheets, QuickBooks, Shopify, a database', scope: 'Read-only access to agreed metrics' },
      { id: 'delivery', name: 'Delivery channel', examples: 'Email, Slack, Microsoft Teams', scope: 'Post to one channel or mailing list' },
    ],
    usage: { unit: 'briefings and questions', volume: 800, inputTokens: 8000, outputTokens: 700, calls: 3 },
    baseHours: 12, maintenanceHours: 3,
    value: {
      label: 'Reporting time saved',
      inputs: [
        { key: 'people', label: 'Managers who prepare reports', value: 4 },
        { key: 'hours', label: 'Hours each spends per week', value: 3 },
        { key: 'cost', label: 'Loaded cost per hour', value: 60, unit: '$' },
      ],
      monthly: v => v.people * v.hours * 4.33 * v.cost,
      sentence: v => `${Math.round(v.people * v.hours * 4.33)} management hours a month`,
    },
    prerequisites: ['Agreed metric definitions', 'Read-only access to each source', 'A named recipient list'],
    limitations: ['Highlights are signals for review, not conclusions.', 'Quality depends on the accuracy of the source data.'],
    build: ['Agree five to ten metrics and where each lives.', 'Connect read-only sources and check timestamps.', 'Compare one week’s briefing against the client’s own report.'],
    maintenance: ['Check source connections after system changes.', 'Revisit metrics each quarter.'],
    howItRuns: 'MCP resources read agreed metrics; tools assemble the briefing and deliver it to the chosen channel.',
  },
  {
    id: 'requests',
    name: 'Request & Approval Desk',
    tagline: 'Collects complete requests, routes them to the right approver and tracks status',
    buyer: 'Operations, IT and finance leads handling recurring internal requests',
    audience: 'Organizations with recurring operational requests and approval rules',
    problem: 'Requests arrive incomplete, go to the wrong person or skip approval, and requesters keep asking for status.',
    outcome: 'Requests arrive complete, follow the approval rules every time, and requesters can see where things stand.',
    surface: 'internal', surfaceLabel: 'Internal request assistant',
    users: 'Employees and approvers', categories: ['automation', 'productivity'],
    hue: '#d0623f',
    capabilities: [
      { id: 'intake', name: 'Structured requests', detail: 'Collects each request type with its required fields.', core: true, on: true, hours: 5, calls: 0, tool: 'request_form', test: 'A request type asks for every required field.' },
      { id: 'quote', name: 'Quotes from the price book', detail: 'Finds products in the price book, builds line items, applies discount rules and drafts a quotation for review.', on: false, hours: 12, calls: 1, needs: 'pricebook', consequential: true, tool: 'build_quote', test: 'Line items use price-book prices, discounts follow the rules, and a draft is created only after the rep confirms.', suggest: ['supplier', 'furnishing'],
        framing: { name: 'Quote & Proposal Desk', noun: 'quote & proposal desk', tagline: 'Builds quotes from the price book, applies discount rules and drafts the quotation for review', problem: 'Reps rebuild quotes by hand from price lists and spreadsheets, discounts are applied inconsistently, and approvals for larger discounts stall in email.', outcome: 'A rep describes what the customer needs; the desk pulls products from the price book, applies the discount rules, routes larger discounts for approval and drafts the quotation for review.' } },
      { id: 'validate', name: 'Validate information', detail: 'Checks amounts, codes and attachments before submission.', core: true, on: true, hours: 3, calls: 0, tool: 'validate_request', test: 'An invalid cost centre is caught before submission.' },
      { id: 'route', name: 'Approval routing', detail: 'Routes by amount, department and the client’s approval matrix.', core: true, on: true, hours: 5, calls: 1, needs: 'directory', tool: 'lookup_approver', test: 'A request above the threshold reaches the second approver.' },
      { id: 'status', name: 'Status tracking', detail: 'Lets requesters check status in the conversation.', on: true, hours: 3, calls: 1, needs: 'system', tool: 'get_status', test: 'Status reflects the system of record.' },
      { id: 'execute', name: 'Execute approved actions', detail: 'Carries out the approved action, such as granting access.', on: false, hours: 8, calls: 1, needs: 'system', consequential: true, tool: 'run_approved_action', test: 'Nothing executes without a recorded approval.' },
    ],
    integrations: [
      { id: 'directory', name: 'Identity directory', examples: 'Google Workspace, Microsoft Entra ID', scope: 'Read managers and roles' },
      { id: 'system', name: 'Request system', examples: 'Jira, ServiceNow, Freshservice', scope: 'Create requests, read status, run approved actions' },
      { id: 'pricebook', name: 'Price book', examples: 'Salesforce CPQ, SAP, NetSuite or a price-list spreadsheet', scope: 'Read products, list prices and discount rules' },
    ],
    usage: { unit: 'requests', volume: 900, inputTokens: 2000, outputTokens: 300, calls: 2 },
    baseHours: 12, maintenanceHours: 3,
    value: {
      label: 'Faster requests',
      inputs: [
        { key: 'requests', label: 'Requests each month', value: 300 },
        { key: 'minutes', label: 'Staff minutes saved per request', value: 20 },
        { key: 'cost', label: 'Loaded staff cost per hour', value: 40, unit: '$' },
      ],
      monthly: v => v.requests * v.minutes / 60 * v.cost,
      sentence: v => `${Math.round(v.requests * v.minutes / 60)} staff hours a month`,
    },
    prerequisites: ['An approval matrix', 'A field list for each request type', 'Scoped write access for any executed action'],
    limitations: ['The assistant enforces the rules it is given; the client owns the matrix.', 'Executed actions are limited to the approved list.'],
    build: ['Capture each request type and its required fields.', 'Load the approval matrix and test each threshold.', 'Connect the request system and confirm status sync.'],
    maintenance: ['Update approvers when people change roles.', 'Audit executed actions monthly.'],
    howItRuns: 'MCP tools validate requests, look up approvers in the directory and write to the request system.',
  },
  {
    id: 'shopify',
    name: 'Shopify ChatGPT Shopping App',
    tagline: 'Shoppers find, compare and add products to cart from inside ChatGPT',
    buyer: 'Shopify merchants and their e-commerce managers',
    audience: 'Shopify merchants and e-commerce businesses',
    problem: 'Shoppers increasingly ask AI assistants what to buy, and a store without an app there is absent from that conversation.',
    outcome: 'Shoppers discover the merchant’s products in ChatGPT, compare them with interactive widgets and continue to checkout.',
    surface: 'chatgpt', surfaceLabel: 'ChatGPT app',
    users: 'Shoppers in ChatGPT', categories: ['revenue', 'cx'],
    hue: '#5a8a3a',
    capabilities: [
      { id: 'discover', name: 'Conversational product discovery', detail: 'Searches the catalogue from a shopper’s description.', core: true, on: true, hours: 6, calls: 1, needs: 'catalog', tool: 'search_products', test: 'A described need returns matching products only.' },
      { id: 'recommend', name: 'Recommendations and comparisons', detail: 'Compares products on the attributes shoppers care about.', core: true, on: true, hours: 4, calls: 0, tool: 'compare_products', test: 'Comparisons use real catalogue attributes.' },
      { id: 'widgets', name: 'Interactive product widgets', detail: 'Shows product cards with images and prices inside ChatGPT.', core: true, on: true, hours: 6, calls: 0, tool: 'render_product_cards', test: 'Product cards render with title, price and image.' },
      { id: 'availability', name: 'Live availability', detail: 'Shows stock and variants from the store.', on: true, hours: 3, calls: 1, needs: 'catalog', tool: 'check_inventory', test: 'Out-of-stock products are labelled correctly.' },
      { id: 'cart', name: 'Cart handoff', detail: 'Builds a cart and hands the shopper to the store’s own checkout.', on: true, hours: 5, calls: 1, needs: 'cart', tool: 'create_cart', test: 'The cart opens on the merchant’s checkout with the right items.' },
    ],
    integrations: [
      { id: 'catalog', name: 'Shopify catalogue', examples: 'Shopify Storefront API', scope: 'Read products, variants and availability' },
      { id: 'cart', name: 'Shopify cart', examples: 'Shopify Storefront API cart', scope: 'Create carts and return a checkout link' },
    ],
    usage: { unit: 'shopping sessions', volume: 3000, inputTokens: 3000, outputTokens: 450, calls: 2 },
    baseHours: 14, maintenanceHours: 2,
    value: {
      label: 'Assisted orders',
      inputs: [
        { key: 'sessions', label: 'Shopping sessions in ChatGPT each month', value: 2000 },
        { key: 'rate', label: 'Sessions that end in an order', value: 2, unit: '%' },
        { key: 'worth', label: 'Gross profit per order', value: 30, unit: '$' },
      ],
      monthly: v => v.sessions * v.rate / 100 * v.worth,
      sentence: v => `${Math.round(v.sessions * v.rate / 100)} assisted orders a month`,
    },
    prerequisites: ['A Shopify store with a clean product catalogue', 'Storefront API access from the merchant', 'ChatGPT app submission and review'],
    limitations: ['Purchases complete on the merchant’s own Shopify checkout.', 'Listing in ChatGPT depends on OpenAI’s app review and availability by region.'],
    build: ['Connect the Storefront API with read and cart scopes.', 'Check product data: titles, images, variants and prices.', 'Submit the app for review once tests pass.'],
    maintenance: ['Watch for catalogue changes that break product data.', 'Review shopper questions with no good match monthly.'],
    howItRuns: 'An MCP server exposes catalogue search, comparison and cart tools, with product widgets rendered in ChatGPT.',
  },
];

export const templateById = (id: string | undefined) => templates.find(t => t.id === id);

export const defaultCapabilities = (t: Template) => t.capabilities.filter(c => c.on || c.core).map(c => c.id);

export const enabledCapabilities = (t: Template, ids: string[]) => t.capabilities.filter(c => c.core || ids.includes(c.id));

export function requiredIntegrations(t: Template, ids: string[]) {
  const needed = new Set(enabledCapabilities(t, ids).map(c => c.needs).filter(Boolean));
  return t.integrations.filter(i => needed.has(i.id));
}

export function buildHours(t: Template, ids: string[]) {
  return t.baseHours + enabledCapabilities(t, ids).reduce((sum, c) => sum + c.hours, 0);
}

export function callsPerUnit(t: Template, ids: string[]) {
  return t.usage.calls + enabledCapabilities(t, ids).reduce((sum, c) => sum + c.calls, 0);
}

export const defaultValue = (t: Template) => Object.fromEntries(t.value.inputs.map(i => [i.key, i.value]));

const nouns: Record<string, string> = { leads: 'booking assistant', shopify: 'shopping app', knowledge: 'internal assistant', reactivation: 'follow-up engine', onboarding: 'onboarding assistant', briefing: 'briefing assistant', requests: 'request desk' };

/** Name, noun, problem and outcome for a configuration. An enabled extension reframes the template it extends. */
export function framingFor(t: Template, ids: string[]) {
  const f = enabledCapabilities(t, ids).reduce<Framing>((acc, c) => ({ ...acc, ...c.framing }), {});
  return { name: f.name ?? t.name, noun: f.noun ?? nouns[t.id] ?? 'assistant', problem: f.problem ?? t.problem, outcome: f.outcome ?? t.outcome, tagline: f.tagline ?? t.tagline, base: f.name ? t.name : undefined };
}

/** Default capabilities plus the extensions suggested for this kind of client. */
export const suggestedCapabilities = (t: Template, kind?: Kind) =>
  [...defaultCapabilities(t), ...t.capabilities.filter(c => kind && c.suggest?.includes(kind)).map(c => c.id)].filter((id, i, all) => all.indexOf(id) === i);

/** The interaction a template's users actually have, which decides how its playground works. */
export type PlaygroundKind = 'chat' | 'workflow' | 'document' | 'approval' | 'intelligence';
const kinds: Record<string, PlaygroundKind> = { knowledge: 'chat', leads: 'chat', shopify: 'chat', reactivation: 'workflow', onboarding: 'document', briefing: 'intelligence', requests: 'approval' };
export const playgroundKind = (t: Template): PlaygroundKind => kinds[t.id] ?? 'chat';
export const isOn = (t: Template, caps: string[], id: string) => enabledCapabilities(t, caps).some(c => c.id === id);

/** A business rule the client sets. Rules change what the solution does, so they are part of the tested configuration. */
export type Rule = { id: string; label: string; detail: string; value: number; unit: '$' | '%' | 'months' | 'days'; min: number; max: number; cap?: string };
const ruleBook: Record<string, Rule[]> = {
  requests: [
    { id: 'threshold', label: 'Finance also approves above', detail: 'Requests above this amount go to Finance after the manager.', value: 500, unit: '$', min: 0, max: 1_000_000 },
    { id: 'repLimit', label: 'A rep can discount up to', detail: 'Larger discounts wait for a sales manager.', value: 10, unit: '%', min: 0, max: 90, cap: 'quote' },
    { id: 'maxDiscount', label: 'No discount above', detail: 'Blocked even with approval.', value: 20, unit: '%', min: 0, max: 90, cap: 'quote' },
  ],
  reactivation: [
    { id: 'minMonths', label: 'Contact people inactive for at least', detail: 'Anyone more recent is still an active customer.', value: 6, unit: 'months', min: 1, max: 60 },
    { id: 'maxMonths', label: 'But for no more than', detail: 'Older contacts are unlikely to remember the business.', value: 18, unit: 'months', min: 2, max: 120 },
  ],
  onboarding: [
    { id: 'expiryDays', label: 'Flag documents expiring within', detail: 'Staff review these before the person starts.', value: 30, unit: 'days', min: 0, max: 365 },
  ],
  briefing: [
    { id: 'flagPct', label: 'Flag changes larger than', detail: 'Week-on-week movement that is highlighted for review.', value: 25, unit: '%', min: 1, max: 500, cap: 'anomalies' },
  ],
};
export const ruleText = (r: Rule, v: number) => r.unit === '$' ? '$' + v.toLocaleString('en-US') : r.unit === '%' ? v + '%' : v + ' ' + r.unit;
export const rulesFor = (t: Template, caps: string[]) => (ruleBook[t.id] ?? []).filter(r => !r.cap || isOn(t, caps, r.cap));
export function ruleValues(t: Template, caps: string[], set: Record<string, number> = {}) {
  return Object.fromEntries(rulesFor(t, caps).map(r => [r.id, typeof set[r.id] === 'number' && Number.isFinite(set[r.id]) ? Math.min(r.max, Math.max(r.min, set[r.id])) : r.value]));
}

/** Who a template faces. Templates that face the same people can share one project; the others stay separate. */
export const facing = (t: Template): 'team' | 'public' => t.surface === 'internal' || t.surface === 'console' ? 'team' : 'public';
export const compatible = (a: Template, b: Template) => facing(a) === facing(b);

/** Integration systems named in the catalogue. Anything else needs a custom connector. */
export const knownSystems = (i: Integration) => i.examples.replace(/\(([^)]*)\)/g, ', $1').split(/,\s*|\sor\s/).map(s => s.replace(/^(an?|the)\s/i, '').trim()).filter(s => s && !/^(a|an)$/i.test(s));
export const customConnectorHours = 16;
