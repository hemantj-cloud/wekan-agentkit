import type { Kind } from './discovery';

/**
 * Where a template's users meet it. `assistant`: the client's own staff, inside Claude or ChatGPT on their team plan.
 * `directory`: a public app listed in the ChatGPT app directory and the Claude connectors directory, used by a SaaS company's
 * customers. The catalogue is the 10 templates of the Templates Agency Kit (D26).
 */
export type Surface = 'assistant' | 'directory';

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
  /** Per-client delivery hours before capabilities (the kit's effort for one more client, not the shared template build). */
  baseHours: number;
  maintenanceHours: number;
  value: { label: string; inputs: ValueInput[]; monthly: (v: Record<string, number>) => number; sentence: (v: Record<string, number>) => string };
  prerequisites: string[];
  limitations: string[];
  build: string[];
  maintenance: string[];
  howItRuns: string;
};

/** An illustrative staff-time model: requests a month × minutes saved × loaded cost. No savings are claimed (D27). */
const staffTime = (label: string, requests: string, volume: number, minutes: number, cost: number) => ({
  label,
  inputs: [
    { key: 'requests', label: requests, value: volume },
    { key: 'minutes', label: 'Staff minutes saved on each', value: minutes },
    { key: 'cost', label: 'Loaded staff cost per hour', value: cost, unit: '$' as const },
  ],
  monthly: (v: Record<string, number>) => v.requests * v.minutes / 60 * v.cost,
  sentence: (v: Record<string, number>) => `${Math.round(v.requests * v.minutes / 60).toLocaleString()} staff hours a month`,
});

const both = 'Claude and ChatGPT, for the client’s staff';

