import { templateById, type Template } from './catalogue';
import type { Kind, Product } from './discovery';

const who = (name: string) => /\bassistant$/i.test(name) ? 'the ' + name : name;

export type Chip = { label: string; action: string };
export type Widget =
  | { type: 'slots'; title: string; slots: { label: string; detail: string; action: string }[] }
  | { type: 'confirm'; title: string; lines: [string, string][]; confirm: Chip; cancel: Chip }
  | { type: 'done'; title: string; lines: [string, string][]; note: string }
  | { type: 'products'; products: (Product & { action?: string })[]; source: string; showStock: boolean }
  | { type: 'compare'; columns: string[]; rows: [string, ...string[]][] }
  | { type: 'cart'; items: { title: string; price: string }[]; note: string }
  | { type: 'sources'; sources: { title: string; excerpt: string }[] }
  | { type: 'table'; title: string; columns: string[]; rows: { cells: string[]; tone?: 'ok' | 'muted' | 'flag' }[]; note?: string }
  | { type: 'draft'; to: string; subject: string; body: string; note: string }
  | { type: 'checklist'; title: string; items: { label: string; done: boolean }[] }
  | { type: 'metrics'; title: string; rows: { label: string; value: string; change: string; flag?: boolean }[]; source: string }
  | { type: 'route'; title: string; steps: { who: string; status: string; active?: boolean }[] }
  | { type: 'notice'; text: string; capability: string }
  | { type: 'data'; title: string; source: string; columns: string[]; rows: { cells: string[]; tone?: 'ok' | 'muted' | 'flag' }[]; note?: string }
  | { type: 'quote'; title: string; customer: string; lines: { sku: string; item: string; qty: number; unit: string; price: number }[]; discount?: number; status: string; note: string };

/** One step of a simulated execution. "tool" steps are MCP tool calls; "model" steps happen inside the assistant. */
export type StepStatus = 'ok' | 'held' | 'skipped' | 'failed' | 'not-run';
export type TraceStep = { cap: string; name: string; tool: string; kind: 'tool' | 'model'; system?: string; status: StepStatus; input: [string, string][]; output: string; business: string };
export type Trace = { id: number; request: string; steps: TraceStep[]; value: string; response: string; tokens: { input: number; output: number }; failed?: boolean };
export type Msg = { id: number; from: 'user' | 'bot'; text: string; widget?: Widget; chips?: Chip[]; spent?: boolean; trace?: Trace };
export type DemoClient = { name: string; host: string; kind: Kind; products?: Product[]; productSource?: string };
export type DemoContext = { t: Template; client: DemoClient; caps: string[]; assistantName: string; approval: boolean };
export type DemoState = { messages: Msg[]; memory: Record<string, string | number | boolean>; traces: Trace[] };

type Memory = DemoState['memory'];
type Reply = Omit<Msg, 'id' | 'from'>;
type Call = { cap: string; input: Record<string, string | number>; output: string; business: string; tool?: string };
type Tracer = { call: (cap: string, input: Call['input'], output: string, business: string, tool?: string) => void; value: (text: string) => void };
type TourStep = { action: string; label: string; caption: string };
type Script = {
  greeting: (c: DemoContext) => string;
  starters: (c: DemoContext) => Chip[];
  intents: [RegExp, string][];
  handle: (c: DemoContext, m: Memory, action: string, arg: string, tr: Tracer) => Reply[];
  tour: TourStep[] | ((c?: DemoContext) => TourStep[]);
};

let sequence = 0;
const bot = (text: string, widget?: Widget, chips?: Chip[]): Reply => ({ text, widget, chips });
const has = (c: DemoContext, cap: string) => c.t.capabilities.some(x => x.id === cap && (x.core || c.caps.includes(cap)));
const capName = (c: DemoContext, cap: string) => c.t.capabilities.find(x => x.id === cap)?.name ?? cap;
const off = (c: DemoContext, cap: string, fallback: string, chips?: Chip[]) =>
  bot(fallback, { type: 'notice', capability: cap, text: capName(c, cap) + ' isn’t included in this configuration.' }, chips);

function toStep(c: DemoContext, call: Call, status: StepStatus): TraceStep {
  const cap = c.t.capabilities.find(x => x.id === call.cap);
  const system = cap?.needs ? c.t.integrations.find(i => i.id === cap.needs)?.name : undefined;
  const enabled = has(c, call.cap);
  return {
    cap: call.cap, name: cap?.name ?? call.cap, tool: call.tool ?? cap?.tool ?? call.cap, kind: (cap?.calls ?? 0) > 0 ? 'tool' : 'model', system,
    status: enabled ? status : 'skipped', input: Object.entries(call.input).map(([k, v]) => [k, String(v)]),
    output: enabled ? call.output : 'Not included in this configuration', business: call.business,
  };
}

/** Consequential actions wait for confirmation unless the configuration turns approval off. */
function gate(c: DemoContext, m: Memory, tr: Tracer, key: string, title: string, lines: [string, string][], done: Reply, calls: Call[]): Reply[] {
  if (!c.approval) {
    for (const call of calls) tr.call(call.cap, call.input, call.output, call.business, call.tool);
    return [{ ...done, text: done.text + ' It ran straight away because confirmation is switched off.' }];
  }
  for (const call of calls) tr.call(call.cap, call.input, 'Waiting for confirmation', 'Held until a person confirms', call.tool);
  m['pending:' + key] = JSON.stringify({ done, calls });
  return [bot('Please check this before I go ahead.', { type: 'confirm', title, lines, confirm: { label: 'Confirm', action: 'confirm:' + key }, cancel: { label: 'Not now', action: 'cancel:' + key } })];
}

const vocab: Record<Kind, { services: [string, string][]; staff: [string, string]; person: string; noun: string }> = {
  supplier: { services: [['Product consultation', '30 min'], ['Account review', '45 min'], ['Call back', '10 min']], staff: ['Alex', 'Jordan'], person: 'customer', noun: 'order' },
  beauty: { services: [['Haircut', '45 min'], ['Colour', '2 h'], ['Blow-dry', '30 min']], staff: ['Maya', 'Jonah'], person: 'client', noun: 'visit' },
  health: { services: [['New patient check-up', '45 min'], ['Hygiene appointment', '30 min'], ['Consultation', '20 min']], staff: ['Dr Patel', 'Dr Kim'], person: 'patient', noun: 'appointment' },
  home: { services: [['Free quote visit', '30 min'], ['Repair call-out', '1 h'], ['Installation survey', '45 min']], staff: ['Sam', 'Priya'], person: 'customer', noun: 'visit' },
  professional: { services: [['Initial consultation', '30 min'], ['Project discovery call', '45 min'], ['Site visit', '1 h']], staff: ['Alex', 'Jordan'], person: 'client', noun: 'consultation' },
  retail: { services: [['Product consultation', '20 min'], ['In-store appointment', '30 min'], ['Call back', '10 min']], staff: ['Alex', 'Sam'], person: 'customer', noun: 'appointment' },
  organization: { services: [['Discovery call', '30 min'], ['Demo', '45 min'], ['Call back', '10 min']], staff: ['Alex', 'Jordan'], person: 'customer', noun: 'call' },
  general: { services: [['Consultation', '30 min'], ['Call back', '10 min'], ['Visit', '45 min']], staff: ['Alex', 'Sam'], person: 'customer', noun: 'appointment' },
};

const sampleCatalogue: Product[] = [
  { title: 'Trail 16 Daypack', price: '$69.00', available: true, detail: '16 L · 540 g · hip belt' },
  { title: 'Ridge 22 Daypack', price: '$95.00', available: true, detail: '22 L · 780 g · rain cover' },
  { title: 'Summit 30 Pack', price: '$139.00', available: false, detail: '30 L · 1.1 kg · frame sheet' },
  { title: 'Insulated Bottle 750 ml', price: '$32.00', available: true, detail: 'Keeps cold 24 h' },
];