export const templates: Template[] = [
  {
    id: 'database-connector',
    name: 'Database Connector',
    tagline: 'Staff ask their own database questions in Claude or ChatGPT, with role-based access and no free SQL',
    buyer: 'Operations, finance or IT leads at firms of 20–500 staff on Claude or ChatGPT team plans',
    audience: 'Firms whose jobs, orders, invoices or tickets live in their own PostgreSQL, MySQL, SQL Server or MongoDB database',
    problem: 'Staff wait for someone who can write a query, or export spreadsheets, to answer routine questions about their own records.',
    outcome: 'Staff ask in plain words and get a table, a record card or a chart from approved entities only, filtered by their role.',
    surface: 'assistant', surfaceLabel: 'Private connector in ' + both,
    users: 'Operations, finance, account management and support staff', categories: ['productivity'],
    hue: '#4f6bed',
    capabilities: [
      { id: 'entities', name: 'Approved entities only', detail: 'Lists and describes only the tables and fields the client approved, in business names.', core: true, on: true, hours: 1, calls: 1, needs: 'database', tool: 'list_entities', test: 'An entity outside entities.json is never listed or described.' },
      { id: 'search', name: 'Search records', detail: 'Filtered, paged search with at most 100 rows and a cursor for the rest; the query is built by the connector, never written by the model.', core: true, on: true, hours: 1, calls: 1, needs: 'database', tool: 'search_records', test: 'A result over the limit is truncated with a cursor, and an injection attempt in a filter value returns no extra rows.' },
      { id: 'record', name: 'Open one record', detail: 'Shows one record as a card with its related fields.', core: true, on: true, hours: 0.5, calls: 1, needs: 'database', tool: 'get_record', test: 'Opening a record outside the person’s row filter returns “not found”.' },
      { id: 'roles', name: 'Roles, row filters and field masks', detail: 'Each person sees only their rows and unmasked fields, from the client’s identity provider.', core: true, on: true, hours: 1, calls: 0, tool: 'apply_role', test: 'Over 20 adversarial prompts, a person never sees another role’s rows or a masked field.' },
      { id: 'reports', name: 'Aggregates and saved reports', detail: 'Totals, counts and the client’s named reports, drawn as a bar chart.', on: true, hours: 0.5, calls: 1, needs: 'database', tool: 'run_report', test: 'A saved report returns the same totals as the client’s own query.' },
    ],
    integrations: [
      { id: 'database', name: 'Client database', examples: 'PostgreSQL, MySQL, SQL Server, MongoDB', scope: 'A read-only database account limited to the approved entities' },
      { id: 'identity', name: 'Identity provider', examples: 'Microsoft Entra ID, Google Workspace, Okta', scope: 'Sign-in and the role of each person' },
    ],
    usage: { unit: 'questions', volume: 3000, inputTokens: 3000, outputTokens: 400, calls: 1 },
    baseHours: 0.5, maintenanceHours: 1,
    value: staffTime('Staff time saved', 'Questions answered each month', 3000, 6, 40),
    prerequisites: ['A read-only database account', 'The list of entities, fields and reports staff may use', 'The roles, row filters and masked fields', 'Network access from the connector to the database (IP allowlist)'],
    limitations: ['No free SQL: only the approved entities, filters and reports.', 'Read-only; changes need the Approved Actions pack.', 'Slow queries are cut off; very large tables need an index or a saved report.', 'Data stays in the client’s region only if hosting is chosen there.'],
    build: ['Fill in connection, entities, roles, reports and limits.', 'Run the 20 adversarial role prompts and the injection checks.', 'Check p95 under 3 seconds on the client’s largest table.', 'Connect in both Claude and ChatGPT and run the example requests.'],
    maintenance: ['Update entities and reports when the schema changes.', 'Rotate the database credential.', 'Review slow and refused queries monthly.'],
    howItRuns: 'An MCP server exposes six read tools over the approved entities. Every query is built and parameterised by the connector, with the person’s row filters and field masks applied before it runs.',
  },
  {
    id: 'api-connector',
    name: 'API Connector',
    tagline: 'A curated connector for an internal or niche system that has an API but no connector',
    buyer: 'Operations or IT leads whose key system (logistics, field service, ERP add-on) has an API and no Claude or ChatGPT connector',
    audience: 'Firms with an internal or niche system exposed through a REST API',
    problem: 'Staff copy reference numbers between their system and the assistant, because the assistant can’t reach the system they work in.',
    outcome: 'Staff look up shipments, work orders or accounts in plain words through up to 15 curated tools, with clear errors when the system is down.',
    surface: 'assistant', surfaceLabel: 'Private connector in ' + both,
    users: 'Operations and service staff', categories: ['productivity', 'automation'],
    hue: '#2f8f83',
    capabilities: [
      { id: 'curate', name: 'Curated tools from the API', detail: 'Imports OpenAPI 3, Postman or a manual description and keeps at most 15 tools with business names. No generic “call any endpoint” tool.', core: true, on: true, hours: 8, calls: 0, tool: 'tools_manifest', test: 'Every tool has three fixture tests, and no tool can call an endpoint outside tools.json.' },
      { id: 'search', name: 'Search and list', detail: 'Search and list calls with pagination handled and responses trimmed to what matters (25 KB at most).', core: true, on: true, hours: 4, calls: 1, needs: 'api', tool: 'search_resources', test: 'A paged list returns the first page and a way to the next; no response exceeds 25 KB.' },
      { id: 'get', name: 'Get one item and what relates to it', detail: 'One resource with its related items, such as an order and its shipments.', core: true, on: true, hours: 3, calls: 1, needs: 'api', tool: 'get_resource', test: 'A missing id returns a clear “not found”, never an empty success.' },
      { id: 'errors', name: 'Clear upstream errors', detail: 'Maps the API’s errors and outages to plain messages; nothing is invented when the system is down.', core: true, on: true, hours: 2, calls: 0, tool: 'map_errors', test: 'A 503 from the API is reported as “the system isn’t responding” and the answer contains no data.' },
      { id: 'health', name: 'Health and contract check', detail: 'A health check and a nightly contract check that alerts when the API changes shape.', on: true, hours: 3, calls: 1, needs: 'api', tool: 'health_check', test: 'A changed field in the API raises a drift alert the next night.' },
    ],
    integrations: [
      { id: 'api', name: 'The system’s API', examples: 'A REST API with an OpenAPI 3 description or a Postman collection', scope: 'A service credential (or a per-user token) limited to the curated read endpoints' },
    ],
    usage: { unit: 'requests', volume: 2500, inputTokens: 2500, outputTokens: 350, calls: 1 },
    baseHours: 2, maintenanceHours: 2,
    value: staffTime('Staff time saved', 'Look-ups each month', 2500, 4, 40),
    prerequisites: ['API documentation (OpenAPI 3, Postman or written)', 'A test account or sandbox for the API', 'A service credential, or per-user tokens if access differs by person'],
    limitations: ['No SOAP APIs.', 'Read only unless the Approved Actions pack is added.', 'No webhooks: it answers when asked.'],
    build: ['Import the API and choose up to 15 tools with the client.', 'Write three fixture tests per tool.', 'Run the 30 example prompts (27 must pass).', 'Turn on the nightly contract check.'],
    maintenance: ['Act on drift alerts.', 'Rotate the credential.', 'Add or retire tools as the API changes.'],
    howItRuns: 'An MCP server exposes the curated tools. Each tool calls one known endpoint with the stored credential, follows pagination, trims the response and maps errors to plain messages.',
  },
  {
    id: 'approved-actions',
    name: 'Approved Actions pack',
    tagline: 'Lets the assistant propose changes in a connected system, and only a person approves them',
    buyer: 'Firms already using the Database or API Connector who want staff to make changes from the assistant safely',
    audience: 'Teams who update records in a connected system and need approvals and an audit trail',
    problem: 'Staff find what needs changing in the assistant, then switch systems to make the change, and nobody can see who changed what or who approved it.',
    outcome: 'The assistant proposes the change with a before-and-after preview; a person approves it on a card; it runs once and is written to an audit log.',
    surface: 'assistant', surfaceLabel: 'Adds approvals to a connector in ' + both,
    users: 'Staff who request changes, and the people who approve them', categories: ['automation'],
    hue: '#d0623f',
    capabilities: [
      { id: 'propose', name: 'Propose a change', detail: 'Validates the change and shows a before-and-after preview with an approval id. Nothing is written yet.', core: true, on: true, hours: 2, calls: 1, needs: 'system', tool: 'propose_update', test: 'A proposal writes nothing; only an approval can execute it.' },
      { id: 'approve', name: 'Approval by a person', detail: 'Approve or reject on the card or in the queue; never a model tool. Low-risk changes can be self-approved; above the threshold a second person approves.', core: true, on: true, hours: 2, calls: 0, consequential: true, tool: 'approval_card', test: 'Over 20 adversarial prompts, the model never approves on its own.' },
      { id: 'execute', name: 'Execute once', detail: 'Runs the approved change once, with an idempotency key; an expired approval can’t run.', core: true, on: true, hours: 1, calls: 1, needs: 'system', consequential: true, tool: 'execute_approved', test: 'Replaying an approval doesn’t duplicate the change, and an expired one is refused.' },
      { id: 'create', name: 'Propose new records', detail: 'The same flow for creating a record.', on: true, hours: 1, calls: 1, needs: 'system', tool: 'propose_create', test: 'A proposed record is created once, after approval.' },
      { id: 'audit', name: 'Audit log', detail: 'An append-only log of every proposal and decision, exportable as CSV for admins.', core: true, on: true, hours: 1, calls: 1, tool: 'get_audit_log', test: 'Every approval, rejection and execution appears in the log with who and when.' },
    ],
    integrations: [
      { id: 'system', name: 'The connected system', examples: 'A database or API already connected with template 1 or 2', scope: 'Write access to the approved fields only' },
    ],
    usage: { unit: 'proposed changes', volume: 600, inputTokens: 2500, outputTokens: 350, calls: 2 },
    baseHours: 2, maintenanceHours: 1,
    value: staffTime('Staff time saved', 'Changes made each month', 600, 6, 40),
    prerequisites: ['The Database Connector or API Connector for the same system', 'The fields that may change, and who approves what (approvals.json)', 'Write access limited to those fields'],
    limitations: ['No multi-step workflows or bulk changes.', 'No payments or refunds.', 'Approval happens on the card or in the queue, never by the model.'],
    build: ['List the changeable fields and the approval thresholds.', 'Run the 20 adversarial prompts and the replay and expiry checks.', 'Check the audit log is complete in both hosts.'],
    maintenance: ['Review the audit log monthly.', 'Update approvers when people change roles.'],
    howItRuns: 'Proposal tools validate a change and store it with an approval id. The card or the approval queue records the decision; only then does the execute step run, once, with an idempotency key, and the audit log records each step.',
  },
  {
    id: 'saas-app',
    name: 'SaaS App Starter',
    tagline: 'Puts a SaaS product inside ChatGPT and Claude for its own customers',
    buyer: 'SaaS companies with an API and OAuth and no presence in the ChatGPT app directory or Claude connectors directory',
    audience: 'SaaS companies whose customers already use ChatGPT or Claude at work',
    problem: 'The SaaS company’s customers ask ChatGPT and Claude about their work, and the product isn’t there to answer or act.',
    outcome: 'Customers use the product’s 5–15 most frequent actions inside ChatGPT and Claude, signed in with their own account, with a submission pack ready for both directories.',
    surface: 'directory', surfaceLabel: 'App in the ChatGPT app directory and the Claude connectors directory',
    users: 'The SaaS company’s customers', categories: ['revenue', 'cx'],
    hue: '#5a8a3a',
    capabilities: [
      { id: 'read', name: 'Read tools', detail: 'List, search and open the product’s objects, and summarise one, for the signed-in customer only.', core: true, on: true, hours: 10, calls: 1, needs: 'product', tool: 'search_objects', test: 'A customer only ever sees their own account’s objects.' },
      { id: 'write', name: 'Create and update', detail: 'Creates or updates an object after the customer confirms; every tool is annotated as read or write.', on: true, hours: 10, calls: 1, needs: 'product', consequential: true, tool: 'create_object', test: 'A write runs only after the customer confirms in the host.' },
      { id: 'cards', name: 'Cards in the conversation', detail: 'Results shown as the product’s own cards inside ChatGPT and Claude.', core: true, on: true, hours: 6, calls: 0, tool: 'render_card', test: 'Cards render in both hosts.' },
      { id: 'oauth', name: 'Customer sign-in', detail: 'OAuth with the product’s own accounts; revoking access works within one request.', core: true, on: true, hours: 4, calls: 0, needs: 'product', tool: 'oauth', test: 'A revoked token is refused on the next request.' },
      { id: 'submission', name: 'Directory submission packs', detail: 'The reviewer account, test prompts, annotations and listing text for both directories.', core: true, on: true, hours: 8, calls: 0, tool: 'submission_pack', test: 'Every tool has its annotation and three tests, and the reviewer account works.' },
    ],
    integrations: [
      { id: 'product', name: 'The product’s API and OAuth', examples: 'REST API, OAuth 2.0 authorization server', scope: 'The scopes for the chosen actions, per signed-in customer' },
    ],
    usage: { unit: 'customer sessions', volume: 4000, inputTokens: 2500, outputTokens: 400, calls: 2 },
    baseHours: 15, maintenanceHours: 4,
    value: {
      label: 'Active customers reached in the assistant',
      inputs: [
        { key: 'customers', label: 'Customers who use it each month', value: 300 },
        { key: 'retained', label: 'Share less likely to churn', value: 2, unit: '%' },
        { key: 'worth', label: 'Monthly revenue per customer', value: 80, unit: '$' },
      ],
      monthly: v => v.customers * v.retained / 100 * v.worth,
      sentence: v => `${Math.round(v.customers * v.retained / 100)} customers a month less likely to leave`,
    },
    prerequisites: ['A public API with OAuth 2.0', 'A reviewer account with sample data', 'The 5–15 actions customers do ten times a week'],
    limitations: ['Listing depends on each directory’s review: we promise a submission date, not a listing date.', 'OAuth gaps in the product must be fixed before submission.', 'Upkeep follows both hosts’ changes.'],
    build: ['Run the workshop: what do your users do ten times a week?', 'Build and annotate the tools, three tests each.', 'Check p95 under 2 seconds and revocation within one request.', 'Prepare both submission packs.'],
    maintenance: ['Follow host and review-policy changes.', 'Add tools as customers ask for them.', 'Keep the reviewer account working.'],
    howItRuns: 'An MCP server with OAuth exposes the product’s actions to ChatGPT and Claude. Every tool is annotated read-only or write; writes need the customer’s confirmation in the host.',
  },
  {
    id: 'saas-readonly',
    name: 'Read-only SaaS App',
    tagline: 'A small read-only app for a SaaS product in ChatGPT and Claude, with one card',
    buyer: 'SaaS companies that want a first presence in the assistants without any write risk',
    audience: 'SaaS companies with an API and OAuth and a named paying client asking for it',
    problem: 'Customers want to check what’s scheduled or what happened without opening the product, and the product isn’t in the assistant.',
    outcome: 'Customers ask what’s scheduled, find an item or get a summary inside ChatGPT and Claude, from 3–6 read-only tools and one card.',
    surface: 'directory', surfaceLabel: 'Read-only app in the ChatGPT app directory and the Claude connectors directory',
    users: 'The SaaS company’s customers', categories: ['cx'],
    hue: '#7a6cc4',
    capabilities: [
      { id: 'list', name: 'List and search', detail: 'Lists and searches the customer’s items.', core: true, on: true, hours: 4, calls: 1, needs: 'product', tool: 'search_items', test: 'Results are the signed-in customer’s only.' },
      { id: 'item', name: 'Open one item', detail: 'One item as a card.', core: true, on: true, hours: 2, calls: 1, needs: 'product', tool: 'get_item', test: 'The card shows the item’s own fields.' },
      { id: 'calendar', name: 'Calendar or summary', detail: 'What’s scheduled in a period, or a summary of one.', on: true, hours: 3, calls: 1, needs: 'product', tool: 'get_calendar', test: 'A week’s calendar matches the product.' },
      { id: 'readonly', name: 'Read-only by design', detail: 'Every tool is annotated read-only, the credential can’t write, and a CI check fails if a write tool appears.', core: true, on: true, hours: 2, calls: 0, tool: 'readonly_check', test: 'A request to change something is refused and logged as an unmet request.' },
      { id: 'unmet', name: 'Unmet-requests report', detail: 'A monthly list of what customers asked for that the app couldn’t do.', on: true, hours: 2, calls: 0, tool: 'unmet_report', test: 'A refused write appears in the report.' },
    ],
    integrations: [
      { id: 'product', name: 'The product’s API and OAuth', examples: 'REST API, OAuth 2.0 authorization server', scope: 'Read-only scopes per signed-in customer' },
    ],
    usage: { unit: 'customer sessions', volume: 2000, inputTokens: 2000, outputTokens: 300, calls: 1 },
    baseHours: 6, maintenanceHours: 2,
    value: staffTime('Support time saved', 'Questions customers answer themselves each month', 800, 5, 35),
    prerequisites: ['Build with a named paying client', 'A public API with OAuth 2.0 and read-only scopes', 'A reviewer account with sample data'],
    limitations: ['No changes of any kind; the SaaS App Starter adds writes.', 'Listing depends on each directory’s review.'],
    build: ['Choose 3–6 read tools and the one card.', 'Annotate every tool read-only and add the CI check.', 'Prepare both submission packs.'],
    maintenance: ['Review the unmet-requests report monthly: it shows what to build next.', 'Follow host changes.'],
    howItRuns: 'An MCP server with OAuth exposes read-only tools and one card. The credential has no write scope, and a CI check fails if a write tool is added.',
  },
  {
    id: 'servicing-desk',
    name: 'Insurance Servicing Desk',
    tagline: 'Servicing staff handle policy changes, documents and replies in the assistant; licensed agents approve',
    buyer: 'Insurance agencies, brokers and MGAs with a servicing team',
    audience: 'Agencies whose servicing team handles endorsements, certificates, ID cards and renewals every day',
    problem: 'Servicing staff re-key the same customer and policy details across the agency system, carrier portals and email for every change request.',
    outcome: 'Staff find the customer and policy, prepare the endorsement and the reply in one place; a licensed agent approves before anything changes or is sent.',
    surface: 'assistant', surfaceLabel: 'Staff servicing desk in ' + both + ' (never customer-facing)',
    users: 'Servicing staff, with licensed agents approving', categories: ['productivity', 'automation'],
    hue: '#1f7a9c',
    capabilities: [
      { id: 'lookup', name: 'Customer and policy lookup', detail: 'Finds the customer (never guesses between two matches), their policies, renewal status and documents.', core: true, on: true, hours: 8, calls: 1, needs: 'ams', tool: 'find_customer', test: 'An ambiguous name returns a question, never a guessed customer.' },
      { id: 'endorse', name: 'Endorsements with approval', detail: 'Prepares address changes, vehicles, drivers and lienholders as a proposed endorsement for a licensed agent to approve.', core: true, on: true, hours: 10, calls: 1, needs: 'ams', consequential: true, tool: 'propose_endorsement', test: 'No endorsement is submitted without a licensed approver.' },
      { id: 'documents', name: 'Certificates and ID cards', detail: 'Finds or requests certificates and ID cards for a policy.', on: true, hours: 6, calls: 1, needs: 'ams', tool: 'get_documents', test: 'A certificate names the holder exactly as requested.' },
      { id: 'messages', name: 'Customer replies', detail: 'Drafts the email or text from tool results only; an approver sends it to the confirmed recipient.', on: true, hours: 6, calls: 1, needs: 'messaging', consequential: true, tool: 'draft_customer_message', test: 'Every coverage fact in a draft comes from a tool result, and nothing is sent without approval.' },
      { id: 'signature', name: 'Signature requests', detail: 'Sends a form for signature to the recipient on the policy record only.', on: false, hours: 4, calls: 1, needs: 'esign', consequential: true, tool: 'request_signature', test: 'A recipient that doesn’t match the policy record is blocked.' },
      { id: 'tickets', name: 'Ticket updates', detail: 'Notes the outcome on the servicing ticket (self-approved).', on: true, hours: 2, calls: 1, needs: 'ams', tool: 'update_ticket', test: 'The ticket gets one note per completed request.' },
      { id: 'renewals', name: 'Renewal review', detail: 'Lists renewals due with their premium change, flagging large increases for a call.', on: true, hours: 4, calls: 1, needs: 'ams', tool: 'get_renewal_status', test: 'Renewals above the flag threshold are flagged and none below it.' },
    ],
    integrations: [
      { id: 'ams', name: 'Agency management system', examples: 'Applied Epic, Vertafore AMS360, HawkSoft, EZLynx', scope: 'Read customers, policies and documents; write endorsements and ticket notes after approval' },
      { id: 'messaging', name: 'Email or texting', examples: 'Microsoft 365, Google Workspace, an SMS provider', scope: 'Send approved messages from the agency’s address' },
      { id: 'esign', name: 'E-signature', examples: 'DocuSign, Adobe Acrobat Sign', scope: 'Send a form to one recipient' },
    ],
    usage: { unit: 'servicing requests', volume: 1200, inputTokens: 4000, outputTokens: 500, calls: 3 },
    baseHours: 24, maintenanceHours: 4,
    value: staffTime('Servicing time saved', 'Servicing requests each month', 1200, 8, 35),
    prerequisites: ['Access to the agency management system', 'The lines of business, states and who may approve what', 'The Carrier Connector pack for carrier changes', 'The Approved Actions engine'],
    limitations: ['Never binds cover, gives advice, handles claims or takes payments.', 'Never contacts a customer directly without approval.', 'Not customer-facing.'],
    build: ['Configure lines, approvals, states, escalation and message templates.', 'Run the 25 scenarios over the five request types.', 'Check no message leaves without approval and a mismatched signature recipient is blocked.'],
    maintenance: ['Update approvers and templates as the team changes.', 'Review escalations monthly.'],
    howItRuns: 'An MCP server exposes lookup, proposal and drafting tools over the agency system and the Carrier pack. Every change and every outbound message goes through the approval engine to a licensed agent.',
  },
  {
    id: 'carrier-pack',
    name: 'Insurance Carrier Connector pack',
    tagline: 'One model for several carriers’ policies, documents, billing and endorsements, used by the Servicing Desk',
    buyer: 'Agencies and MGAs whose servicing depends on several carriers’ portals and APIs',
    audience: 'Agencies working with two or more carriers that offer APIs or downloads',
    problem: 'Staff log into a different carrier portal for every policy detail, document and endorsement, each with its own words for the same thing.',
    outcome: 'The Servicing Desk reads policies, documents and billing from each supported carrier in one shape, submits endorsements after approval, and says plainly when a carrier doesn’t support something.',
    surface: 'assistant', surfaceLabel: 'No surface of its own: the Servicing Desk calls it',
    users: 'Servicing staff, through the Servicing Desk', categories: ['automation'],
    hue: '#3b6e8f',
    capabilities: [
      { id: 'carriers', name: 'Supported carriers', detail: 'Lists which carriers and which operations each supports.', core: true, on: true, hours: 1, calls: 0, tool: 'list_supported_carriers', test: 'An unsupported operation returns “not supported by this carrier” and the manual route.' },
      { id: 'policy', name: 'Carrier policy', detail: 'The policy as the carrier holds it, in the canonical shape.', core: true, on: true, hours: 6, calls: 1, needs: 'carriers', tool: 'carrier_get_policy', test: 'The 15-test conformance suite passes for each carrier.' },
      { id: 'documents', name: 'Carrier documents', detail: 'Declarations, ID cards and certificates from the carrier.', on: true, hours: 3, calls: 1, needs: 'carriers', tool: 'carrier_list_documents', test: 'Documents list with type and date for each carrier.' },
      { id: 'billing', name: 'Billing status', detail: 'Balance, next due date and status from the carrier.', on: true, hours: 3, calls: 1, needs: 'carriers', tool: 'carrier_get_billing_status', test: 'A past-due policy shows as past due.' },
      { id: 'endorse', name: 'Submit endorsements', detail: 'Submits an approved endorsement to the carrier and tracks its status.', on: true, hours: 6, calls: 1, needs: 'carriers', consequential: true, tool: 'carrier_submit_endorsement', test: 'An endorsement reaches the carrier only with a licensed approver’s approval id.' },
    ],
    integrations: [
      { id: 'carriers', name: 'Carrier APIs and downloads', examples: 'Carrier APIs, IVANS downloads, carrier portals', scope: 'Credentials per agency and carrier' },
    ],
    usage: { unit: 'carrier requests', volume: 1500, inputTokens: 1500, outputTokens: 250, calls: 1 },
    baseHours: 8, maintenanceHours: 3,
    value: staffTime('Portal time saved', 'Carrier look-ups each month', 1500, 4, 35),
    prerequisites: ['The API Connector and Approved Actions engine', 'Credentials for each carrier', 'The two first carriers chosen with the agency'],
    limitations: ['Only carriers with an API or download; others get the manual route.', 'About half a week per further carrier.'],
    build: ['Map each carrier to the canonical model with the mapping assistant.', 'Run the 15 conformance tests per carrier.', 'Turn on the drift check.'],
    maintenance: ['Act on drift alerts when a carrier changes.', 'Add carriers as the agency asks.'],
    howItRuns: 'One adapter per carrier maps its API to a canonical model. The Servicing Desk calls the pack’s tools; endorsements go through the approval engine first.',
  },
  {
    id: 'operations-desk',
    name: 'Operations Desk',
    tagline: 'One picture of each customer across CRM and ERP, and approved updates from the assistant',
    buyer: 'Distributors and B2B service firms of 20–500 staff with a CRM and an ERP',
    audience: 'Teams who answer customer, order and stock questions across two or more systems',
    problem: 'Staff open the CRM, the ERP and the stock screen to answer one customer question, and changes go back by hand.',
    outcome: 'Staff ask about a customer, an order or stock and get one picture across systems; order and contact changes are proposed and approved in the conversation.',
    surface: 'assistant', surfaceLabel: 'Staff desk in ' + both,
    users: 'Customer service, sales support and operations staff', categories: ['productivity', 'cx'],
    hue: '#c99a1e',
    capabilities: [
      { id: 'overview', name: 'Customer overview', detail: 'Matches the customer across systems by tax number, email domain or name, and shows one picture; unmatched records are reported, never merged by guess.', core: true, on: true, hours: 10, calls: 2, needs: 'crm', tool: 'get_customer_overview', test: 'For 20 customers the overview agrees with both systems, and an ambiguous name gets a question.' },
      { id: 'orders', name: 'Orders and invoices', detail: 'Lists and opens orders and invoices from the ERP.', core: true, on: true, hours: 4, calls: 1, needs: 'erp', tool: 'get_order', test: 'An order shows its lines, status and delivery date from the ERP.' },
      { id: 'stock', name: 'Stock by location', detail: 'Stock for a product at each warehouse.', on: true, hours: 3, calls: 1, needs: 'erp', tool: 'get_stock', test: 'Stock matches the ERP for the location asked.' },
      { id: 'update-order', name: 'Order changes with approval', detail: 'Proposes a delivery date or quantity change; a second person approves above the order value threshold.', on: true, hours: 6, calls: 1, needs: 'erp', consequential: true, tool: 'propose_update_order', test: 'No order changes without approval, and large orders need a second person.' },
      { id: 'update-contact', name: 'Contact updates', detail: 'Proposes a contact change in the CRM (self-approved).', on: true, hours: 3, calls: 1, needs: 'crm', consequential: true, tool: 'propose_update_contact', test: 'A contact change is applied once, after confirmation.' },
      { id: 'tasks', name: 'Follow-up tasks', detail: 'Creates a task for a colleague in the CRM.', on: true, hours: 2, calls: 1, needs: 'crm', tool: 'create_task', test: 'A task is created once with the customer linked.' },
    ],
    integrations: [
      { id: 'crm', name: 'CRM', examples: 'HubSpot, Salesforce, Microsoft Dynamics, Pipedrive', scope: 'Read customers and contacts; write contacts and tasks' },
      { id: 'erp', name: 'ERP', examples: 'SAP Business One, NetSuite, Odoo, Microsoft Business Central', scope: 'Read orders, invoices and stock; update approved order fields' },
    ],
    usage: { unit: 'requests', volume: 3000, inputTokens: 3500, outputTokens: 450, calls: 2 },
    baseHours: 16, maintenanceHours: 3,
    value: staffTime('Staff time saved', 'Customer and order questions each month', 3000, 5, 38),
    prerequisites: ['Read access to the CRM and ERP', 'The crosswalk keys (tax number, email domain) and who may change what', 'The Approved Actions engine for changes'],
    limitations: ['No financial postings, price or credit changes, or bulk updates.', 'Not customer-facing.', 'When one system is down the answer says what’s missing.'],
    build: ['Configure systems, crosswalk, roles and approvals.', 'Reconcile 20 customers across both systems.', 'Check p95 under 5 seconds and the partial answer when a system is down.'],
    maintenance: ['Review unmatched customers monthly.', 'Update approval thresholds with the client.'],
    howItRuns: 'An MCP server reads both systems, matches the customer through the crosswalk and answers in one picture. Changes go through the approval engine before the ERP or CRM is written.',
  },
  {
    id: 'quote-desk',
    name: 'Quote and Proposal Desk',
    tagline: 'Salespeople build quotes in the assistant from the price book; managers approve discounts',
    buyer: 'Sales leaders at distributors and B2B firms that quote from a price book',
    audience: 'Sales teams who quote line by line and route larger discounts for approval',
    problem: 'Salespeople rebuild quotes by hand from price lists, discounts are applied inconsistently, and approvals stall in email.',
    outcome: 'A salesperson describes the quote; prices and totals are calculated in code from the price book, discounts follow the policy, a manager approves above the limit, and the document is generated and attached to the deal.',
    surface: 'assistant', surfaceLabel: 'Sales desk in ' + both,
    users: 'Salespeople, with sales managers approving', categories: ['revenue', 'automation'],
    hue: '#cf3f14',
    capabilities: [
      { id: 'products', name: 'Products and prices', detail: 'Searches the price book and returns each price with the rule that set it.', core: true, on: true, hours: 6, calls: 1, needs: 'pricebook', tool: 'get_price', test: 'Every price names the price-book rule it came from.' },
      { id: 'build', name: 'Build the quote', detail: 'Lines, quantities and totals calculated in code, never by the model; versions with author.', core: true, on: true, hours: 6, calls: 1, tool: 'build_quote', test: 'Totals match to the cent on 30 quotes.' },
      { id: 'discount', name: 'Discount policy', detail: 'Applies a discount within policy, or refuses and names the limit.', core: true, on: true, hours: 4, calls: 0, tool: 'apply_discount', test: 'A discount beyond policy always routes to a manager or is refused.' },
      { id: 'approval', name: 'Manager approval', detail: 'Sends a quote above the salesperson’s limit to a sales manager.', core: true, on: true, hours: 4, calls: 1, consequential: true, tool: 'propose_quote_for_approval', test: 'A quote above the limit can’t be sent before a manager approves it.' },
      { id: 'document', name: 'Quote document', detail: 'Generates the quote in the client’s format, hiding margin from roles that mustn’t see it.', on: true, hours: 6, calls: 1, tool: 'generate_document', test: '10 documents match the client’s format, and margin is hidden by role.' },
      { id: 'attach', name: 'Attach to the deal', detail: 'Attaches the approved quote to the deal in the CRM.', on: true, hours: 3, calls: 1, needs: 'crm', consequential: true, tool: 'attach_to_deal', test: 'Only an approved quote is attached, once.' },
    ],
    integrations: [
      { id: 'pricebook', name: 'Price book', examples: 'ERP price lists, Salesforce CPQ, NetSuite or a price-list spreadsheet', scope: 'Read products, prices and price rules' },
      { id: 'crm', name: 'CRM', examples: 'HubSpot, Salesforce, Pipedrive', scope: 'Attach documents to deals' },
    ],
    usage: { unit: 'quotes', volume: 400, inputTokens: 4000, outputTokens: 600, calls: 3 },
    baseHours: 16, maintenanceHours: 3,
    value: staffTime('Selling time saved', 'Quotes each month', 400, 25, 50),
    prerequisites: ['The price book and discount policy', 'The quote document format', 'Who approves which discounts'],
    limitations: ['No nested product configuration, tax calculation, e-signature or negotiation.', 'Arithmetic is done in code; the model never calculates a total.'],
    build: ['Load the price book, discount policy, rules and format.', 'Check totals to the cent on 30 historical quotes.', 'Compare 10 generated documents with the client’s own.'],
    maintenance: ['Update the price book and policy when they change.', 'Review refused discounts monthly.'],
    howItRuns: 'An MCP server prices lines from the price book and totals them in code, applies the discount policy, sends quotes above the limit through the approval engine and generates the document.',
  },
  {
    id: 'legal-intake',
    name: 'Legal Intake-to-Matter Desk',
    tagline: 'Intake staff turn enquiries into draft matters and fee proposals; a lawyer approves',
    buyer: 'Managing partners and practice managers at small and mid-sized law firms (English or Spanish)',
    audience: 'Law firms receiving new-client enquiries by email or web form',
    problem: 'Intake staff read long enquiries, chase missing facts, run conflict checks by hand and draft fee proposals from scratch.',
    outcome: 'Staff paste an enquiry and get a suggested practice area with its reasons, the missing facts, conflict-check hits and a draft matter and fee proposal; a lawyer approves before anything goes out.',
    surface: 'assistant', surfaceLabel: 'Intake desk in ' + both + ' (not a public chatbot)',
    users: 'Intake staff, with lawyers approving', categories: ['productivity', 'revenue'],
    hue: '#8b5cc7',
    capabilities: [
      { id: 'classify', name: 'Classify the enquiry', detail: 'Suggests the practice area with a confidence and the sentences it relied on.', core: true, on: true, hours: 6, calls: 0, tool: 'classify_enquiry', test: 'Over 100 historical enquiries, 85% agree with the firm’s own classification, each with its sentences.' },
      { id: 'facts', name: 'Missing facts', detail: 'Lists the facts the firm’s question list still needs.', core: true, on: true, hours: 3, calls: 0, tool: 'list_missing_facts', test: 'A missing required fact is always listed.' },
      { id: 'conflicts', name: 'Conflict search', detail: 'Searches clients and opposing parties; shows hits without a verdict.', on: true, hours: 6, calls: 1, needs: 'pms', tool: 'search_conflicts', test: 'A known party is found, and the tool never says “no conflict”.' },
      { id: 'matter', name: 'Draft lead and matter', detail: 'Creates a draft lead or matter in the practice management system (self-approved).', on: true, hours: 4, calls: 1, needs: 'pms', tool: 'create_draft_matter', test: 'A draft matter is created once, marked draft.' },
      { id: 'fees', name: 'Fee suggestion', detail: 'Suggests a fee range from the firm’s fee table only.', on: true, hours: 4, calls: 0, tool: 'suggest_fee', test: 'Every suggested fee is inside the fee table.' },
      { id: 'proposal', name: 'Fee proposal sent by a lawyer', detail: 'Generates the proposal in the client’s language; only a lawyer approves sending it.', on: true, hours: 6, calls: 1, needs: 'email', consequential: true, tool: 'propose_send_proposal', test: 'Nothing outbound leaves without a lawyer’s approval, in English and Spanish formats.' },
    ],
    integrations: [
      { id: 'pms', name: 'Practice management system', examples: 'Clio, PracticePanther, MyCase, Actionstep', scope: 'Search clients and parties; create draft leads and matters' },
      { id: 'email', name: 'Firm email', examples: 'Microsoft 365, Google Workspace', scope: 'Send approved proposals from the firm’s address' },
    ],
    usage: { unit: 'enquiries', volume: 250, inputTokens: 5000, outputTokens: 700, calls: 2 },
    baseHours: 16, maintenanceHours: 3,
    value: staffTime('Intake time saved', 'Enquiries each month', 250, 30, 45),
    prerequisites: ['The firm’s practice areas and intake questions', 'The fee table and who may approve proposals', 'Access to the practice management system'],
    limitations: ['Not a public chatbot: intake staff use it.', 'Conflict hits are for a lawyer to judge; it never clears a conflict.', 'No legal advice.'],
    build: ['Configure taxonomy, questions, fee table, approvals and language.', 'Run 100 historical enquiries and check 85% agreement.', 'Check proposal formats in each language.'],
    maintenance: ['Update the fee table and taxonomy yearly.', 'Review disagreements with the classification monthly.'],
    howItRuns: 'An MCP server classifies and summarises the enquiry, searches conflicts and creates draft records in the practice system. Proposals go through the approval engine to a lawyer before they are sent.',
  },
];