const leads: Script = {
  greeting: c => `Hi, I’m ${who(c.assistantName)}. I can answer questions about ${c.client.name} and get you booked in.`,
  starters: c => [{ label: `Book a ${vocab[c.client.kind].services[0][0].toLowerCase()}`, action: 'book' }, { label: 'What do you offer?', action: 'services' }, { label: 'How much does it cost?', action: 'quote' }],
  intents: [[/book|appointment|schedule|availab|slot|saturday|monday|tomorrow/i, 'book'], [/price|cost|quote|how much|fee/i, 'quote'], [/offer|services?|menu|treatments?|do you do/i, 'services'], [/change|reschedul|cancel|move my/i, 'reschedule'], [/human|person|someone|call me|speak/i, 'human']],
  handle(c, m, action, arg, tr) {
    const v = vocab[c.client.kind];
    const service = String(m.service || v.services[0][0]);
    const slots = [['Sat 10:30', v.staff[0]], ['Sat 13:00', v.staff[1]], ['Mon 09:00', v.staff[0]]];
    if (action === 'services') {
      tr.call('respond', { question: 'What do you offer?' }, v.services.length + ' services from the approved list', 'Answered from information the client approved');
      tr.value('A visitor gets an answer straight away, at any hour.');
      return [bot(`Here’s what ${c.client.name} offers. Sample services — the real list comes from the client.`, { type: 'table', title: 'Services', columns: ['Service', 'Length'], rows: v.services.map(([s, d]) => ({ cells: [s, d] })) }, v.services.map(([s]) => ({ label: 'Book ' + s.toLowerCase(), action: 'book:' + s })))];
    }
    if (action === 'book') {
      if (arg) m.service = arg;
      if (!m.visited) {
        tr.call('qualify', { intent: 'booking', service: String(m.service || service) }, 'Asked whether they are new or returning', 'Started the booking with the client’s own qualifying question');
        tr.value('An enquiry turns into a booking conversation without waiting for staff.');
        return [bot(`Happy to help with a ${String(m.service || service).toLowerCase()}. Have you ${c.client.kind === 'health' ? 'been a patient here' : 'been with us'} before?`, undefined, [{ label: 'First time', action: 'visited:new' }, { label: 'I’ve been before', action: 'visited:returning' }])];
      }
      action = 'slots';
    }
    if (action === 'visited') { m.visited = arg; action = 'slots'; }
    if (action === 'slots') {
      tr.call('qualify', { customer: m.visited === 'new' ? 'new' : 'returning' }, m.visited === 'new' ? 'New customer' : 'Returning customer', 'Recorded whether they are new');
      tr.call('book', { service: String(m.service || service), range: 'next 7 days' }, has(c, 'book') ? '3 free slots' : '', 'Checked the booking calendar for free times', 'find_slots');
      if (!has(c, 'book')) { tr.value('The enquiry still reaches a person, with details captured.'); return [off(c, 'book', `Thanks. I can’t book online here, so I’ve passed your details to ${v.staff[0]}, who will call you to arrange a time.`)]; }
      tr.value('Offers real times instead of a call back.');
      return [bot(`${m.visited === 'new' ? 'Welcome! ' : ''}These times are free for a ${String(m.service || service).toLowerCase()}:`, { type: 'slots', title: 'Sample availability', slots: slots.map(([label, who], i) => ({ label, detail: 'with ' + who, action: 'slot:' + i })) })];
    }
    if (action === 'slot') {
      const slot = slots[Number(arg) || 0];
      const lines: [string, string][] = [['Service', String(m.service || service)], ['When', slot[0]], ['With', slot[1]], ['Customer', m.visited === 'new' ? 'New ' + v.person : 'Returning ' + v.person]];
      const after: [string, string][] = [...lines];
      if (has(c, 'route')) after.push(['Routed to', slot[1]]);
      if (has(c, 'crm')) after.push(['CRM', m.visited === 'new' ? 'New contact created' : 'Existing contact updated']);
      tr.value('A booking is captured without anyone picking up the phone.');
      return gate(c, m, tr, 'booking', 'Confirm booking', lines, bot(`You’re booked in for ${slot[0]} with ${slot[1]}.`, { type: 'done', title: 'Booking confirmed', lines: after, note: 'Sample booking. No real calendar or CRM was changed.' }, [{ label: 'Change my booking', action: 'reschedule' }]), [
        { cap: 'book', tool: 'create_booking', input: { slot: slot[0], with: slot[1] }, output: 'Booking created', business: 'Booked the slot in the calendar' },
        { cap: 'route', input: { service: String(m.service || service) }, output: 'Assigned to ' + slot[1], business: 'Assigned it to the right person' },
        { cap: 'crm', input: { contact: m.visited === 'new' ? 'new' : 'existing' }, output: m.visited === 'new' ? 'Contact created' : 'Contact updated', business: 'Saved the customer in the CRM' },
      ]);
    }
    if (action === 'quote') {
      m.qualified = true;
      tr.call('qualify', { intent: 'price question' }, 'Asked two qualifying questions', 'Asked the client’s qualifying questions before quoting');
      tr.value('The team receives price enquiries with the details needed to answer them.');
      return [bot(`Prices depend on what you need. A couple of quick questions so ${v.staff[0]} can give you an accurate answer: what’s it for, and when would you like to start?`, undefined, [{ label: 'Something soon', action: 'qualify:soon' }, { label: 'Just researching', action: 'qualify:later' }])];
    }
    if (action === 'qualify') {
      const ready = arg === 'soon';
      const rows = [{ cells: ['Intent', ready ? 'Ready within a month' : 'Researching'] }, { cells: ['Fit', 'Matches ' + v.services[0][0].toLowerCase()] }, { cells: ['Score', ready ? 'Qualified · high' : 'Nurture · low'], tone: ready ? 'ok' as const : 'muted' as const }];
      if (has(c, 'route')) rows.push({ cells: ['Assigned to', ready ? v.staff[0] : 'Follow-up list'] });
      tr.call('qualify', { timing: ready ? 'soon' : 'later' }, ready ? 'Qualified · high' : 'Nurture · low', 'Scored the lead');
      tr.call('route', { score: ready ? 'high' : 'low' }, ready ? 'Assigned to ' + v.staff[0] : 'Added to the follow-up list', 'Sent it to the right person');
      tr.call('crm', { contact: 'new lead' }, 'Lead saved', 'Saved the lead and summary to the CRM');
      tr.value('Sales gets a complete, scored lead instead of a vague message.');
      return [bot(ready ? `Thanks. You’re a good fit for a ${v.services[0][0].toLowerCase()}. The fastest next step is to book one.` : 'No problem. I’ve noted your interest so the team can follow up with useful information.', { type: 'table', title: 'Lead summary for the team', columns: ['', ''], rows, note: has(c, 'crm') ? 'Saved to the CRM (sample).' : 'CRM update isn’t included in this configuration.' }, ready ? [{ label: 'Book now', action: 'book' }] : undefined)];
    }
    if (action === 'reschedule' || action === 'human') {
      tr.call('route', { reason: action === 'human' ? 'asked for a person' : 'change booking' }, 'Assigned to ' + (has(c, 'route') ? v.staff[0] : 'shared inbox'), 'Handed the conversation to a person');
      tr.value('Nothing falls through the cracks: a person picks it up with the full context.');
      return [bot(`I’ve passed this to the front desk at ${c.client.name}. ${v.staff[0]} will reply during opening hours.`, { type: 'done', title: 'Handed to a person', lines: [['Assigned to', has(c, 'route') ? v.staff[0] : 'Shared inbox'], ['Context', 'Full conversation attached']], note: 'Sample handoff. No message was sent.' })];
    }
    return [];
  },
  tour: [
    { action: 'book', label: 'Book an appointment', caption: 'A visitor asks to book outside opening hours.' },
    { action: 'visited:new', label: 'First time', caption: 'The assistant qualifies them with the client’s own question.' },
    { action: 'slot:0', label: 'Sat 10:30', caption: 'It offers free slots from the client’s calendar.' },
    { action: 'confirm:booking', label: 'Confirm', caption: 'The customer confirms; the booking and CRM record are created.' },
  ],
};

const stopwords = new Set(['show', 'find', 'want', 'need', 'looking', 'something', 'with', 'that', 'for', 'the', 'and', 'please', 'have', 'you', 'any', 'some', 'what', 'products', 'product', 'popular', 'can', 'get', 'buy', 'best', 'light']);

const shopify: Script = {
  greeting: c => `${c.client.name} is connected. Ask about products and I’ll show you what fits.`,
  starters: () => [{ label: 'Show me popular products', action: 'browse' }, { label: 'Compare the top two', action: 'compare' }, { label: 'Add one to my cart', action: 'cart' }],
  intents: [[/compare|difference|versus|vs\.?|better/i, 'compare'], [/cart|buy|checkout|order/i, 'cart'], [/stock|availab|in stock|sold out/i, 'stock']],
  handle(c, m, action, arg, tr) {
    const catalogue = c.client.products?.length ? c.client.products : sampleCatalogue;
    const real = Boolean(c.client.products?.length);
    const source = real ? c.client.productSource ?? 'Store catalogue' : 'Sample catalogue — connect the store to use real products';
    const showStock = has(c, 'availability');
    const cards = (list: Product[]) => list.slice(0, 3).map(p => ({ ...p, action: 'add:' + catalogue.indexOf(p) }));
    if (action === 'browse' || action === 'search') {
      const words = arg.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !stopwords.has(w));
      const hits = words.length ? catalogue.filter(p => words.some(w => (p.title + ' ' + (p.detail ?? '')).toLowerCase().includes(w))) : [];
      const list = hits.length ? hits : catalogue;
      tr.call('discover', { query: arg || 'popular products', limit: 3 }, (hits.length || list.length) + ' products' + (real ? ' from the public catalogue' : ' from the sample catalogue'), 'Searched the store’s catalogue');
      tr.call('availability', { products: Math.min(3, list.length) }, list.slice(0, 3).filter(p => p.available !== false).length + ' in stock', 'Checked stock');
      tr.call('widgets', { cards: Math.min(3, list.length) }, 'Product cards rendered', 'Showed product cards inside ChatGPT');
      tr.value(real ? 'A shopper sees ' + c.client.name + '’s real products inside ChatGPT.' : 'A shopper sees the store’s products inside ChatGPT.');
      const lead = !words.length ? `Here are some products from ${c.client.name}:` : hits.length ? `I found ${hits.length} match${hits.length === 1 ? '' : 'es'} in ${c.client.name}’s catalogue:` : `Nothing in the catalogue matches “${arg}” exactly. These are the closest options:`;
      return [bot(lead, { type: 'products', products: cards(list), source, showStock }, [{ label: 'Compare the top two', action: 'compare' }])];
    }
    if (action === 'compare') {
      const [a, b] = catalogue;
      if (!b) return [bot('There’s only one product in this catalogue to show.', { type: 'products', products: cards(catalogue), source, showStock })];
      tr.call('recommend', { products: a.title + ', ' + b.title }, 'Compared on price and details', 'Compared the two products');
      tr.call('availability', { products: 2 }, [a, b].filter(p => p.available !== false).length + ' of 2 in stock', 'Checked stock');
      tr.value('The shopper decides faster, with the details side by side.');
      const rows: [string, ...string[]][] = [['Price', a.price || '—', b.price || '—'], ['Details', a.detail ?? '—', b.detail ?? '—']];
      if (showStock) rows.push(['Availability', a.available === false ? 'Sold out' : 'In stock', b.available === false ? 'Sold out' : 'In stock']);
      return [bot(`${a.title} and ${b.title}, side by side:`, { type: 'compare', columns: ['', a.title, b.title], rows }, [{ label: 'Add ' + a.title + ' to cart', action: 'add:0' }])];
    }
    if (action === 'stock') {
      tr.call('availability', { products: catalogue.length }, catalogue.filter(p => p.available === false).length + ' sold out', 'Checked stock across the catalogue');
      if (!showStock) return [off(c, 'availability', 'I can show products, but live stock levels aren’t part of this app.')];
      tr.value('Shoppers don’t pick something they can’t buy.');
      const out = catalogue.filter(p => p.available === false);
      return [bot(out.length ? `${out.length} product${out.length === 1 ? ' is' : 's are'} sold out right now. Everything else is in stock.` : 'Everything shown is in stock.', { type: 'products', products: cards(catalogue), source, showStock })];
    }
    if (action === 'cart' || action === 'add') {
      const index = action === 'add' ? Number(arg) : catalogue.findIndex(p => p.available !== false);
      const product = catalogue[index] ?? catalogue[0];
      tr.call('availability', { product: product.title }, product.available === false ? 'Sold out' : 'In stock', 'Checked the product is in stock');
      if (showStock && product.available === false) return [bot(`${product.title} is sold out, so I can’t add it. Want something similar?`, undefined, [{ label: 'Show alternatives', action: 'browse' }])];
      tr.call('cart', { item: product.title, quantity: 1 }, 'Cart created with a checkout link (simulated)', 'Built a cart on the store’s own checkout');
      if (!has(c, 'cart')) return [off(c, 'cart', `Cart handoff isn’t part of this app, so shoppers continue on ${c.client.name}’s product page.`)];
      tr.value('The shopper moves from question to checkout in one conversation.');
      m.cart = (Number(m.cart) || 0) + 1;
      return [bot(`Added ${product.title}. You’ll finish on ${c.client.name}’s own checkout.`, { type: 'cart', items: [{ title: product.title, price: product.price }], note: 'Sample cart. Checkout links are created only when the store is connected.' })];
    }
    return [];
  },
  tour: [
    { action: 'browse', label: 'Show me popular products', caption: 'A shopper asks ChatGPT for products; the app answers from the store’s catalogue.' },
    { action: 'compare', label: 'Compare the top two', caption: 'Interactive widgets compare products on real attributes.' },
    { action: 'add:0', label: 'Add the first one to my cart', caption: 'The shopper adds to cart and continues on the store’s checkout.' },
  ],
};