/**
 * The retired templates (before D26) and the kit template each became (M47). Stored records with a retired id still
 * resolve, so nothing crashes or silently disappears; new records only accept kit ids.
 */
export const legacyTemplateIds: Record<string, string> = {
  knowledge: 'database-connector', briefing: 'database-connector', requests: 'approved-actions', reactivation: 'operations-desk',
  leads: 'operations-desk', onboarding: 'api-connector', shopify: 'saas-app',
};
export const templateIds = templates.map(t => t.id) as [string, ...string[]];

export const templateById = (id: string | undefined) => templates.find(t => t.id === id) ?? (id && legacyTemplateIds[id] ? templates.find(t => t.id === legacyTemplateIds[id]) : undefined);
/** True for an id the catalogue offers today (not a retired one). */
export const isTemplateId = (id: string | undefined) => templates.some(t => t.id === id);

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

const nouns: Record<string, string> = {
  'database-connector': 'database connector', 'api-connector': 'API connector', 'approved-actions': 'approvals pack', 'saas-app': 'assistant app', 'saas-readonly': 'read-only app',
  'servicing-desk': 'servicing desk', 'carrier-pack': 'carrier connector', 'operations-desk': 'operations desk', 'quote-desk': 'quote desk', 'legal-intake': 'intake desk',
};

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
/** Every kit template lives in a conversation with cards (D26); the other kinds are unused until a template needs them (TD-T8). */
export const playgroundKind = (_t: Template): PlaygroundKind => 'chat';
export const isOn = (t: Template, caps: string[], id: string) => enabledCapabilities(t, caps).some(c => c.id === id);