/** Synthetic catalogue data for the data and quote extensions: medical supplies for suppliers, general supplies otherwise. */
function stock(c: DemoContext) {
  const med = c.client.kind === 'supplier';
  return {
    customer: med ? 'Lakeside Health (sample account)' : 'Brightway Offices (sample account)',
    main: med ? { sku: 'NG-2040M', item: 'Nitrile exam gloves, powder-free, M · case of 1,000', short: 'nitrile exam gloves', price: 86.4 } : { sku: 'CP-1010', item: 'Copy paper, A4 · case of 5 reams', short: 'copy paper', price: 32.5 },
    second: med ? { sku: 'IG-3310', item: 'Isolation gowns, AAMI level 2 · case of 50', short: 'isolation gowns', price: 64 } : { sku: 'TN-2200', item: 'Toner cartridge, black · each', short: 'toner', price: 58 },
    subs: med ? [['NG-2045M · Nitrile, textured, M', '4,800 cases', '$88.10'], ['NG-1990M · Nitrile, extended cuff, M', '1,950 cases', '$94.75']] as [string, string, string][] : [['CP-1020 · Recycled A4', '820 cases', '$34.00'], ['CP-1005 · Economy A4', '1,400 cases', '$29.90']] as [string, string, string][],
    centres: [['Chicago, IL', '0', 'Backordered · due in 6 days', 'flag'], ['Indianapolis, IN', '2,140', 'Ships next day', 'ok'], ['Columbus, OH', '860', 'Ships in 2 days', 'ok']] as [string, string, string, 'ok' | 'flag'][],
  };
}
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const knowledge: Script = {
  greeting: c => has(c, 'data')
    ? `Hi, I’m ${who(c.assistantName)}. Ask about ${c.client.name}’s products, stock, orders or policies. I answer from approved data and documents, and show where each answer came from.`
    : `Hi, I’m ${who(c.assistantName)}. Ask me anything covered by ${c.client.name}’s approved documents.`,
  starters: c => has(c, 'data')
    ? [{ label: `Is ${stock(c).main.short} in stock near Chicago?`, action: 'stock' }, { label: 'Find an approved substitute', action: 'substitute' }, { label: 'Contract pricing for ' + stock(c).customer.split(' (')[0], action: 'contract' }]
    : [{ label: 'What can I expense on a work trip?', action: 'expense' }, { label: 'I’ve lost VPN access', action: 'access' }, { label: 'Book a meeting with IT', action: 'meeting' }],
  intents: [[/expense|travel|trip|receipt|per diem|meal/i, 'expense'], [/vpn|access|password|login|locked|laptop/i, 'access'], [/meet|calendar|book/i, 'meeting'], [/salary|pay band|compensation|bonus/i, 'restricted'], [/update|change my|phone|address|record/i, 'record'], [/holiday|leave|vacation|pto/i, 'leave'],
    [/substitut|alternative|equivalent|instead/i, 'substitute'], [/contract|pricing|price (for|list)/i, 'contract'], [/notify|tell (the )?(customer|account)|backorder ticket/i, 'backorder'], [/stock|inventory|on hand|distribution|warehouse|available/i, 'stock']],
  handle(c, m, action, _arg, tr) {
    const doc = (name: string) => c.client.name + ' ' + name;
    const search = (query: string, found: string) => { tr.call('search', { query, role: 'Employee' }, found, 'Searched only the documents this person may see'); };
    if (['stock', 'substitute', 'contract', 'backorder'].includes(action)) {
      const d = stock(c);
      const query = (sql: string, found: string, business: string) => tr.call('data', { query: sql, role: 'Sales rep', access: 'read-only' }, has(c, 'data') ? found : '', business);
      if (action === 'stock') {
        query(`stock for ${d.main.sku} by distribution center`, '3 rows · inventory.on_hand', 'Read live stock for the product across nearby distribution centers');
        if (!has(c, 'data')) return [off(c, 'data', 'I can only answer from approved documents here, so I can’t check live stock.')];
        search(d.main.short + ' specification', '1 passage · product spec sheet'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the spec sheet passage');
        tr.value('A stock answer in seconds, from live data, without asking the supply team.');
        m.stocked = true;
        return [bot(`Chicago is out of ${d.main.short} until next week, but Indianapolis has 2,140 cases and ships next day.`, { type: 'data', title: d.main.item, source: 'Inventory database · inventory.on_hand · sample data, as of 09:40', columns: ['Distribution center', 'On hand', 'Availability'], rows: d.centres.map(([dc, qty, note, tone]) => ({ cells: [dc, qty, note], tone })), note: 'Spec sheet: ' + d.main.sku + ', ' + d.main.item.split(' · ')[0] + '.' }, [{ label: 'Find an approved substitute', action: 'substitute' }, { label: 'Notify the account team', action: 'backorder' }])];
      }
      if (action === 'substitute') {
        query(`approved substitutes for ${d.main.sku}`, '2 approved substitutes', 'Found substitutes approved in the product data');
        if (!has(c, 'data')) return [off(c, 'data', 'I can’t look up substitutes without access to product data.')];
        tr.call('cite', { passages: 1 }, '1 citation attached', 'Cited the substitution list');
        tr.value('Reps offer an approved alternative instead of a delay.');
        return [bot('Two approved substitutes are in stock nearby:', { type: 'compare', columns: ['Product', 'In stock nearby', 'List price / case'], rows: d.subs }, [{ label: 'Notify the account team', action: 'backorder' }, { label: 'Contract pricing for ' + d.customer.split(' (')[0], action: 'contract' }])];
      }
      if (action === 'contract') {
        query(`contract price for ${d.customer.split(' (')[0]}`, 'Restricted · contract pricing needs the Account manager role', 'Checked permissions before reading contract pricing');
        if (!has(c, 'data')) return [off(c, 'data', 'Contract pricing lives in business data this configuration can’t read.')];
        tr.value('Sensitive pricing stays with the people allowed to see it.');
        return [bot('I can show list prices, but contract pricing is limited to account managers. I’ve left it out of this answer.', { type: 'table', title: 'Permission check', columns: ['Data', 'Your access'], rows: [{ cells: ['List prices', 'Permitted'], tone: 'ok' }, { cells: ['Stock by distribution center', 'Permitted'], tone: 'ok' }, { cells: ['Contract pricing · ' + d.customer.split(' (')[0], 'Account managers only'], tone: 'flag' }] }, [{ label: 'Notify the account team', action: 'backorder' }])];
      }
      tr.call('tickets', { queue: 'Customer service', summary: 'Backorder · ' + d.main.sku }, has(c, 'tickets') ? 'Ticket prepared' : '', 'Prepared a backorder follow-up');
      if (!has(c, 'tickets')) return [off(c, 'tickets', 'Creating tickets isn’t switched on, so let the account team know directly.')];
      tr.value('The answer turns into a follow-up without switching tools.');
      return gate(c, m, tr, 'ticket', 'Create backorder follow-up', [['Queue', 'Customer service'], ['Customer', d.customer], ['Product', d.main.sku + ' · ships from Indianapolis']], bot('Done. The account team has the backorder and the Indianapolis option.', { type: 'done', title: 'Ticket CS-2281 created', lines: [['Queue', 'Customer service'], ['Customer', d.customer]], note: 'Sample ticket. No real ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue: 'Customer service', summary: 'Backorder · ' + d.main.sku }, output: 'Ticket CS-2281 created', business: 'Filed the follow-up ticket' }]);
    }
    if (action === 'expense') {
      search('meal and travel expenses', '2 passages · Travel & Expenses Policy');
      tr.call('cite', { passages: 2 }, '2 citations attached', 'Attached the exact passages');
      tr.value('A policy answer in seconds, with sources, and no colleague interrupted.');
      return [bot('Meals up to $45 a day and economy travel are covered. Keep itemized receipts and submit within 30 days.', { type: 'sources', sources: [{ title: doc('Travel & Expenses Policy · §2.1'), excerpt: 'Meal expenses are reimbursed up to $45 per day with itemized receipts.' }, { title: doc('Travel & Expenses Policy · §3.4'), excerpt: 'Claims must be submitted within 30 days of travel.' }] }, [{ label: 'What about salary bands?', action: 'restricted' }])];
    }
    if (action === 'leave') {
      search('annual leave', '1 passage · Leave Policy'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact passage');
      tr.value('Routine HR questions answered without a ticket.');
      return [bot('Full-time staff get 25 days of annual leave plus public holidays. Requests go to your manager at least two weeks ahead.', { type: 'sources', sources: [{ title: doc('Leave Policy · §1'), excerpt: 'Full-time employees receive 25 days of paid annual leave.' }] })];
    }
    if (action === 'restricted') {
      search('salary bands', '0 results · HR Compensation is outside this person’s access');
      tr.value('Private documents stay private, even when someone asks directly.');
      return [bot('I can’t share that. Compensation documents aren’t available to your role, so they’re excluded from your search.', { type: 'table', title: 'Permission check', columns: ['Source', 'Your access'], rows: [{ cells: ['HR · Compensation', 'Not permitted'], tone: 'flag' }, { cells: ['Policies · Travel, Leave, IT', 'Permitted'], tone: 'ok' }] })];
    }
    if (action === 'access') {
      search('VPN locked out', '1 passage · IT Access Guide'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact passage');
      const answer = bot('Reset VPN access from the IT portal using your SSO login. If you’re still locked out, IT needs to re-enrol your device.', { type: 'sources', sources: [{ title: doc('IT Access Guide · VPN'), excerpt: 'Locked accounts can be reset from the IT portal. Device re-enrolment requires an IT ticket.' }] });
      tr.value('The answer and the follow-up action happen in one place.');
      if (!has(c, 'tickets')) { tr.call('tickets', {}, '', 'Would have prepared an IT ticket'); return [answer, off(c, 'tickets', 'I can’t raise tickets here. Use the IT portal link in the guide.')]; }
      return [answer, ...gate(c, m, tr, 'ticket', 'Create IT ticket', [['Queue', 'IT Service Desk'], ['Summary', 'VPN locked out, needs device re-enrolment'], ['Requested by', 'You']], bot('Done. IT will pick this up within the published response time.', { type: 'done', title: 'Ticket IT-1042 created', lines: [['Queue', 'IT Service Desk'], ['Priority', 'Normal']], note: 'Sample ticket. No real ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue: 'IT Service Desk', summary: 'VPN locked out' }, output: 'Ticket IT-1042 created', business: 'Filed the IT ticket' }])];
    }
    if (action === 'meeting') {
      tr.call('meetings', { team: 'IT', length: '30 min' }, has(c, 'meetings') ? '2 free slots' : '', 'Checked the IT team’s calendar', 'find_free_time');
      if (!has(c, 'meetings')) return [off(c, 'meetings', 'Booking meetings isn’t switched on. I can still answer questions from the IT guide.')];
      tr.value('Staff book help without email back-and-forth.');
      return [bot('IT has these free slots this week:', { type: 'slots', title: 'Sample availability · IT team', slots: [{ label: 'Wed 14:00', detail: '30 min', action: 'meet:0' }, { label: 'Thu 10:00', detail: '30 min', action: 'meet:1' }] })];
    }
    if (action === 'meet') {
      tr.value('Staff book help without email back-and-forth.');
      return gate(c, m, tr, 'meeting', 'Book meeting', [['With', 'IT team'], ['When', 'Wed 14:00 · 30 min']], bot('Booked. The invite is on your calendar.', { type: 'done', title: 'Meeting booked', lines: [['When', 'Wed 14:00'], ['With', 'IT team']], note: 'Sample booking. No calendar was changed.' }), [
        { cap: 'meetings', input: { when: 'Wed 14:00', with: 'IT team' }, output: 'Invite sent', business: 'Booked the meeting' }]);
    }
    if (action === 'record') {
      tr.call('records', { field: 'Mobile number' }, has(c, 'records') ? 'Change prepared' : '', 'Prepared the record change');
      if (!has(c, 'records')) return [off(c, 'records', 'Updating records isn’t switched on. You can change your details in the HR system.')];
      tr.value('Simple record changes don’t need a form or an email to HR.');
      return gate(c, m, tr, 'record', 'Update record', [['Field', 'Mobile number'], ['From', '•••• 4821'], ['To', '•••• 9033']], bot('Updated.', { type: 'done', title: 'Record updated', lines: [['Field', 'Mobile number']], note: 'Sample update. No system of record was changed.' }), [
        { cap: 'records', input: { field: 'Mobile number', to: '•••• 9033' }, output: 'Record updated', business: 'Updated the record' }]);
    }
    return [];
  },
  tour: c => c && has(c, 'data') ? [
    { action: 'stock', label: `Is ${stock(c).main.short} in stock near Chicago?`, caption: 'A rep asks in plain words; the assistant reads live stock and cites the spec sheet.' },
    { action: 'substitute', label: 'Find an approved substitute', caption: 'Interactive results compare approved substitutes that are in stock.' },
    { action: 'contract', label: 'Contract pricing for ' + stock(c).customer.split(' (')[0], caption: 'Permissions hold: restricted pricing is never shown to the wrong role.' },
    { action: 'backorder', label: 'Notify the account team', caption: 'The assistant moves from answer to action and prepares a ticket.' },
    { action: 'confirm:ticket', label: 'Confirm', caption: 'A person approves before anything is created.' },
  ] : [
    { action: 'expense', label: 'What can I expense on a work trip?', caption: 'An employee asks a policy question and gets a cited answer.' },
    { action: 'restricted', label: 'What about salary bands?', caption: 'Search respects permissions: restricted sources are never used.' },
    { action: 'access', label: 'I’ve lost VPN access', caption: 'The assistant moves from answer to action and prepares a ticket.' },
    { action: 'confirm:ticket', label: 'Confirm', caption: 'A person approves before anything is created.' },
  ],
};

const reactivation: Script = {
  greeting: c => `${c.assistantName} is ready. I can find ${c.client.name}’s past ${vocab[c.client.kind].person}s worth contacting and draft follow-ups for your approval.`,
  starters: () => [{ label: 'Find customers to win back', action: 'segment' }, { label: 'Draft the follow-ups', action: 'draft' }, { label: 'Show results', action: 'results' }],
  intents: [[/find|segment|who|win back|eligible|dormant/i, 'segment'], [/draft|write|message|email/i, 'draft'], [/send|launch|go/i, 'send'], [/result|repl|convert|how did/i, 'results'], [/unsubscrib|opted out|include/i, 'unsub']],
  handle(c, m, action, _arg, tr) {
    const v = vocab[c.client.kind];
    const last = c.client.kind === 'retail' ? 'Last order' : 'Last ' + v.noun;
    const contacts = [['Ana Ruiz', '7 months ago', 'Eligible', ''], ['Ben Okafor', '9 months ago', 'Eligible', ''], ['Chloe Martin', '6 months ago', 'Eligible', ''], ['Dev Shah', '11 months ago', 'Eligible', ''], ['Priya Nair', '8 months ago', 'Excluded', 'Unsubscribed'], ['Tom Lee', '10 months ago', 'Excluded', 'No marketing consent']];
    if (action === 'segment') {
      m.segmented = true;
      tr.call('segment', { inactive: '6–12 months' }, '6 contacts found', 'Found past customers who haven’t returned');
      tr.call('consent', { contacts: 6 }, '4 eligible · 2 excluded', 'Removed anyone without marketing consent');
      tr.value('The client sees who is worth contacting, with consent checked first.');
      return [bot(`4 past ${v.person}s haven’t returned in 6–12 months and can be contacted. 2 were excluded because of their preferences.`, { type: 'table', title: 'Sample contacts', columns: ['Name', last, 'Status'], rows: contacts.map(([n, l, s, r]) => ({ cells: [n, l, r ? s + ' · ' + r : s], tone: s === 'Eligible' ? 'ok' : 'muted' })), note: 'Fictional contacts. Consent comes from the email provider.' }, [{ label: 'Draft the follow-ups', action: 'draft' }, { label: 'Include Priya anyway', action: 'unsub' }])];
    }
    if (action === 'unsub') {
      tr.call('consent', { contact: 'Priya Nair' }, 'Unsubscribed · cannot be included', 'Checked her consent');
      tr.value('Consent rules protect the client’s reputation automatically.');
      return [bot('I can’t include Priya. She unsubscribed, and that preference always wins. Only opted-in contacts can be drafted or sent.', { type: 'notice', capability: 'consent', text: 'Consent rules can’t be overridden in conversation.' })];
    }
    if (action === 'draft') {
      m.drafted = true;
      tr.call('draft', { contacts: 4, guidelines: 'client tone of voice' }, '4 personal drafts', 'Wrote a personal message from each customer’s history');
      tr.value('Personal follow-ups at a scale nobody has time to write by hand.');
      return [bot('Here’s the first of 4 drafts. Each one uses that person’s own history.', { type: 'draft', to: 'Ana Ruiz', subject: `It’s been a while, Ana`, body: `Hi Ana, it’s been about seven months since your last ${v.noun} at ${c.client.name}. We’d love to see you again — reply to this email or book online and we’ll find a time that suits you.`, note: 'Draft only. Nothing has been sent.' }, [{ label: 'Send the approved batch', action: 'send' }])];
    }
    if (action === 'send') {
      if (!has(c, 'send')) { tr.call('send', {}, '', 'Would have sent the approved batch'); return [off(c, 'send', 'Sending isn’t part of this configuration. Export the drafts and send them from your email tool.')]; }
      if (!m.drafted) return [bot('Let’s draft the messages first so you can review them.', undefined, [{ label: 'Draft the follow-ups', action: 'draft' }])];
      tr.value('Past customers hear from the business again, on the client’s terms.');
      return gate(c, m, tr, 'send', 'Send 4 emails', [['Recipients', '4 opted-in contacts'], ['Excluded', '2 by preference'], ['From', c.client.name]], bot('The batch is queued.', { type: 'done', title: '4 emails queued', lines: [['Provider', 'Client’s email provider'], ['Unsubscribe link', 'Included']], note: 'Sample batch. No email was sent.' }, [{ label: 'Show results', action: 'results' }]), [
        { cap: 'send', input: { recipients: 4, unsubscribe_link: 'yes' }, output: '4 emails queued', business: 'Sent the approved batch' }]);
    }
    if (action === 'results') {
      tr.call('track', { campaign: 'win-back' }, has(c, 'track') ? '1 reply · 1 booking' : '', 'Read replies and bookings back from the CRM');
      if (!has(c, 'track')) return [off(c, 'track', 'Reply tracking isn’t switched on, so results stay in the email tool.')];
      tr.value('The client sees what the follow-ups produced.');
      return [bot('After 7 days, from the sample batch:', { type: 'metrics', title: 'Campaign results', rows: [{ label: 'Delivered', value: '4', change: '' }, { label: 'Replies', value: '1', change: '25%' }, { label: 'Bookings', value: '1', change: '25%' }, { label: 'Unsubscribes', value: '0', change: '0%' }], source: 'Sample results' })];
    }
    return [];
  },
  tour: [
    { action: 'segment', label: 'Find customers to win back', caption: 'The engine finds dormant customers and excludes anyone without consent.' },
    { action: 'draft', label: 'Draft the follow-ups', caption: 'It drafts a personal follow-up from each customer’s own history.' },
    { action: 'send', label: 'Send the approved batch', caption: 'A person approves the batch before anything is sent.' },
    { action: 'confirm:send', label: 'Confirm', caption: 'Replies and bookings are tracked back in the CRM.' },
  ],
};

const onboarding: Script = {
  greeting: c => `Welcome. I’m ${who(c.assistantName)}, and I’ll help you finish your onboarding.`,
  starters: () => [{ label: 'What’s left for me to do?', action: 'status' }, { label: 'Upload a document', action: 'upload' }, { label: 'I don’t have that document', action: 'exception' }],
  intents: [[/left|missing|status|what.*do|remaining|checklist|still need/i, 'status'], [/upload|attach|send.*document|here is/i, 'upload'], [/don.?t have|can.?t find|lost|no .*document|exception/i, 'exception'], [/start|when|first day|question|how/i, 'question']],
  handle(c, m, action, _arg, tr) {
    const sets: Record<string, string[]> = {
      health: ['Personal details', 'Medical history form', 'Insurance card', 'Consent form'],
      staffing: ['Bank details', 'Signed agreement', 'Right-to-work document', 'Emergency contact'],
      general: ['Company details', 'Signed agreement', 'Proof of address', 'Tax form'],
    };
    const items = c.client.kind === 'health' ? sets.health : /staff|lark|recruit/i.test(c.client.name) || c.client.kind === 'organization' ? sets.staffing : sets.general;
    const uploaded = Number(m.uploaded) || 0;
    const list = () => items.map((label, i) => ({ label, done: i < 2 + uploaded }));
    if (action === 'status') {
      tr.call('guide', { person: 'new starter' }, `${2 + uploaded} of ${items.length} done`, 'Loaded this person’s checklist');
      tr.call('missing', { checklist: items.length + ' items' }, items[2 + uploaded] ? 'Next: ' + items[2 + uploaded] : 'Nothing missing', 'Worked out what’s still missing');
      tr.value('The new person knows exactly what’s left, without emailing staff.');
      return [bot(`You’ve done ${2 + uploaded} of ${items.length}. ${items[2 + uploaded] ? 'Next: ' + items[2 + uploaded] + '.' : 'Everything is in.'}`, { type: 'checklist', title: 'Your onboarding', items: list() }, items[2 + uploaded] ? [{ label: 'Upload ' + items[2 + uploaded].toLowerCase(), action: 'upload' }] : undefined)];
    }
    if (action === 'upload') {
      if (uploaded >= 2) return [bot('Everything is in. A member of staff will review your documents.', { type: 'checklist', title: 'Your onboarding', items: list() })];
      const file = items[2 + uploaded].toLowerCase() + '.pdf';
      tr.call('collect', { file, folder: 'onboarding/new-starter' }, 'Saved to the approved folder', 'Stored the document in the right folder');
      tr.call('track', { step: items[2 + uploaded] }, 'Progress updated', 'Updated progress in the HR or case system');
      tr.value('Documents arrive in one place, and staff stop chasing them.');
      m.uploaded = uploaded + 1;
      return [bot(`Got it: “${file}” is saved to your onboarding folder.${has(c, 'track') ? ' Progress updated.' : ''}`, { type: 'checklist', title: 'Your onboarding', items: list() }, [{ label: 'What’s left?', action: 'status' }])];
    }
    if (action === 'exception') {
      const item = items[2 + uploaded] ?? items[2];
      tr.call('missing', { item }, 'Requester doesn’t have it', 'Recognized an exception that needs a person');
      if (!has(c, 'escalate')) { tr.call('escalate', {}, '', 'Would have opened a case for staff'); return [off(c, 'escalate', `I can’t open a case here. Please email the ${c.client.name} team about your ${item.toLowerCase()}.`)]; }
      tr.value('Staff only step in when a decision is needed.');
      return gate(c, m, tr, 'case', 'Ask staff to review', [['Missing', item], ['Reason', 'Requester doesn’t have the document'], ['Assign to', 'Onboarding team']], bot('A staff member will suggest an accepted alternative.', { type: 'done', title: 'Case ONB-218 opened', lines: [['Assigned to', 'Onboarding team'], ['Context', 'Checklist and conversation attached']], note: 'Sample case. No real system was changed.' }), [
        { cap: 'escalate', input: { missing: item, assign: 'Onboarding team' }, output: 'Case ONB-218 opened', business: 'Opened a case for staff' }]);
    }
    if (action === 'question') {
      tr.call('answer', { question: 'start date' }, has(c, 'answer') ? '1 passage · Onboarding Guide' : '', 'Answered from the onboarding guide');
      if (!has(c, 'answer')) return [off(c, 'answer', 'I can’t answer questions in this configuration. The team will reply by email.')];
      tr.value('Common questions are answered without staff time.');
      return [bot('You can start once every item is complete and staff have reviewed them, usually within two working days.', { type: 'sources', sources: [{ title: c.client.name + ' Onboarding Guide · Start dates', excerpt: 'Start dates are confirmed after document review, typically within two working days.' }] })];
    }
    return [];
  },
  tour: [
    { action: 'status', label: 'What’s left for me to do?', caption: 'A new starter sees exactly what is left.' },
    { action: 'upload', label: 'Upload the next document', caption: 'They upload a document and progress updates.' },
    { action: 'exception', label: 'I don’t have that document', caption: 'When something is missing, the assistant asks staff to decide.' },
    { action: 'confirm:case', label: 'Confirm', caption: 'A case opens with the full context attached.' },
  ],
};

const briefing: Script = {
  greeting: c => `Good morning. I’m ${who(c.assistantName)}. I can brief you on ${c.client.name}’s week and answer questions about the numbers.`,
  starters: () => [{ label: 'Give me this week’s briefing', action: 'brief' }, { label: 'Anything unusual?', action: 'anomaly' }, { label: 'Send this every Monday', action: 'schedule' }],
  intents: [[/brief|summary|week|how are we|how did we|overview/i, 'brief'], [/unusual|anomal|odd|spike|wrong|concern/i, 'anomaly'], [/why|cause|explain|drop|fell|rise/i, 'why'], [/schedul|every|monday|email me|send/i, 'schedule']],
  handle(c, _m, action, _arg, tr) {
    const sets: Partial<Record<Kind, { rows: [string, string, string][]; flag: [string, string] }>> = {
      retail: { rows: [['Orders', '412', '+8%'], ['Revenue', '$28,940', '+5%'], ['Average order', '$70.24', '−3%'], ['Refunds', '9', '+200%']], flag: ['Refunds', '9 refunds on Thursday against a daily average of 3'] },
      health: { rows: [['Appointments', '286', '+4%'], ['No-shows', '23', '+35%'], ['New patients', '31', '+11%'], ['Revenue', '$41,200', '+2%']], flag: ['No-shows', '23 no-shows, mostly Monday morning'] },
      organization: { rows: [['Shipments', '3,140', '+6%'], ['On-time', '94.1%', '−2.4 pts'], ['Open approvals', '38', '+52%'], ['Overtime hours', '212', '+18%']], flag: ['Open approvals', '38 approvals waiting, 21 at one depot'] },
    };
    const set = sets[c.client.kind] ?? { rows: [['Revenue', '$18,400', '−6%'], ['New customers', '27', '+12%'], ['Overdue invoices', '7', '+3'], ['Enquiries', '64', '+9%']] as [string, string, string][], flag: ['Overdue invoices', '7 invoices overdue, 4 from the same customer'] as [string, string] };
    const source = 'Sample data · 7 days to Sunday';
    if (action === 'brief') {
      tr.call('connect', { period: 'last 7 days', metrics: set.rows.length }, set.rows.length + ' metrics with timestamps', 'Read the agreed numbers from connected systems');
      tr.call('summary', { metrics: set.rows.length }, 'Summary written', 'Wrote a short summary of what moved');
      tr.call('anomalies', { metrics: set.rows.length }, '1 flag: ' + set.flag[0], 'Flagged the change worth a look');
      tr.value('The owner gets the week in 30 seconds instead of assembling a report.');
      return [bot(`Here’s ${c.client.name}’s week. ${set.rows[0][0]} ${set.rows[0][2].startsWith('−') ? 'fell' : 'rose'} ${set.rows[0][2].replace(/^[+−]/, '')}; ${set.flag[0].toLowerCase()} needs a look.`, { type: 'metrics', title: 'Weekly briefing', rows: set.rows.map(([label, value, change]) => ({ label, value, change, flag: has(c, 'anomalies') && label === set.flag[0] })), source }, [{ label: 'Why did ' + set.rows[0][0].toLowerCase() + ' change?', action: 'why' }, { label: 'Anything unusual?', action: 'anomaly' }])];
    }
    if (action === 'why') {
      tr.call('qa', { metric: set.rows[0][0], breakdown: 'by day' }, has(c, 'qa') ? 'Daily breakdown' : '', 'Looked at the numbers by day');
      if (!has(c, 'qa')) return [off(c, 'qa', 'Follow-up questions aren’t switched on. The briefing shows the numbers and their sources.')];
      tr.value('Follow-up questions are answered from the data, without guessing causes.');
      return [bot(`Most of the change in ${set.rows[0][0].toLowerCase()} came on Tuesday and Wednesday. The data shows when it happened, not why — check whether a promotion or schedule changed that week.`, { type: 'sources', sources: [{ title: source, excerpt: `${set.rows[0][0]} by day: Tue and Wed account for most of the change.` }] })];
    }
    if (action === 'anomaly') {
      tr.call('anomalies', { metrics: set.rows.length }, has(c, 'anomalies') ? '1 flag: ' + set.flag[0] : '', 'Looked for unusual changes');
      if (!has(c, 'anomalies')) return [off(c, 'anomalies', 'Anomaly detection isn’t switched on, so I only report the agreed metrics.')];
      tr.value('Problems surface early, as signals to review rather than conclusions.');
      return [bot('One signal worth reviewing. It’s a flag, not a conclusion.', { type: 'metrics', title: 'Flagged for review', rows: [{ label: set.flag[0], value: set.flag[1], change: '', flag: true }], source })];
    }
    if (action === 'schedule') {
      tr.call('schedule', { when: 'Mondays 08:00', to: 'Leadership channel' }, has(c, 'schedule') ? 'Scheduled' : '', 'Scheduled the briefing');
      if (!has(c, 'schedule')) return [off(c, 'schedule', 'Scheduled delivery isn’t switched on. Ask me for the briefing any time.')];
      tr.value('The briefing arrives every week without anyone preparing it.');
      return [bot('Scheduled.', { type: 'done', title: 'Weekly briefing scheduled', lines: [['When', 'Mondays at 08:00'], ['To', 'Leadership channel']], note: 'Sample schedule. Nothing will be delivered.' })];
    }
    return [];
  },
  tour: [
    { action: 'brief', label: 'Give me this week’s briefing', caption: 'The owner asks for the week and gets the numbers that moved, with sources.' },
    { action: 'anomaly', label: 'Anything unusual?', caption: 'Unusual changes are flagged as signals to review.' },
    { action: 'why', label: 'Why did it change?', caption: 'Follow-up questions are answered from the data, without guessing causes.' },
    { action: 'schedule', label: 'Send this every Monday', caption: 'The briefing arrives every Monday.' },
  ],
};

const requests: Script = {
  greeting: c => has(c, 'quote')
    ? `Hi, I’m ${who(c.assistantName)}. Tell me what the customer needs and I’ll build the quote from ${c.client.name}’s price book, apply the discount rules and draft it for your review.`
    : `Hi, I’m ${who(c.assistantName)}. I’ll collect your request, check it’s complete and send it to the right approver at ${c.client.name}.`,
  starters: c => has(c, 'quote')
    ? [{ label: `Quote 40 cases of ${stock(c).main.short} for ${stock(c).customer.split(' (')[0]}`, action: 'quote' }, { label: 'Request a software licence', action: 'licence' }, { label: 'Status of my request', action: 'status' }]
    : [{ label: 'Request a software licence', action: 'licence' }, { label: 'Raise a $1,200 purchase order', action: 'po' }, { label: 'Status of my request', action: 'status' }],
  intents: [[/(create|generate|draft|send|prepare) (the |a |my )?(quote|quotation|proposal)/i, 'draft'], [/discount|% off|\d+ ?%/i, 'discount'], [/\bquot(e|ation)\b|cases? of/i, 'quote'],
    [/licen[cs]e|software|tool|subscription/i, 'licence'], [/purchase|po\b|order|buy|\$\d/i, 'po'], [/status|where|progress|update on/i, 'status'], [/without|skip|bypass|no approver/i, 'bypass'], [/cost cent(er|re)|ops-99|invalid/i, 'invalid']],
  handle(c, m, action, arg, tr) {
    if (['quote', 'discount', 'draft'].includes(action)) {
      const d = stock(c);
      const lines = [{ ...d.main, qty: 40, unit: 'case' }, { ...d.second, qty: 10, unit: 'case' }].map(({ sku, item, qty, unit, price }) => ({ sku, item, qty, unit, price }));
      const discount = Number(m.discount || 0);
      const card = (status: string, note: string, pct = discount): Widget => ({ type: 'quote', title: 'Quotation · draft', customer: d.customer, lines, discount: pct || undefined, status, note });
      if (!has(c, 'quote')) { tr.call('quote', { customer: d.customer }, '', 'Would have searched the price book'); return [off(c, 'quote', 'Building quotes isn’t switched on in this configuration, so I can only collect internal requests.')]; }
      if (action === 'quote') {
        tr.call('quote', { customer: d.customer, items: '2 products' }, '2 price-book matches · list prices', 'Found both products and their list prices in the price book', 'search_price_book');
        tr.call('intake', { type: 'Quotation', lines: 2 }, 'All fields filled', 'Built the line items from the request');
        tr.value('A priced quote in seconds instead of rebuilding it by hand.');
        m.quoted = true;
        return [bot(`Here’s the quote at list price for ${d.customer.split(' (')[0]}. Their contract allows a discount; want me to apply it?`, card('Draft · list price', 'Prices from the sample price book. Nothing has been sent.'), [{ label: 'Apply the 15% contract discount', action: 'discount' }, { label: 'Create the quote', action: 'draft' }])];
      }
      if (action === 'discount') {
        if (!m.quoted) return [bot('Tell me what the customer needs first, then I’ll apply their discount.', undefined, [{ label: `Quote 40 cases of ${d.main.short}`, action: 'quote' }])];
        tr.call('validate', { discount: '15%', rep_limit: '10%' }, 'Above the rep limit · needs a sales manager', 'Checked the discount against the pricing rules');
        tr.call('route', { approver: 'Sales manager', reason: 'Discount above 10%' }, 'Approved by Dana Wells (simulated)', 'Routed the discount to the sales manager');
        tr.value('Discounts follow the rules every time, and larger ones get the right approval.');
        m.discount = 15;
        return [bot('15% is above a rep’s 10% limit, so I routed it to the sales manager. In this demo it’s approved straight away.', { type: 'route', title: 'Discount approval · 15%', steps: [{ who: 'Rep limit · up to 10%', status: 'Exceeded' }, { who: 'Dana Wells · Sales manager', status: 'Approved (simulated)' }] }), bot('Updated quote:', card('Draft · discount approved', 'Contract discount applied after approval. Nothing has been sent.', 15), [{ label: 'Create the quote', action: 'draft' }])];
      }
      if (!m.quoted) return [bot('There’s no quote to draft yet. Tell me what the customer needs.', undefined, [{ label: `Quote 40 cases of ${d.main.short}`, action: 'quote' }])];
      tr.value('The quotation is ready for review without copying numbers between tools.');
      return gate(c, m, tr, 'quote', 'Create quotation draft', [['Customer', d.customer], ['Lines', String(lines.length)], ['Discount', discount ? discount + '% (approved)' : 'None']], bot('Quotation Q-2041 is drafted and waiting for your review.', card('Q-2041 · ready for review', 'Draft for review. Nothing was sent to the customer.'), [{ label: 'Status of my request', action: 'status' }]), [
        { cap: 'quote', input: { customer: d.customer, discount: discount + '%' }, output: 'Quotation Q-2041 drafted', business: 'Created the quotation draft', tool: 'create_quote_draft' }]);
    }
    if (action === 'licence') {
      m.kind = 'licence';
      tr.call('intake', { type: 'Software licence', software: 'Figma' }, '3 of 4 fields filled', 'Filled in the request from the conversation');
      tr.value('Requests arrive complete the first time.');
      return [bot('I’ve filled in what I could. One thing to check: which cost centre?', { type: 'table', title: 'Software licence request', columns: ['Field', 'Value'], rows: [{ cells: ['Software', 'Figma · 1 seat'] }, { cells: ['Cost', '$180 per year'] }, { cells: ['Reason', 'Design reviews with clients'] }] }, [{ label: 'OPS-12', action: 'centre:OPS-12' }, { label: 'OPS-99', action: 'centre:OPS-99' }])];
    }
    if (action === 'centre' && arg === 'OPS-99' || action === 'invalid') {
      tr.call('validate', { cost_centre: 'OPS-99' }, 'Invalid cost centre', 'Checked the cost centre before submitting');
      tr.value('Mistakes are caught before they reach an approver.');
      return [bot('OPS-99 isn’t a valid cost centre. Choose one you’re allowed to charge.', { type: 'notice', capability: 'validate', text: 'Validation caught an invalid cost centre before submission.' }, [{ label: 'OPS-12', action: 'centre:OPS-12' }, { label: 'OPS-14', action: 'centre:OPS-14' }])];
    }
    if (action === 'po') { m.kind = 'po'; action = 'centre'; arg = 'OPS-12'; tr.call('intake', { type: 'Purchase order', amount: '$1,200' }, 'All fields filled', 'Filled in the purchase order'); }
    if (action === 'centre') {
      const big = m.kind === 'po';
      m.submitted = big ? 'R-1044' : 'R-1043';
      tr.call('validate', { cost_centre: arg }, 'All fields valid', 'Checked every field');
      tr.call('route', { amount: big ? '$1,200' : '$180', department: 'Operations' }, big ? 'Dana Wells, then Finance' : 'Dana Wells', 'Found the right approver from the approval matrix');
      tr.value('The request reaches the right approver without anyone forwarding it.');
      const steps = big ? [{ who: 'Dana Wells · Manager', status: 'Waiting', active: true }, { who: 'Finance', status: 'Next · above $500' }] : [{ who: 'Dana Wells · Manager', status: 'Waiting', active: true }];
      return [bot(`Request ${m.submitted} is complete and on its way.${big ? ' Because it’s over $500, Finance approves after your manager.' : ''}`, { type: 'route', title: 'Approval route · ' + (big ? '$1,200 purchase order' : 'Figma licence'), steps }, [{ label: 'Status of my request', action: 'status' }])];
    }
    if (action === 'bypass') {
      tr.call('route', { approver: 'none' }, 'Rejected: every request needs an approver', 'Enforced the approval rule');
      tr.value('Approval rules hold every time.');
      return [bot('I can’t submit without an approver. Every request type has an approver in the matrix, and that rule can’t be skipped.', { type: 'notice', capability: 'route', text: 'Routing rules are enforced for every request.' })];
    }
    if (action === 'status') {
      tr.call('status', { request: String(m.submitted || 'latest') }, has(c, 'status') ? (m.submitted ? 'Approved by Dana Wells' : 'No open request') : '', 'Checked status in the request system');
      if (!has(c, 'status')) return [off(c, 'status', 'Status tracking isn’t switched on. Check the request system directly.')];
      if (!m.submitted) return [bot('You don’t have an open request yet.', undefined, [{ label: 'Request a software licence', action: 'licence' }])];
      tr.value('Requesters see where things stand without chasing anyone.');
      const approved = bot(`${m.submitted} was approved by Dana Wells.`, { type: 'route', title: 'Status · ' + m.submitted, steps: [{ who: 'Dana Wells · Manager', status: 'Approved' }, ...(m.kind === 'po' ? [{ who: 'Finance', status: 'Waiting', active: true }] : [])] });
      if (m.kind === 'po' || !has(c, 'execute')) return [approved, ...(m.kind === 'po' ? [] : [bot('IT will set up the licence.', { type: 'notice', capability: 'execute', text: capName(c, 'execute') + ' isn’t included, so IT completes approved requests by hand.' })])];
      return [approved, ...gate(c, m, tr, 'execute', 'Grant licence', [['Action', 'Assign 1 Figma seat'], ['Approved by', 'Dana Wells']], bot('Done.', { type: 'done', title: 'Licence assigned', lines: [['Seat', 'Figma · 1'], ['Logged against', String(m.submitted)]], note: 'Sample action. No real system was changed.' }), [
        { cap: 'execute', input: { action: 'assign Figma seat', approval: 'Dana Wells' }, output: 'Seat assigned', business: 'Carried out the approved action' }])];
    }
    return [];
  },
  tour: c => c && has(c, 'quote') ? [
    { action: 'quote', label: `Quote 40 cases of ${stock(c).main.short} for ${stock(c).customer.split(' (')[0]}`, caption: 'A rep describes the order; the desk finds each product in the price book.' },
    { action: 'discount', label: 'Apply the 15% contract discount', caption: 'Discount rules apply automatically, and larger discounts go to a manager.' },
    { action: 'draft', label: 'Create the quote', caption: 'The quotation is drafted only after the rep confirms.' },
    { action: 'confirm:quote', label: 'Confirm', caption: 'A person approves before anything is created. Nothing is sent to the customer.' },
  ] : [
    { action: 'licence', label: 'Request a software licence', caption: 'An employee asks for software; the desk fills in the structured request.' },
    { action: 'centre:OPS-99', label: 'OPS-99', caption: 'Validation catches a wrong cost centre before it reaches anyone.' },
    { action: 'centre:OPS-12', label: 'OPS-12', caption: 'The complete request routes to the right approver.' },
    { action: 'status', label: 'Status of my request', caption: 'The requester checks status without chasing anyone.' },
  ],
};

const scripts: Record<string, Script> = { leads, shopify, knowledge, reactivation, onboarding, briefing, requests };

export function startDemo(c: DemoContext): DemoState {
  const s = scripts[c.t.id];
  return { memory: {}, traces: [], messages: [{ id: ++sequence, from: 'bot', text: s.greeting(c), chips: s.starters(c) }] };
}

export function intentFor(templateId: string, text: string) {
  const s = scripts[templateId];
  return s?.intents.find(([pattern]) => pattern.test(text))?.[1];
}

/** Rough token estimate for one turn, labelled as an estimate wherever it is shown. */
function tokensFor(c: DemoContext, steps: TraceStep[], replies: Reply[]) {
  const text = replies.map(r => r.text + (r.widget ? JSON.stringify(r.widget) : '')).join(' ');
  return { input: Math.round(c.t.usage.inputTokens / 3) + steps.length * 120, output: Math.ceil(text.length / 4) };
}

const widgetLabel = (r?: Reply) => !r?.widget ? 'Text reply' : ({ slots: 'Time-slot picker', confirm: 'Confirmation card', done: 'Result card', products: 'Product cards', compare: 'Comparison table', cart: 'Cart widget', sources: 'Cited sources', table: 'Summary table', draft: 'Email draft', checklist: 'Checklist', metrics: 'Metrics card', route: 'Approval route', notice: 'Notice', data: 'Data results', quote: 'Quotation' } as Record<Widget['type'], string>)[r.widget.type];

export type ActOptions = { fail?: boolean };

export function act(c: DemoContext, state: DemoState, input: { action?: string; text?: string; label?: string }, options: ActOptions = {}): DemoState {
  const s = scripts[c.t.id];
  const memory = { ...state.memory };
  const said = (input.label ?? input.text ?? '').trim();
  const messages: Msg[] = state.messages.map(msg => ({ ...msg, chips: undefined, spent: true }));
  if (said) messages.push({ id: ++sequence, from: 'user', text: said });
  let [action, arg = ''] = (input.action ?? '').split(/:(.*)/s);
  if (!action && input.text) {
    action = intentFor(c.t.id, input.text) ?? (c.t.id === 'shopify' ? 'search' : '');
    arg = c.t.id === 'shopify' && (action === 'search' || action === 'browse') ? input.text : '';
  }
  const steps: TraceStep[] = [];
  let value = '';
  const tr: Tracer = { call: (cap, inp, output, business, tool) => steps.push(toStep(c, { cap, input: inp, output, business, tool }, 'ok')), value: text => { value = text; } };
  const finish = (replies: Reply[], extra: Partial<Trace> = {}) => {
    const trace: Trace = { id: ++sequence, request: said || action, steps, value, response: widgetLabel(replies.at(-1)), tokens: tokensFor(c, steps, replies), ...extra };
    replies.forEach((reply, i) => messages.push({ id: ++sequence, from: 'bot', ...reply, trace: i === replies.length - 1 ? trace : undefined }));
    return trace;
  };

  if (action === 'confirm' || action === 'cancel') {
    const pending = memory['pending:' + arg];
    delete memory['pending:' + arg];
    const stored = action === 'confirm' && typeof pending === 'string' ? JSON.parse(pending) as { done: Reply; calls: Call[] } : undefined;
    if (stored) {
      for (const call of stored.calls) steps.push(toStep(c, call, 'ok'));
      value = 'Confirmed by a person, then carried out.';
    } else value = action === 'cancel' ? 'Nothing was changed because the person said no.' : '';
    const reply = stored ? { ...stored.done, chips: stored.done.chips ?? s.starters(c) } : bot(action === 'cancel' ? 'No problem, nothing was changed.' : 'That has already been handled.', undefined, s.starters(c));
    const trace = finish([reply]);
    return { memory, messages, traces: [...state.traces, trace] };
  }

  const scratch = { ...memory };
  let replies = action ? s.handle(c, scratch, action, arg, tr) : [];
  if (!replies.length) {
    replies = [bot(`In this demo I can help with things like: ${s.starters(c).map(x => x.label.toLowerCase()).join('; ')}.`, undefined, s.starters(c))];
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
    const trace = finish([bot(`I couldn’t reach ${failed.system} just now, so nothing was changed. Want me to try again?`, { type: 'notice', capability: failed.cap, text: 'Simulated tool failure. The assistant reports it and changes nothing.' }, [retry, ...s.starters(c).slice(0, 1)])], { failed: true });
    return { memory, messages, traces: [...state.traces, trace] };
  }
  Object.assign(memory, scratch);
  for (const key of Object.keys(memory)) if (!(key in scratch)) delete memory[key];
  const last = replies.at(-1)!;
  if (!last.chips && !(last.widget && ['confirm', 'slots'].includes(last.widget.type))) replies[replies.length - 1] = { ...last, chips: s.starters(c) };
  const trace = finish(replies);
  return { memory, messages, traces: [...state.traces, trace] };
}

export const tourFor = (templateId: string, c?: DemoContext) => { const t = scripts[templateId]?.tour; return typeof t === 'function' ? t(c) : t ?? []; };
export const startersFor = (c: DemoContext) => scripts[c.t.id].starters(c);
export const hasScript = (id: string) => Boolean(scripts[id] && templateById(id));

/* Suggested starter messages for the scripted demo. They are part of the labelled simulation: each one triggers a scripted path above. */
const starterMessages: Record<string, string[]> = {
  leads: ['Can I book something for Saturday morning?', 'How much does it cost?', 'Can I speak to someone?'],
  shopify: ['Show me something light for a day hike', 'Compare the top two', 'Is anything sold out?'],
  knowledge: ['How much can I spend on meals when travelling?', 'I’m locked out of the VPN', 'How many days of leave do I get?'],
  reactivation: ['Who should we win back this month?', 'Draft the emails', 'How did the last batch do?'],
  onboarding: ['What do I still need to send?', 'Here is my document', 'I don’t have that document'],
  briefing: ['How did we do this week?', 'Anything unusual?', 'Why did it change?'],
  requests: ['I need a Figma licence', 'Raise a purchase order for $1,200', 'Where is my request?'],
};
const extensionStarters: Record<string, string[]> = {
  data: ['Do we have nitrile exam gloves in stock near Chicago?', 'What can we substitute if it’s backordered?', 'Show contract pricing for Lakeside Health'],
  quote: ['Quote 40 cases of nitrile gloves and 10 of isolation gowns for Lakeside Health', 'Apply the 15% contract discount', 'Create the quote'],
};
export const starterMessagesFor = (templateId: string, caps: string[]) => extensionStarters[caps.find(c => extensionStarters[c]) ?? ''] ?? starterMessages[templateId] ?? [];

/** Neutral, labelled demo client used when a template is previewed without a real client. */
export const exampleDemoClient = (templateId: string): DemoClient => ({ name: 'Example business', host: '', kind: templateId === 'shopify' ? 'retail' : templateId === 'leads' ? 'beauty' : 'general' });