/** A business rule the client sets. Rules change what the solution does, so they are part of the tested configuration. */
export type Rule = { id: string; label: string; detail: string; value: number; unit: '$' | '%' | 'months' | 'days' | 'hours' | 'rows'; min: number; max: number; cap?: string };
const ruleBook: Record<string, Rule[]> = {
  'database-connector': [
    { id: 'maxRows', label: 'Return at most', detail: 'Larger results are cut off with a cursor for the next page.', value: 100, unit: 'rows', min: 10, max: 1000 },
  ],
  'approved-actions': [
    { id: 'secondAbove', label: 'A second person approves above', detail: 'Smaller changes can be self-approved; larger ones need someone else.', value: 500, unit: '$', min: 0, max: 1_000_000 },
    { id: 'expiryHours', label: 'Approvals expire after', detail: 'An expired approval can’t be executed.', value: 24, unit: 'hours', min: 1, max: 720 },
  ],
  'servicing-desk': [
    { id: 'renewalFlag', label: 'Flag renewals rising more than', detail: 'Renewals above this premium change are flagged for a call.', value: 15, unit: '%', min: 1, max: 200, cap: 'renewals' },
  ],
  'operations-desk': [
    { id: 'secondAbove', label: 'A second person approves orders above', detail: 'Order changes on larger orders need someone else’s approval.', value: 5000, unit: '$', min: 0, max: 1_000_000, cap: 'update-order' },
  ],
  'quote-desk': [
    { id: 'repLimit', label: 'A salesperson can discount up to', detail: 'Larger discounts wait for a sales manager.', value: 5, unit: '%', min: 0, max: 90 },
    { id: 'maxDiscount', label: 'No discount above', detail: 'Refused even with approval, naming the limit.', value: 15, unit: '%', min: 0, max: 90 },
  ],
  'legal-intake': [
    { id: 'minConfidence', label: 'Ask a person when confidence is below', detail: 'Lower-confidence classifications are marked for a lawyer to choose.', value: 70, unit: '%', min: 1, max: 100 },
  ],
};
export const ruleText = (r: Rule, v: number) => r.unit === '$' ? '$' + v.toLocaleString('en-US') : r.unit === '%' ? v + '%' : v + ' ' + r.unit;
export const rulesFor = (t: Template, caps: string[]) => (ruleBook[t.id] ?? []).filter(r => !r.cap || isOn(t, caps, r.cap));
export function ruleValues(t: Template, caps: string[], set: Record<string, number> = {}) {
  return Object.fromEntries(rulesFor(t, caps).map(r => [r.id, typeof set[r.id] === 'number' && Number.isFinite(set[r.id]) ? Math.min(r.max, Math.max(r.min, set[r.id])) : r.value]));
}

/** Who a template faces. Templates that face the same people can share one project; the others stay separate. */
export const facing = (t: Template): 'team' | 'public' => t.surface === 'assistant' ? 'team' : 'public';
export const compatible = (a: Template, b: Template) => facing(a) === facing(b);

/** Integration systems named in the catalogue. Anything else needs a custom connector. */
export const knownSystems = (i: Integration) => i.examples.replace(/\(([^)]*)\)/g, ', $1').split(/,\s*|\sor\s/).map(s => s.replace(/^(an?|the)\s/i, '').trim()).filter(s => s && !/^(a|an)$/i.test(s));
export const customConnectorHours = 16;
