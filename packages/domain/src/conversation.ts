import { templateById, type Template } from './catalogue';
import type { Kind, Product } from './discovery';
import { insuranceFollowups, insuranceReply } from './insurance';

const who = (name: string) => /\bassistant$/i.test(name) ? 'the ' + name : name;

export type Chip = { label: string; action: string };
export type Widget =
  | { type: 'slots'; title: string; slots: { label: string; detail: string; action: string }[]; advisor?: string }
  | { type: 'options'; title: string; note: string; chosen?: string; options: { id: string; art: string; title: string; points: string[]; fit?: string; action: Chip }[]; sources: { title: string; excerpt: string; url?: string; checked?: string }[] }
  | { type: 'policy'; title: string; points: { label: string; detail: string; icon: string; you?: boolean }[]; caveat: string; sources: { title: string; excerpt: string; url?: string; checked?: string }[] }
  | { type: 'confirm'; title: string; lines: [string, string][]; confirm: Chip; cancel: Chip }
  | { type: 'done'; title: string; lines: [string, string][]; note: string }
  | { type: 'products'; products: (Product & { action?: string })[]; source: string; showStock: boolean }
  | { type: 'compare'; columns: string[]; rows: [string, ...string[]][] }
  | { type: 'cart'; items: { title: string; price: string }[]; note: string }
  | { type: 'sources'; sources: { title: string; excerpt: string; url?: string; checked?: string }[] }
  | { type: 'enquiry'; values: Record<string, string> }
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
export type TraceStep = {
  cap: string; name: string; tool: string; kind: 'tool' | 'model' | 'resource'; system?: string; status: StepStatus; input: [string, string][]; output: string; business: string;
  /** Typed arguments and structured result, when the step produced them. */
  args?: Record<string, unknown>; result?: unknown; uri?: string;
};
/** `ms` is the measured time the simulation took in the browser. */
export type Trace = { id: number; request: string; steps: TraceStep[]; value: string; response: string; tokens: { input: number; output: number }; failed?: boolean; ms?: number };
export type Msg = { id: number; from: 'user' | 'bot'; text: string; widget?: Widget; chips?: Chip[]; spent?: boolean; trace?: Trace };
/** `themeColor` is the homepage's declared colour, the only source of the simulated app's branding (clientBrand.ts). */
export type DemoClient = { name: string; host: string; kind: Kind; products?: Product[]; productSource?: string; themeColor?: string; url?: string };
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
  /** Bounded, state-aware reading of free text, tried before the fixed intents: follow-ups, changes, cancellations and out-of-scope requests. */
  follow?: (c: DemoContext, m: Memory, text: string) => [string, string] | undefined;
  /** Free text the fixed intents didn't recognise. */
  otherwise?: (c: DemoContext, m: Memory, text: string) => [string, string] | undefined;
  /** Suggestions that follow the session's state, in place of the opening starters. */
  next?: (c: DemoContext, m: Memory) => Chip[];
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
    output: enabled ? call.output : 'Not included in this configuration', business: call.business, args: call.input, result: call.output,
    ...(call.tool === 'read_guidance' ? { kind: 'resource' as const, uri: String(call.input.uri), system: 'Sample insurer guidance (sandbox)' } : {}),
  };
}

/** Consequential actions wait for confirmation unless the configuration turns approval off. */
function gate(c: DemoContext, m: Memory, tr: Tracer, key: string, title: string, lines: [string, string][], done: Reply, calls: Call[], patch?: Memory): Reply[] {
  if (!c.approval) {
    for (const call of calls) tr.call(call.cap, call.input, call.output, call.business, call.tool);
    Object.assign(m, patch ?? {});
    return [{ ...done, text: done.text + ' It ran straight away because confirmation is switched off.' }];
  }
  for (const call of calls) tr.call(call.cap, call.input, 'Waiting for confirmation', 'Held until a person confirms', call.tool);
  m['pending:' + key] = JSON.stringify({ done, calls, ...(patch ? { patch } : {}) });
  return [bot('Please check this before I go ahead.', { type: 'confirm', title, lines, confirm: { label: 'Confirm', action: 'confirm:' + key }, cancel: { label: 'Not now', action: 'cancel:' + key } })];
}

/** The insurance desk (insurance.ts) reads its own free text; the follow-ups below never run there. */
const desk = (c: DemoContext) => c.client.kind === 'insurance' && ['leads', 'knowledge'].includes(c.t.id);
const ids = (v: unknown) => String(v ?? '').split(',').filter(Boolean).map(Number);
const dayNames: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday', next: 'next week', am: 'the morning', pm: 'the afternoon' };
/** The day or part of day a message asks for, if any. */
function dayIn(q: string) {
  const day = ([[/\bsat(urday)?\b|\bweekend\b/, 'Sat'], [/\bsun(day)?\b/, 'Sun'], [/\bmon(day)?\b/, 'Mon'], [/\btue(s|sday)?\b/, 'Tue'], [/\bwed(nesday)?\b/, 'Wed'], [/\bthu(rs|rsday)?\b/, 'Thu'], [/\bfri(day)?\b/, 'Fri'], [/\bnext week\b/, 'next'], [/\bmorning\b/, 'am'], [/\bafternoon|evening\b/, 'pm']] as [RegExp, string][]).find(([r]) => r.test(q));
  return day?.[1] ?? '';
}
/** Whether a sample slot label such as “Sat 10:30” falls on the asked day. “Next week” is the Monday slot in the sample calendar. */
const onDay = (label: string, day: string) => !day || (day === 'am' ? Number(label.split(' ')[1].split(':')[0]) < 12 : day === 'pm' ? Number(label.split(' ')[1].split(':')[0]) >= 12 : label.startsWith(day === 'next' ? 'Mon' : day));
/** Which of the offered slots a message picks: by time (“10:30”, “1pm”) or position (“the first one”). */
function slotIn(q: string, offered: [number, string][]) {
  const ord = [/\b(first|1st|earliest)\b/, /\b(second|2nd)\b/, /\b(third|3rd)\b/].findIndex(r => r.test(q));
  if (ord >= 0 && offered[ord]) return offered[ord][0];
  if (/\b(last|latest)\b/.test(q) && offered.length) return offered[offered.length - 1][0];
  for (const [i, label] of offered) {
    const time = label.split(' ')[1];
    const [hh, mm] = time.split(':').map(Number);
    const h12 = hh % 12 || 12, suffix = hh < 12 ? 'am' : 'pm';
    if (q.includes(time) || q.includes(time.replace(':', '.')) || new RegExp(`\\b${hh}:${String(mm).padStart(2, '0')}\\b`).test(q) || new RegExp(`\\b${h12}(:${String(mm).padStart(2, '0')})?\\s?${suffix}\\b`).test(q)) return i;
  }
  // A short reply naming a day (“Thursday works”) picks the one offered slot on that day; a plain yes picks a lone offered slot.
  const short = q.trim().split(/\s+/).length <= 3, day = dayIn(q), on = offered.filter(([, l]) => onDay(l, day));
  if (short && day && on.length === 1) return on[0][0];
  if (offered.length === 1 && /^(yes|yep|ok|okay|sure|fine|that works|that one|book it|please)\b/.test(q.trim())) return offered[0][0];
  return undefined;
}

const vocab: Record<Kind, { services: [string, string][]; staff: [string, string]; person: string; noun: string }> = {
  insurance: { services: [['Health insurance consultation', '20 min'], ['Policy renewal call', '15 min'], ['Call back', '10 min']], staff: ['Priya Raman', 'Arjun Mehta'], person: 'customer', noun: 'consultation' },
  supplier: { services: [['Product consultation', '30 min'], ['Account review', '45 min'], ['Call back', '10 min']], staff: ['Alex', 'Jordan'], person: 'customer', noun: 'order' },
  furnishing: { services: [['Business planning appointment', '90 min'], ['Kitchen planning appointment', '90 min'], ['Call back', '10 min']], staff: ['Alex', 'Jordan'], person: 'customer', noun: 'appointment' },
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


/** One field of the lead desk's structured enquiry. The playground renders these; the script below decides what they mean. */
export type EnquiryField = { id: string; label: string; type: 'tiles' | 'chips' | 'multi' | 'stepper' | 'select'; options: { value: string; label: string; detail?: string }[]; value: string; min?: number; max?: number; when?: { field: string; in: string[] } };

/** Advisors for the insurance consultation desk: sample names, routed by who needs cover. */
const advisors = { family: { name: 'Priya Raman', role: 'family health advisor' }, senior: { name: 'Arjun Mehta', role: 'senior citizen plans advisor' } };

/** The questions a visitor answers before the lead desk qualifies them, chosen for the kind of business. */
export function enquiryForm(c: DemoContext): EnquiryField[] {
  if (c.client.kind === 'insurance') return [
    { id: 'cover', label: 'Who needs cover?', type: 'tiles', value: 'family', options: [{ value: 'self', label: 'Myself' }, { value: 'family', label: 'Me and my family' }, { value: 'parents', label: 'My parents' }, { value: 'senior', label: 'A senior citizen' }] },
    { id: 'members', label: 'People to cover', type: 'stepper', value: '4', min: 2, max: 6, options: [], when: { field: 'cover', in: ['family', 'parents'] } },
    { id: 'parents', label: 'Include your parents?', type: 'chips', value: 'no', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes, include them' }], when: { field: 'cover', in: ['family'] } },
    { id: 'sum', label: 'Cover amount', type: 'chips', value: '10 lakh', options: ['5 lakh', '10 lakh', '25 lakh', '1 crore'].map(v => ({ value: v, label: '₹' + v })) },
    { id: 'needs', label: 'What matters most', type: 'multi', value: 'cashless', options: [{ value: 'cashless', label: 'Cashless hospital nearby' }, { value: 'maternity', label: 'Maternity' }, { value: 'existing', label: 'An existing condition' }, { value: 'premium', label: 'Lower premium' }] },
    { id: 'city', label: 'City', type: 'select', value: 'Chennai', options: ['Chennai', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad'].map(v => ({ value: v, label: v })) },
    { id: 'when', label: 'When would you like to talk?', type: 'chips', value: 'week', options: [{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'exploring', label: 'Just exploring' }] },
  ];
  const v = vocab[c.client.kind];
  return [
    { id: 'service', label: 'What can we help with?', type: 'tiles', value: v.services[0][0], options: v.services.map(([s, d]) => ({ value: s, label: s, detail: d })) },
    { id: 'visited', label: `Been with ${c.client.name} before?`, type: 'chips', value: 'new', options: [{ value: 'new', label: 'First time' }, { value: 'returning', label: 'I’ve been before' }] },
    { id: 'when', label: 'When suits you?', type: 'chips', value: 'week', options: [{ value: 'week', label: 'This week' }, { value: 'next', label: 'Next week' }, { value: 'exploring', label: 'Just exploring' }] },
  ];
}
/** Encodes the form's answers as the enquiry action the script understands. */
export const enquiryAction = (values: Record<string, string>) => 'enquiry:' + Object.entries(values).map(([k, v]) => k + '=' + v.replace(/[;=]/g, ' ')).join(';');
const parseEnquiry = (arg: string): Record<string, string> => Object.fromEntries(arg.split(';').map(p => p.split('=')).filter(p => p.length === 2) as [string, string][]);
const optionLabel = (fields: EnquiryField[], id: string, value: string) => value.split(',').filter(Boolean).map(x => fields.find(f => f.id === id)?.options.find(o => o.value === x)?.label ?? x).join(', ');

/** The guided walkthrough for the full-screen experience: the same actions a person would take, in order. */
export function guideFor(c: DemoContext): { action: string; label: string; caption: string }[] {
  if (c.t.id === 'leads') {
    const values = Object.fromEntries(enquiryForm(c).map(f => [f.id, f.value]));
    // The walkthrough plays the template's whole success scenario, not a shortcut to the booking.
    if (c.client.kind === 'insurance') return [
      { action: enquiryAction(values), label: 'Send enquiry', caption: 'The customer says who needs cover, how much and where, in a few taps.' },
      { action: 'ins:compare', label: 'Compare cover types', caption: 'Suitable cover categories, each paraphrasing the cited sample guidance.' },
      { action: 'ins:waiting', label: 'How waiting periods work', caption: 'A follow-up question is answered from the guidance, with its source, never invented.' },
      { action: 'ins:book', label: 'Talk to an advisor', caption: 'The advisor who handles this kind of cover offers free times.' },
      { action: 'slot:0', label: 'Pick the first time', caption: 'The customer picks a time and reviews it before anything is booked.' },
      // The insurance desk always asks the customer to confirm, whatever the agency's approval setting.
      { action: 'confirm:booking', label: 'Confirm', caption: 'Nothing is booked until the customer confirms.' },
    ];
    return [
      { action: 'services', label: 'What do you offer?', caption: 'The visitor asks what’s on offer; the answer comes from the client’s own list.' },
      { action: enquiryAction(values), label: 'Send enquiry', caption: 'The visitor says what they need in a few taps.' },
      { action: 'slot:0', label: 'Pick the first time', caption: 'The assistant offers free times from the advisor’s calendar.' },
      ...(c.approval ? [{ action: 'confirm:booking', label: 'Confirm', caption: 'Nothing is booked until the visitor confirms.' }] : []),
    ];
  }
  if (c.t.id === 'knowledge' && has(c, 'policy')) return [
    { action: 'cover', label: 'Is maternity covered on a family floater plan?', caption: 'An advisor asks in plain words.' },
    { action: 'waiting', label: 'What’s the waiting period for an existing condition?', caption: 'A follow-up on another topic, again with the clause cited.' },
    ...(has(c, 'followup') || has(c, 'tickets') ? [
      { action: 'followup', label: 'Create a follow-up for the customer', caption: 'The answer turns into a follow-up, prepared for approval.' },
      { action: 'confirm:followup', label: 'Confirm', caption: 'A person approves before anything is created.' },
    ] : [{ action: 'plans', label: 'Compare two plans for a family of four', caption: 'Plans side by side, each line from the wording it came from.' }]),
  ];
  return tourFor(c.t.id, c).filter(s => c.approval || !s.action.startsWith('confirm:'));
}

/** The generic desk's confirmed booking, as an index into its sample slots, or undefined when nothing is booked. */
const sampleTimes = ['Sat 10:30', 'Sat 13:00', 'Mon 09:00'];
const bookedSlot = (m: Memory) => typeof m.booked === 'number' && m.booked >= 0 && m.bookingStatus !== 'cancelled' ? m.booked : undefined;

const leads: Script = {
  greeting: c => `Hi, I’m ${who(c.assistantName)}. I can answer questions about ${c.client.name} and get you booked in.`,
  starters: c => [{ label: `Book a ${vocab[c.client.kind].services[0][0].toLowerCase()}`, action: 'book' }, { label: 'What do you offer?', action: 'services' }, { label: 'How much does it cost?', action: 'quote' }],
  intents: [[/book|appointment|schedule|availab|slot|saturday|monday|tomorrow/i, 'book'], [/price|cost|quote|how much|fee/i, 'quote'], [/offer|services?|menu|treatments?|do you do/i, 'services'], [/change|reschedul|cancel|move my/i, 'reschedule'], [/human|person|someone|call me|speak/i, 'human']],
  handle(c, m, action, arg, tr) {
    const v = vocab[c.client.kind];
    const service = String(m.service || v.services[0][0]);
    const form = parseEnquiry(String(m.enquiry ?? ''));
    const insured = c.client.kind === 'insurance';
    const advisor = insured ? (['parents', 'senior'].includes(form.cover) ? advisors.senior : advisors.family) : undefined;
    const slots = advisor ? [['Tue 11:00', advisor.name], ['Tue 16:30', advisor.name], ['Wed 10:00', advisor.name]] : [[sampleTimes[0], v.staff[0]], [sampleTimes[1], v.staff[1]], [sampleTimes[2], v.staff[0]]];
    const live = bookedSlot(m);
    const offer = (lead: string, indices: number[]) => { m.offered = indices.join(','); return bot(lead, { type: 'slots', title: 'Sample availability', slots: indices.map(i => ({ label: slots[i][0], detail: 'with ' + slots[i][1], action: 'slot:' + i })) }); };
    if (action === 'reschedule') action = 'change';
    if (action === 'unsupported') {
      tr.value('Requests outside the assistant’s job get a plain answer and a route to a person.');
      if (arg === 'pay') return [bot(`I can’t take payments here. ${c.client.name}’s team handles that with you directly.`, undefined, [{ label: 'Talk to a person', action: 'human' }])];
      if (arg === 'discount') return [bot(`I can’t offer discounts or set prices; that’s up to ${c.client.name}’s team. I can pass the question to a person.`, undefined, [{ label: 'Talk to a person', action: 'human' }])];
      return [bot(`I can’t give advice here. ${v.staff[0]} can talk it through with you at a ${service.toLowerCase()}.`, undefined, [...(live === undefined ? [{ label: `Book a ${service.toLowerCase()}`, action: 'book' }] : []), { label: 'Talk to a person', action: 'human' }])];
    }
    if (action === 'booking-status') {
      if (live === undefined) return [bot(m.bookingStatus === 'cancelled' ? 'Your booking was cancelled, so nothing is booked right now.' : m['pending:booking'] ? 'Nothing is booked yet: the time you picked is waiting for you to confirm it.' : 'You don’t have a booking in this conversation yet.', undefined, [{ label: `Book a ${service.toLowerCase()}`, action: 'book' }])];
      tr.value('The visitor checks their booking without calling.');
      return [bot(`You’re booked for a ${service.toLowerCase()} on ${slots[live][0]} with ${slots[live][1]}.`)];
    }
    if (action === 'duration' || action === 'compare-services') {
      tr.call('respond', { question: action === 'duration' ? 'How long does it take?' : 'Compare services' }, 'Answered from the service list', 'Answered from information the client approved');
      tr.value('A visitor gets an answer straight away, at any hour.');
      const known = v.services.find(([x]) => x === (arg || service));
      if (action === 'duration' && known) return [bot(`A ${known[0].toLowerCase()} takes ${known[1]}, according to the sample service list.`)];
      return [bot('The sample service list gives each service’s length, and nothing more, so that’s what I can compare:', { type: 'table', title: 'Services', columns: ['Service', 'Length'], rows: v.services.map(([x, d]) => ({ cells: [x, d] })) }, live === undefined ? v.services.map(([x]) => ({ label: 'Book ' + x.toLowerCase(), action: 'book:' + x })) : undefined)];
    }
    if (action === 'cancel-booking') {
      const held = Boolean(m['pending:booking']);
      delete m['pending:booking'];
      if (live === undefined) {
        tr.value('Nothing is booked until the visitor confirms.');
        return [bot(held ? 'No problem. That time wasn’t booked yet, so nothing was changed.' : m.bookingStatus === 'cancelled' ? 'Your booking is already cancelled.' : 'You don’t have a booking in this conversation to cancel.', undefined, [{ label: 'Find a time', action: 'book' }])];
      }
      const [when, w] = slots[live];
      tr.value('Cancelling works like booking: nothing changes until the visitor confirms.');
      return gate(c, m, tr, 'cancel-booking', 'Cancel this booking?', [['Service', service], ['When', when], ['With', w]], bot(`Cancelled. Your ${when} booking with ${w} is off the calendar, and nothing else changed.`, { type: 'done', title: 'Booking cancelled', lines: [['Service', service], ['Was', when + ' with ' + w], ['Status', 'Cancelled']], note: 'Sample cancellation. No real calendar or CRM was changed.' }, [{ label: 'Book another time', action: 'book' }, { label: 'What do you offer?', action: 'services' }]), [
        { cap: 'book', tool: 'cancel_booking', input: { slot: when, with: w }, output: 'Booking cancelled', business: 'Removed the booking from the calendar' }], { bookingStatus: 'cancelled', booked: -1 });
    }
    if (action === 'change') {
      const day = arg || '';
      if (live === undefined) {
        if (m['pending:booking'] && m.visited) { delete m['pending:booking']; m.day = day; action = 'slots'; }
        else return [bot(`You don’t have a booking in this conversation yet, so there’s nothing to change. Want me to find a time${day ? ' for ' + dayNames[day] : ''}?`, undefined, [{ label: 'Find a time', action: day ? 'book-day:' + day : 'book' }])];
      } else {
        const others = slots.map((_, i) => i).filter(i => i !== live);
        const free = others.filter(i => onDay(slots[i][0], day));
        tr.call('book', { service, range: day ? dayNames[day] : 'next 7 days' }, free.length + ' other free slot' + (free.length === 1 ? '' : 's'), 'Checked the booking calendar for other free times', 'find_slots');
        if (!has(c, 'book')) return [off(c, 'book', `I can’t change bookings here, so I’ve noted it for ${v.staff[0]}.`)];
        tr.value('A booking moves without a phone call, and nothing changes until the visitor confirms.');
        return [offer(free.length ? `These times are free${day ? ' for ' + dayNames[day] : ''}. Your ${slots[live][0]} booking stays until you confirm a new one:` : `Nothing else is free for ${dayNames[day]} in the sample calendar, so your ${slots[live][0]} booking stays as it is. These are the other free times:`, free.length ? free : others)];
      }
    }
    if (action === 'book-day') {
      m.day = arg;
      if (m.visited) action = 'slots';
      else {
        const free = slots.filter(([x]) => onDay(x, arg)).length;
        tr.call('qualify', { intent: 'booking', day: dayNames[arg] ?? arg }, 'Asked whether they are new or returning', 'Started the booking with the client’s own qualifying question');
        tr.value('An enquiry turns into a booking conversation without waiting for staff.');
        return [bot(`${free ? `There ${free === 1 ? 'is 1 free time' : 'are ' + free + ' free times'} for ${dayNames[arg]} in the sample calendar.` : `Nothing is free for ${dayNames[arg]} in the sample calendar, but I’ll show you the nearest times.`} First, have you ${c.client.kind === 'health' ? 'been a patient here' : 'been with us'} before?`, undefined, [{ label: 'First time', action: 'visited:new' }, { label: 'I’ve been before', action: 'visited:returning' }])];
      }
    }
    if (action === 'enquiry') {
      const f = parseEnquiry(arg);
      const fields = enquiryForm(c);
      m.enquiry = arg;
      const ready = f.when !== 'exploring';
      const score = ready ? (f.when === 'today' ? 'Hot · call today' : 'Qualified · high') : 'Warm · nurture';
      m.score = score;
      const who = insured ? (['parents', 'senior'].includes(f.cover) ? advisors.senior : advisors.family) : { name: v.staff[0], role: 'team member' };
      const routed = has(c, 'route') || has(c, 'consult');
      const profile: Record<string, string> = insured
        ? { cover: optionLabel(fields, 'cover', f.cover) + (f.members && ['family', 'parents'].includes(f.cover) ? ' · ' + f.members + ' people' : ''), sum: '₹' + f.sum, needs: optionLabel(fields, 'needs', f.needs) || 'None given', city: f.city }
        : { service: f.service, customer: f.visited === 'returning' ? 'Returning' : 'New', timing: optionLabel(fields, 'when', f.when) };
      tr.call('qualify', profile, score, 'Scored the enquiry against the qualifying rules');
      tr.call('route', insured ? { cover: f.cover, city: f.city } : { service: f.service }, routed ? 'Matched ' + who.name + ', ' + who.role : 'Shared inbox', insured ? 'Matched the advisor for this kind of cover' : 'Matched the right person');
      if (insured) m.service = 'Health insurance consultation'; else { m.service = f.service; m.visited = f.visited; }
      const capId = insured && has(c, 'consult') ? 'consult' : 'book';
      tr.call(capId, { advisor: who.name, range: f.when === 'today' ? 'today' : 'next 7 days' }, has(c, capId) ? '3 free slots' : '', insured ? 'Checked the advisor’s calendar for free times' : 'Checked the booking calendar for free times', 'find_slots');
      if (!has(c, capId)) { tr.value('The enquiry still reaches a person, with details captured.'); return [off(c, capId, `Thanks. I’ve passed your details to ${who.name}, who will call you.`)]; }
      tr.value(insured ? 'The advisor starts the call with a complete, qualified enquiry.' : 'An enquiry becomes a booking without waiting for staff.');
      if (!insured) m.offered = slots.map((_, i) => i).join(',');
      const lead = insured ? `Thanks. ${who.name}, our ${who.role}, can take you through cover for ${f.cover === 'self' ? 'you' : f.cover === 'family' ? 'your family' : f.cover === 'parents' ? 'your parents' : 'them'}. These times are free:` : `Thanks. These times are free for a ${String(f.service).toLowerCase()}:`;
      return [bot(lead, { type: 'slots', title: 'Free times · ' + (insured ? who.name : 'sample calendar'), slots: (insured ? [['Tue 11:00', who.name], ['Tue 16:30', who.name], ['Wed 10:00', who.name]] : slots).map(([label, w], i) => ({ label, detail: insured ? '20 min · phone' : 'with ' + w, action: 'slot:' + i })) })];
    }
    // “What do you offer?” is the plain list; only a named service (“do you do house calls?”) is looked up.
    const asked = action === 'services' && arg ? arg.replace(/^.*?\b(?:do|can) you (?:do|offer|provide|have)\b\s*(?:any\s+)?/i, '').replace(/[?.!]+$/, '').trim() : '';
    if (action === 'services' && asked) {
      const words = asked.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3).map(w => w.replace(/s$/, ''));
      const hit = words.length ? v.services.find(([x]) => { const name = x.toLowerCase().split(/[^\p{L}]+/u); return words.every(w => name.includes(w)); }) : undefined;
      tr.call('respond', { question: arg }, hit ? 'Found in the service list' : 'Not in the service list', 'Answered from information the client approved');
      tr.value('Visitors get a straight answer, and nothing is promised that the business doesn’t offer.');
      if (hit) return [bot(`Yes. ${hit[0]} is on ${c.client.name}’s list, and takes ${hit[1]}.`, undefined, live === undefined ? [{ label: 'Book ' + hit[0].toLowerCase(), action: 'book:' + hit[0] }] : undefined)];
      return [bot(`I don’t see ${asked ? '“' + asked + '”' : 'that'} in ${c.client.name}’s sample list of services, so I won’t promise it. This is what’s offered, or a person can answer:`, { type: 'table', title: 'Services', columns: ['Service', 'Length'], rows: v.services.map(([x, d]) => ({ cells: [x, d] })) }, [{ label: 'Talk to a person', action: 'human' }, ...(live === undefined ? [{ label: 'Book ' + v.services[0][0].toLowerCase(), action: 'book:' + v.services[0][0] }] : [])])];
    }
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
      const day = String(m.day ?? '');
      const all = slots.map((_, i) => i), free = all.filter(i => onDay(slots[i][0], day));
      const what = String(m.service || service).toLowerCase();
      return [offer(`${m.visited === 'new' ? 'Welcome! ' : ''}${!day ? `These times are free for a ${what}:` : free.length ? `These times are free for ${dayNames[day]}:` : `Nothing is free for ${dayNames[day]} in the sample calendar. These are the nearest free times for a ${what}:`}`, day && free.length ? free : all)];
    }
    if (action === 'slot' && !insured && live !== undefined) {
      const to = Number(arg) || 0, [when, w] = slots[to];
      if (to === live) return [bot(`That’s already your booking: ${when} with ${w}.`)];
      tr.value('A booking moves without a phone call, and nothing changes until the visitor confirms.');
      const lines: [string, string][] = [['Service', service], ['When', when], ['With', w], ['Changed from', slots[live][0] + ' with ' + slots[live][1]]];
      return gate(c, m, tr, 'booking', 'Move booking?', [['Service', service], ['From', slots[live][0] + ' with ' + slots[live][1]], ['To', when + ' with ' + w]], bot(`Done. You’re now booked for ${when} with ${w}.`, { type: 'done', title: 'Booking confirmed', lines, note: 'Sample change. No real calendar or CRM was changed.' }, [{ label: 'Change my booking', action: 'reschedule' }, { label: 'Cancel my booking', action: 'cancel-booking' }]), [
        { cap: 'book', tool: 'move_booking', input: { from: slots[live][0], to: when, with: w }, output: 'Booking moved', business: 'Moved the booking in the calendar' }], { booked: to, bookingStatus: '', offered: '' });
    }
    if (action === 'slot') {
      const slot = slots[Number(arg) || 0];
      const fields = enquiryForm(c);
      const lines: [string, string][] = insured && form.cover
        ? [['Consultation', slot[0] + ' · 20 min · phone'], ['Advisor', slot[1] + ', ' + advisor!.role], ['Cover', optionLabel(fields, 'cover', form.cover) + (form.members && ['family', 'parents'].includes(form.cover) ? ' · ' + form.members + ' people' : '')], ['Cover amount', '₹' + form.sum], ['Priorities', optionLabel(fields, 'needs', form.needs) || 'None given'], ['City', form.city], ['Lead score', String(m.score ?? 'Qualified · high')]]
        : [['Service', String(m.service || service)], ['When', slot[0]], ['With', slot[1]], ['Customer', m.visited === 'new' ? 'New ' + v.person : 'Returning ' + v.person], ...(m.score ? [['Lead score', String(m.score)] as [string, string]] : [])];
      const after: [string, string][] = [...lines];
      if (has(c, 'route')) after.push(['Routed to', slot[1]]);
      if (has(c, 'crm')) after.push(['CRM', m.visited === 'new' ? 'New contact created' : 'Existing contact updated']);
      tr.value('A booking is captured without anyone picking up the phone.');
      const consult = insured && has(c, 'consult');
      return gate(c, m, tr, 'booking', insured ? 'Book this consultation?' : 'Confirm booking', lines.slice(0, insured ? 3 : lines.length), bot(insured ? `You’re booked: ${slot[1]} will call you ${slot[0]}.` : `You’re booked in for ${slot[0]} with ${slot[1]}.`, { type: 'done', title: insured ? 'Consultation booked' : 'Booking confirmed', lines: after, note: insured ? 'Sample consultation. No real calendar, CRM or advisor was contacted.' : 'Sample booking. No real calendar or CRM was changed.' }, [{ label: 'Change my booking', action: 'reschedule' }, ...(insured ? [] : [{ label: 'Cancel my booking', action: 'cancel-booking' }])]), [
        { cap: consult ? 'consult' : 'book', tool: consult ? 'book_consultation' : 'create_booking', input: { slot: slot[0], with: slot[1] }, output: insured ? 'Consultation booked' : 'Booking created', business: insured ? 'Booked the consultation in the advisor’s calendar' : 'Booked the slot in the calendar' },
        { cap: 'route', input: { service: String(m.service || service) }, output: 'Assigned to ' + slot[1], business: 'Assigned it to the right person' },
        { cap: 'crm', input: { contact: m.visited === 'new' ? 'new' : 'existing' }, output: m.visited === 'new' ? 'Contact created' : 'Contact updated', business: 'Saved the customer in the CRM' },
      ], insured ? undefined : { booked: Number(arg) || 0, bookingStatus: '', offered: '' });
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
    if (action === 'human') {
      tr.call('route', { reason: 'asked for a person' }, 'Assigned to ' + (has(c, 'route') ? v.staff[0] : 'shared inbox'), 'Handed the conversation to a person');
      tr.value('Nothing falls through the cracks: a person picks it up with the full context.');
      return [bot(`I’ve passed this to the front desk at ${c.client.name}. ${v.staff[0]} will reply during opening hours.`, { type: 'done', title: 'Handed to a person', lines: [['Assigned to', has(c, 'route') ? v.staff[0] : 'Shared inbox'], ['Context', 'Full conversation attached']], note: 'Sample handoff. No message was sent.' })];
    }
    return [];
  },
  follow(c, m, text) {
    const q = text.toLowerCase();
    const live = bookedSlot(m);
    if (/\b(cancel|call (it )?off|can[’']?t make it|won[’']?t make it)\b/.test(q)) return ['cancel-booking', ''];
    if (/\b(pay|payment|deposit|card details|invoice)\b/.test(q)) return ['unsupported', 'pay'];
    if (/\b(discount|deal|promo|coupon|voucher)\b/.test(q)) return ['unsupported', 'discount'];
    if (/\b(advice|diagnos\w*|prescri\w*|should i|is it safe)\b/.test(q)) return ['unsupported', 'advice'];
    if (/\b(first time|never been|new (here|customer|client|patient))\b/.test(q)) return ['visited', 'new'];
    if (/\b(been (here |with you )?before|returning|existing (customer|client|patient)|i[’']?ve been)\b/.test(q)) return ['visited', 'returning'];
    const offered = ids(m.offered);
    const v = vocab[c.client.kind];
    const labels: [number, string][] = offered.map(i => [i, sampleTimes[i]]);
    const picked = offered.length ? slotIn(q, labels.filter(([, l]) => Boolean(l))) : undefined;
    if (picked !== undefined) return ['slot', String(picked)];
    const day = dayIn(q);
    if (/\b(change|move|reschedul\w*|push|another (time|day)|different (time|day)|instead|earlier|later)\b/.test(q)) return ['change', day];
    if (day && (live !== undefined || offered.length || /\b(book|come|can i|available|free|appointment|slot|time|open)\b/.test(q))) return [live !== undefined ? 'change' : 'book-day', day];
    if (/\b(when is|what time is|my (booking|appointment)|remind me)\b/.test(q)) return ['booking-status', ''];
    if (/\bhow long\b|\bduration\b|\blength\b/.test(q)) return ['duration', v.services.find(([x]) => q.includes(x.toLowerCase()))?.[0] ?? ''];
    if (/\b(difference|compare|versus|vs\.?|which (one|service) should)\b/.test(q)) return ['compare-services', ''];
    if (/\b(do|can) you (do|offer|provide|have)\b/.test(q) && !v.services.some(([x]) => q.includes(x.toLowerCase()) && /\bbook\b/.test(q))) return ['services', text];
    return undefined;
  },
  next(c, m) {
    if (bookedSlot(m) !== undefined) return [{ label: 'Change my booking', action: 'reschedule' }, { label: 'Cancel my booking', action: 'cancel-booking' }, { label: 'What do you offer?', action: 'services' }];
    if (m.bookingStatus === 'cancelled') return [{ label: 'Book another time', action: 'book' }, { label: 'What do you offer?', action: 'services' }, { label: 'Talk to a person', action: 'human' }];
    return leads.starters(c);
  },
  tour: [
    { action: 'book', label: 'Book an appointment', caption: 'A visitor asks to book outside opening hours.' },
    { action: 'visited:new', label: 'First time', caption: 'The assistant qualifies them with the client’s own question.' },
    { action: 'slot:0', label: 'Sat 10:30', caption: 'It offers free slots from the client’s calendar.' },
    { action: 'confirm:booking', label: 'Confirm', caption: 'The customer confirms; the booking and CRM record are created.' },
  ],
};

const stopwords = new Set(['show', 'find', 'want', 'need', 'looking', 'something', 'with', 'that', 'for', 'the', 'and', 'please', 'have', 'you', 'any', 'some', 'what', 'products', 'product', 'popular', 'can', 'get', 'buy', 'best', 'light']);

const catalogueOf = (c: DemoContext) => c.client.products?.length ? c.client.products : sampleCatalogue;
const priceOf = (p: Product) => { const n = parseFloat(String(p.price ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : undefined; };
const gramsOf = (p: Product) => { const x = /(\d+(?:\.\d+)?)\s*(kg|g)\b/i.exec(p.detail ?? ''); return x ? Number(x[1]) * (x[2].toLowerCase() === 'kg' ? 1000 : 1) : undefined; };
const litresOf = (p: Product) => { const x = /(\d+(?:\.\d+)?)\s*(l|ml)\b/i.exec(p.detail ?? ''); return x ? Number(x[1]) / (x[2].toLowerCase() === 'ml' ? 1000 : 1) : undefined; };
/** Ranking words a shopper uses, the catalogue attribute each one reads, and which end of it wins. */
const fromDetail = (unit: RegExp) => (p: Product) => new RegExp('(\\d+(?:\\.\\d+)?\\s*' + unit.source + ')\\b', 'i').exec(p.detail ?? '')?.[1] ?? '';
const rankings: { words: RegExp; attr: string; of: (p: Product) => number | undefined; low: boolean; say: (p: Product) => string; two: string; many: string }[] = [
  { words: /\b(cheap(er|est)?|less expensive|lower price|affordable)\b/, attr: 'price', of: priceOf, low: true, say: p => p.price, two: 'cheaper', many: 'cheapest' },
  { words: /\b(more expensive|most expensive|pricier|priciest|dearer)\b/, attr: 'price', of: priceOf, low: false, say: p => p.price, two: 'more expensive', many: 'most expensive' },
  { words: /\b(light(er|est)|less heavy)\b/, attr: 'weight', of: gramsOf, low: true, say: fromDetail(/(kg|g)/), two: 'lighter', many: 'lightest' },
  { words: /\b(heav(ier|iest))\b/, attr: 'weight', of: gramsOf, low: false, say: fromDetail(/(kg|g)/), two: 'heavier', many: 'heaviest' },
  { words: /\b(bigg(er|est)|larg(er|est)|more (room|space))\b/, attr: 'capacity', of: litresOf, low: false, say: fromDetail(/(l|ml)/), two: 'bigger', many: 'biggest' },
  { words: /\b(small(er|est)|more compact)\b/, attr: 'capacity', of: litresOf, low: true, say: fromDetail(/(l|ml)/), two: 'smaller', many: 'smallest' },
];
/** The products currently in view: the last comparison or list shown, else the first three in the catalogue. */
const inView = (catalogue: Product[], m: Memory) => ids(m.list).length ? ids(m.list) : catalogue.slice(0, 3).map((_, i) => i);
/** Which product a message means: by name, by position in what's in view, by a ranking word, or “it” for the last one discussed. */
function productIn(catalogue: Product[], m: Memory, q: string, pronoun = true): { index?: number; missing?: string } {
  const said = new Set(q.split(/[^\p{L}\p{N}]+/u));
  const scored = catalogue.map((p, i) => ({ i, n: p.title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => (w.length > 2 || /\d/.test(w)) && !stopwords.has(w) && said.has(w)).length }));
  const best = Math.max(0, ...scored.map(x => x.n));
  const named = scored.filter(x => x.n === best && best > 0);
  if (named.length === 1) return { index: named[0].i };
  const pool = named.length > 1 ? named.map(x => x.i) : inView(catalogue, m);
  const rank = rankings.find(r => r.words.test(q));
  if (rank) {
    if (pool.some(i => rank.of(catalogue[i]) === undefined)) return { missing: rank.attr };
    return { index: pool.reduce((a, b) => (rank.low ? rank.of(catalogue[b])! < rank.of(catalogue[a])! : rank.of(catalogue[b])! > rank.of(catalogue[a])!) ? b : a) };
  }
  const ord = [/\b(first|1st)\b/, /\b(second|2nd)\b/, /\b(third|3rd)\b/].findIndex(r => r.test(q));
  if (ord >= 0 && pool[ord] !== undefined) return { index: pool[ord] };
  if (/\b(last one)\b/.test(q)) return { index: pool[pool.length - 1] };
  if (pronoun && /\b(it|that|this|that one|this one)\b/.test(q) && typeof m.focus === 'number') return { index: m.focus };
  return {};
}

const shopify: Script = {
  greeting: c => `${c.client.name} is connected. Ask about products and I’ll show you what fits.`,
  starters: () => [{ label: 'Show me popular products', action: 'browse' }, { label: 'Compare the top two', action: 'compare' }, { label: 'Add one to my cart', action: 'cart' }],
  intents: [[/compare|difference|versus|vs\.?|better/i, 'compare'], [/cart|buy|checkout|order/i, 'cart'], [/stock|availab|in stock|sold out/i, 'stock']],
  handle(c, m, action, arg, tr) {
    const catalogue = catalogueOf(c);
    const real = Boolean(c.client.products?.length);
    const source = real ? c.client.productSource ?? 'Store catalogue' : 'Sample catalogue — connect the store to use real products';
    const showStock = has(c, 'availability');
    const cards = (list: Product[]) => list.slice(0, 3).map(p => ({ ...p, action: 'add:' + catalogue.indexOf(p) }));
    const inCart = ids(m.cartItems);
    const cartWidget = (items: number[]): Widget => ({ type: 'cart', items: items.map(i => ({ title: catalogue[i].title, price: catalogue[i].price })), note: items.length ? 'Sample cart. Checkout links are created only when the store is connected.' : 'Your cart is empty.' });
    const names = (items: number[]) => items.map(i => catalogue[i].title).join(' and ');
    if (action === 'unsupported' || action === 'gap' || action === 'human') {
      tr.value('Questions the app can’t answer get a plain reply instead of an unrelated product list.');
      const reply = action === 'human' ? `I can’t connect you to someone from here. ${c.client.name}’s own website lists how to reach their team.`
        : action === 'gap' ? `${arg === 'returns' ? 'Returns and refunds' : arg === 'shipping' ? 'Shipping and delivery' : 'Sizes and variants'} aren’t something I can answer: this app reads ${c.client.name}’s product ${arg === 'variants' ? 'titles, prices and details' : 'catalogue'} only, and ${arg === 'variants' ? 'those aren’t listed for these products' : 'that isn’t in it'}. ${arg === 'variants' ? 'The product page on the store will show them.' : c.client.name + '’s own website or their team can tell you.'}`
        : arg === 'discount' ? 'I can’t change prices or apply discounts. The prices shown come straight from the catalogue.'
        : arg === 'pay' ? `I can’t take payment. You pay on ${c.client.name}’s own checkout, not in this chat.`
        : arg === 'quantity' ? `I can’t change quantities in this sample cart. You can on ${c.client.name}’s checkout.`
        : `I can’t see orders or deliveries: this app reads products and builds carts only. ${c.client.name}’s team can help with an existing order.`;
      return [bot(reply)];
    }
    if (action === 'view-cart') {
      if (!inCart.length) return [bot('Your cart is empty.', undefined, [{ label: 'Show me popular products', action: 'browse' }])];
      tr.value('The shopper sees what they’re about to buy.');
      return [bot(`Your cart has ${names(inCart)}. You’ll finish on ${c.client.name}’s own checkout.`, cartWidget(inCart))];
    }
    if (action === 'remove' || action === 'swap') {
      const [target, named] = arg === '' ? [undefined, undefined] : arg.split(',').map(Number) as [number, number | undefined];
      if (!inCart.length) {
        if (action === 'swap' && target !== undefined) { m.focus = target; return [bot(`Your cart is empty, so there’s nothing to swap. Want to add ${catalogue[target].title}?`, undefined, [{ label: 'Add ' + catalogue[target].title + ' to cart', action: 'add:' + target }])]; }
        return [bot('Your cart is empty, so there’s nothing to ' + (action === 'swap' ? 'swap' : 'remove') + '.', undefined, [{ label: 'Show me popular products', action: 'browse' }])];
      }
      const old = action === 'remove' && target !== undefined ? target : named !== undefined ? named : typeof m.focus === 'number' && inCart.includes(m.focus) && m.focus !== target ? m.focus : inCart[inCart.length - 1];
      if (!inCart.includes(old)) return [bot(`${catalogue[old].title} isn’t in your cart. It has ${names(inCart)}.`, cartWidget(inCart))];
      if (action === 'swap' && (target === undefined || target === old)) return [bot(`Which product should replace ${catalogue[old].title}?`, { type: 'products', products: catalogue.map((p, i) => ({ ...p, action: 'swap:' + i })).filter((_, i) => i !== old).slice(0, 3), source, showStock })];
      if (action === 'swap' && showStock && catalogue[target!].available === false) return [bot(`${catalogue[target!].title} is sold out, so I’ve left ${catalogue[old].title} in your cart.`, cartWidget(inCart))];
      if (!has(c, 'cart')) return [off(c, 'cart', `Cart handoff isn’t part of this app, so shoppers continue on ${c.client.name}’s product page.`)];
      const rest = inCart.filter(i => i !== old).concat(action === 'swap' && !inCart.includes(target!) ? [target!] : []);
      tr.call('cart', action === 'swap' ? { remove: catalogue[old].title, add: catalogue[target!].title } : { remove: catalogue[old].title }, 'Cart updated (simulated)', action === 'swap' ? 'Swapped the item in the cart' : 'Removed the item from the cart', 'update_cart');
      tr.value('The shopper changes their mind without starting again.');
      m.cartItems = rest.join(','); m.cart = rest.length;
      if (action === 'swap') m.focus = target!;
      return [bot(action === 'swap' ? `Swapped ${catalogue[old].title} for ${catalogue[target!].title}.` : rest.length ? `Removed ${catalogue[old].title}. Your cart has ${names(rest)}.` : `Removed ${catalogue[old].title}. Your cart is empty.`, cartWidget(rest))];
    }
    if (action === 'which') {
      const { index, missing } = productIn(catalogue, m, arg.toLowerCase(), false);
      const pool = inView(catalogue, m);
      if (missing) return [bot(`The catalogue doesn’t list ${missing} for all of these, so I can’t say which one wins on that.`)];
      if (index === undefined) return [];
      const rank = rankings.find(r => r.words.test(arg.toLowerCase()))!;
      tr.call('recommend', { products: pool.map(i => catalogue[i].title).join(', '), by: rank.attr }, catalogue[index].title, 'Compared the products on one attribute');
      tr.value('The shopper gets a straight answer from the catalogue’s own details.');
      m.focus = index;
      return [bot(`${catalogue[index].title} is the ${pool.length === 2 ? rank.two + ' of the two' : rank.many + ' of these'}, at ${rank.say(catalogue[index])}.`, undefined, inCart.includes(index) ? undefined : [{ label: 'Add ' + catalogue[index].title + ' to cart', action: 'add:' + index }])];
    }
    if (action === 'detail') {
      const p = catalogue[Number(arg)];
      if (!p) return [];
      m.focus = Number(arg);
      tr.call('discover', { product: p.title }, '1 product', 'Looked the product up in the catalogue');
      tr.value('Shoppers get the details without opening another page.');
      return [bot(`${p.title}: ${p.price}${p.detail ? ' · ' + p.detail : ''}.${p.detail ? '' : ' The catalogue doesn’t list more detail than that.'}`, { type: 'products', products: cards([p]), source, showStock })];
    }
    if (action === 'browse' || action === 'search') {
      const words = arg.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !stopwords.has(w));
      const hits = words.length ? catalogue.filter(p => words.some(w => (p.title + ' ' + (p.detail ?? '')).toLowerCase().includes(w))) : [];
      const list = hits.length ? hits : catalogue;
      m.list = list.slice(0, 3).map(p => catalogue.indexOf(p)).join(',');
      if (hits.length === 1) m.focus = catalogue.indexOf(hits[0]);
      tr.call('discover', { query: arg || 'popular products', limit: 3 }, (hits.length || list.length) + ' products' + (real ? ' from the public catalogue' : ' from the sample catalogue'), 'Searched the store’s catalogue');
      tr.call('availability', { products: Math.min(3, list.length) }, list.slice(0, 3).filter(p => p.available !== false).length + ' in stock', 'Checked stock');
      tr.call('widgets', { cards: Math.min(3, list.length) }, 'Product cards rendered', 'Showed product cards inside ChatGPT');
      tr.value(real ? 'A shopper sees ' + c.client.name + '’s real products inside ChatGPT.' : 'A shopper sees the store’s products inside ChatGPT.');
      const lead = !words.length ? `Here are some products from ${c.client.name}:` : hits.length ? `I found ${hits.length} match${hits.length === 1 ? '' : 'es'} in ${c.client.name}’s catalogue:` : `Nothing in the catalogue matches “${arg}” exactly. These are the closest options:`;
      return [bot(lead, { type: 'products', products: cards(list), source, showStock }, [{ label: 'Compare the top two', action: 'compare' }])];
    }
    if (action === 'compare') {
      const q = arg.toLowerCase(), said = new Set(q.split(/[^\p{L}\p{N}]+/u));
      const named = catalogue.map((p, i) => i).filter(i => catalogue[i].title.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => (w.length > 2 || /\d/.test(w)) && !stopwords.has(w) && !/^(daypack|pack)$/.test(w) && said.has(w)));
      const view = inView(catalogue, m);
      const pair = named.length >= 2 ? named.slice(0, 2) : named.length === 1 ? [named[0], view.find(i => i !== named[0]) ?? catalogue.findIndex((_, i) => i !== named[0])] : view.length >= 2 ? view.slice(0, 2) : [0, 1];
      const [a, b] = pair.map(i => catalogue[i]);
      if (!b) return [bot('There’s only one product in this catalogue to show.', { type: 'products', products: cards(catalogue), source, showStock })];
      m.list = pair.join(','); m.compared = true;
      tr.call('recommend', { products: a.title + ', ' + b.title }, 'Compared on price and details', 'Compared the two products');
      tr.call('availability', { products: 2 }, [a, b].filter(p => p.available !== false).length + ' of 2 in stock', 'Checked stock');
      tr.value('The shopper decides faster, with the details side by side.');
      const rows: [string, ...string[]][] = [['Price', a.price || '—', b.price || '—'], ['Details', a.detail ?? '—', b.detail ?? '—']];
      if (showStock) rows.push(['Availability', a.available === false ? 'Sold out' : 'In stock', b.available === false ? 'Sold out' : 'In stock']);
      return [bot(`${a.title} and ${b.title}, side by side:`, { type: 'compare', columns: ['', a.title, b.title], rows }, pair.filter(i => !inCart.includes(i)).map(i => ({ label: 'Add ' + catalogue[i].title + ' to cart', action: 'add:' + i })))];
    }
    if (action === 'stock' && arg !== '' && catalogue[Number(arg)]) {
      const p = catalogue[Number(arg)];
      tr.call('availability', { product: p.title }, p.available === false ? 'Sold out' : 'In stock', 'Checked stock for the product');
      if (!showStock) return [off(c, 'availability', 'I can show products, but live stock levels aren’t part of this app.')];
      tr.value('Shoppers don’t pick something they can’t buy.');
      m.focus = Number(arg);
      return [bot(p.available === false ? `${p.title} is sold out right now.` : `Yes, ${p.title} is in stock.`, undefined, p.available === false ? [{ label: 'Show alternatives', action: 'browse' }] : inCart.includes(Number(arg)) ? undefined : [{ label: 'Add ' + p.title + ' to cart', action: 'add:' + arg }])];
    }
    if (action === 'stock') {
      tr.call('availability', { products: catalogue.length }, catalogue.filter(p => p.available === false).length + ' sold out', 'Checked stock across the catalogue');
      if (!showStock) return [off(c, 'availability', 'I can show products, but live stock levels aren’t part of this app.')];
      tr.value('Shoppers don’t pick something they can’t buy.');
      const out = catalogue.filter(p => p.available === false);
      return [bot(out.length ? `${out.length} product${out.length === 1 ? ' is' : 's are'} sold out right now. Everything else is in stock.` : 'Everything shown is in stock.', { type: 'products', products: cards(catalogue), source, showStock })];
    }
    if (action === 'cart' || action === 'add') {
      const index = action === 'add' ? Number(arg) : catalogue.findIndex((p, i) => p.available !== false && !inCart.includes(i));
      const product = catalogue[index] ?? catalogue[0];
      m.focus = catalogue.indexOf(product);
      tr.call('availability', { product: product.title }, product.available === false ? 'Sold out' : 'In stock', 'Checked the product is in stock');
      if (showStock && product.available === false) return [bot(`${product.title} is sold out, so I can’t add it. Want something similar?`, undefined, [{ label: 'Show alternatives', action: 'browse' }])];
      tr.call('cart', { item: product.title, quantity: 1 }, 'Cart created with a checkout link (simulated)', 'Built a cart on the store’s own checkout');
      if (!has(c, 'cart')) return [off(c, 'cart', `Cart handoff isn’t part of this app, so shoppers continue on ${c.client.name}’s product page.`)];
      const at = catalogue.indexOf(product);
      m.focus = at;
      if (inCart.includes(at)) return [bot(`${product.title} is already in your cart. Quantities are set on ${c.client.name}’s checkout.`, cartWidget(inCart))];
      tr.value('The shopper moves from question to checkout in one conversation.');
      const items = [...inCart, at];
      m.cartItems = items.join(','); m.cart = items.length;
      return [bot(`Added ${product.title}. ${items.length > 1 ? `Your cart has ${names(items)}. ` : ''}You’ll finish on ${c.client.name}’s own checkout.`, cartWidget(items))];
    }
    return [];
  },
  follow(c, m, text) {
    const q = text.toLowerCase();
    const catalogue = catalogueOf(c);
    const which = (pronoun = true) => { const i = productIn(catalogue, m, q, pronoun).index; return i === undefined ? '' : String(i); };
    if (/\b(talk|speak|chat) to (a |an )?(someone|somebody|person|human|staff|agent)\b|\b(real person|customer service|support team)\b/.test(q)) return ['human', ''];
    if (/\b(order status|track|tracking|where is my order|my order|cancel (my |the )?order|delivered yet)\b/.test(q)) return ['unsupported', 'orders'];
    if (/\b(discount|coupon|promo|voucher|price match)\b/.test(q)) return ['unsupported', 'discount'];
    if (/\b(pay|payment|paypal|apple pay|klarna|instal?ments?|credit card)\b/.test(q)) return ['unsupported', 'pay'];
    if (/\b(quantity|quantities|two of|three of|[2-9] of (them|it|those|these)|another one|make it (two|three|[2-9]))\b/.test(q)) return ['unsupported', 'quantity'];
    if (/\b(swap|switch|replace|instead|change it)\b/.test(q)) {
      // “Swap the Trail for the bottle”: the product after for/with/to is the new one, the one before it the old one.
      const [before, after] = q.split(/\b(?:for|with|to)\b(.*)/s);
      const fresh = after ? productIn(catalogue, m, after, false).index : productIn(catalogue, m, q, false).index;
      const old = after ? productIn(catalogue, m, before, false).index : undefined;
      return ['swap', fresh === undefined ? '' : String(fresh) + (old === undefined || old === fresh ? '' : ',' + old)];
    }
    if (/\b(remove|delete|take (it|that|this|them|the .+) out|drop|cancel|don[’']?t want)\b/.test(q)) return ['remove', which()];
    if (/\b(returns?|refunds?|exchanges?|warrant(y|ies)|guarantee)\b/.test(q)) return ['gap', 'returns'];
    if (/\b(ship|ships|shipping|deliver|delivery|postage|courier|arrive)\b/.test(q)) return ['gap', 'shipping'];
    if (/\b(sizes?|colou?rs?|variants?)\b/.test(q)) return ['gap', 'variants'];
    if (/\b(add|put|buy|i[’']?ll take|get me)\b/.test(q)) { const i = which(); return i !== '' ? ['add', i] : ['cart', '']; }
    if (/\b(cart|basket|checkout|check out)\b/.test(q)) return ['view-cart', ''];
    if (/\b(compare|difference|versus|vs\.?)\b/.test(q)) return ['compare', text];
    if (rankings.some(r => r.words.test(q)) && /\b(which|what|is|one)\b/.test(q)) return ['which', text];
    if (/\b(in stock|available|availability|sold out)\b/.test(q)) return ['stock', which()];
    if (/\b(tell me (more )?about|more about|details|how (heavy|big)|what[’']?s the)\b/.test(q)) { const i = which(); if (i !== '') return ['detail', i]; }
    return undefined;
  },
  next(c, m) {
    const catalogue = catalogueOf(c), inCart = ids(m.cartItems);
    if (!inCart.length) return shopify.starters(c);
    const last = inCart[inCart.length - 1];
    return [{ label: 'What’s in my cart?', action: 'view-cart' }, { label: 'Remove ' + catalogue[last].title, action: 'remove:' + last }, m.compared ? { label: 'Show me popular products', action: 'browse' } : { label: 'Compare the top two', action: 'compare' }];
  },
  tour: [
    { action: 'browse', label: 'Show me popular products', caption: 'A shopper asks ChatGPT for products; the app answers from the store’s catalogue.' },
    { action: 'compare', label: 'Compare the top two', caption: 'Interactive widgets compare products on real attributes.' },
    { action: 'detail:0', label: 'Tell me more about the first one', caption: 'Product questions are answered from the catalogue, without guessing.' },
    { action: 'add:0', label: 'Add the first one to my cart', caption: 'The shopper adds to cart and continues on the store’s checkout.' },
  ],
};

/** Synthetic catalogue data for the data and quote extensions: medical supplies for suppliers, general supplies otherwise. */
export function stock(c: { client: DemoClient }) {
  const med = c.client.kind === 'supplier';
  if (c.client.kind === 'furnishing') return {
    customer: 'Lumen Analytics (sample business customer)', near: 'Brooklyn', qty: '24', unitWord: 'units', place: 'Location',
    main: { sku: 'DSK-1680', item: 'Sit/stand desk, 63×31" · white', short: 'sit/stand desks', price: 389 },
    second: { sku: 'CHR-2240', item: 'Task chair with armrests · black', short: 'task chairs', price: 179 },
    subs: [['DSK-1600 · Fixed-height desk, 63×31"', '340 units', '$219.00'], ['DSK-1440 · Sit/stand desk, 55×28"', '128 units', '$349.00']] as [string, string, string][],
    centres: [['Brooklyn, NY', '0', 'Out of stock · due in 6 days', 'flag'], ['Paramus, NJ', '64', 'Available for delivery', 'ok'], ['Elizabeth, NJ', '22', 'Available in 2 days', 'ok']] as [string, string, string, 'ok' | 'flag'][],
  };
  return {
    near: 'Chicago', qty: '40 cases of', unitWord: 'cases', place: 'Distribution center',
    customer: med ? 'Lakeside Health (sample account)' : 'Brightway Offices (sample account)',
    main: med ? { sku: 'NG-2040M', item: 'Nitrile exam gloves, powder-free, M · case of 1,000', short: 'nitrile exam gloves', price: 86.4 } : { sku: 'CP-1010', item: 'Copy paper, A4 · case of 5 reams', short: 'copy paper', price: 32.5 },
    second: med ? { sku: 'IG-3310', item: 'Isolation gowns, AAMI level 2 · case of 50', short: 'isolation gowns', price: 64 } : { sku: 'TN-2200', item: 'Toner cartridge, black · each', short: 'toner', price: 58 },
    subs: med ? [['NG-2045M · Nitrile, textured, M', '4,800 cases', '$88.10'], ['NG-1990M · Nitrile, extended cuff, M', '1,950 cases', '$94.75']] as [string, string, string][] : [['CP-1020 · Recycled A4', '820 cases', '$34.00'], ['CP-1005 · Economy A4', '1,400 cases', '$29.90']] as [string, string, string][],
    centres: [['Chicago, IL', '0', 'Backordered · due in 6 days', 'flag'], ['Indianapolis, IN', '2,140', 'Ships next day', 'ok'], ['Columbus, OH', '860', 'Ships in 2 days', 'ok']] as [string, string, string, 'ok' | 'flag'][],
  };
}
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Tickets the knowledge assistant created in this session, newest last. Only confirmed tickets are recorded. */
type Ticket = { id: string; queue: string; summary: string; priority: string; status: 'open' | 'cancelled' };
const ticketsOf = (m: Memory): Ticket[] => typeof m.tickets === 'string' ? JSON.parse(m.tickets) : [];
const openTicket = (m: Memory) => ticketsOf(m).filter(x => x.status === 'open').at(-1);
const nextTicket = (m: Memory, prefix: string, base: number) => prefix + '-' + (base + ticketsOf(m).filter(x => x.id.startsWith(prefix + '-')).length);
const withTicket = (m: Memory, ticket: Ticket) => ({ tickets: JSON.stringify([...ticketsOf(m).filter(x => x.id !== ticket.id), ticket]) });
const itTimes = ['Wed 14:00', 'Thu 10:00'];
const meetingOf = (m: Memory) => m.meetingStatus === 'booked' ? String(m.meeting) : undefined;
/** Documents the general desk answers from. Every figure in a reply comes from one of these sample passages. */
const general = (c: DemoContext) => !has(c, 'policy') && !has(c, 'data');

const knowledge: Script = {
  greeting: c => has(c, 'policy')
    ? `Hi, I’m ${who(c.assistantName)}. Ask about plans, cover, waiting periods or exclusions. I answer from the approved policy wordings and cite the clause.`
    : has(c, 'data')
    ? `Hi, I’m ${who(c.assistantName)}. Ask about ${c.client.name}’s products, stock, orders or policies. I answer from approved data and documents, and show where each answer came from.`
    : `Hi, I’m ${who(c.assistantName)}. Ask me anything covered by ${c.client.name}’s approved documents.`,
  starters: c => has(c, 'policy')
    ? [{ label: 'Is maternity covered on a family floater plan?', action: 'cover' }, { label: 'What’s the waiting period for an existing condition?', action: 'waiting' }, { label: 'Compare two plans for a family of four', action: 'plans' }]
    : has(c, 'data')
    ? [{ label: `Do we have ${stock(c).main.short} in stock near ${stock(c).near}?`, action: 'stock' }, { label: 'Find an approved substitute', action: 'substitute' }, { label: 'Contract pricing for ' + stock(c).customer.split(' (')[0], action: 'contract' }]
    : [{ label: 'What can I expense on a work trip?', action: 'expense' }, { label: 'I’ve lost VPN access', action: 'access' }, { label: 'Book a meeting with IT', action: 'meeting' }],
  intents: [[/maternity|pregnan|newborn/i, 'cover'], [/waiting period|pre-?existing|existing (condition|illness)/i, 'waiting'], [/compare.*plans?|plans? .*compar/i, 'plans'], [/follow[- ]?up|call ?back/i, 'followup'], [/expense|travel|trip|receipt|per diem|meal/i, 'expense'], [/vpn|access|password|login|locked|laptop/i, 'access'], [/meet|calendar|book/i, 'meeting'], [/salary|pay band|compensation|bonus/i, 'restricted'], [/update|change my|phone|address|record/i, 'record'], [/holiday|leave|vacation|pto/i, 'leave'],
    [/substitut|alternative|equivalent|instead/i, 'substitute'], [/contract|pricing|price (for|list)/i, 'contract'], [/notify|tell (the )?(customer|account)|backorder ticket/i, 'backorder'], [/stock|inventory|on hand|distribution|warehouse|available/i, 'stock']],
  handle(c, m, action, arg, tr) {
    const doc = (name: string) => c.client.name + ' ' + name;
    const search = (query: string, found: string) => { tr.call('search', { query, role: 'Employee' }, found, 'Searched only the documents this person may see'); };
    if (['cover', 'waiting', 'plans', 'followup'].includes(action)) {
      if (!has(c, 'policy')) return [];
      const wording = 'Sample policy wording';
      const searchPolicy = (query: string, found: string) => tr.call('policy', { query, role: 'Advisor' }, found, 'Searched the approved policy wordings');
      if (action === 'cover') {
        searchPolicy('maternity cover, family floater', '2 clauses · sample family floater wording');
        tr.call('cite', { passages: 2 }, '2 citations attached', 'Attached the exact clauses');
        tr.value('The advisor answers while the customer is still on the line, with the clause to hand.');
        m.asked = 'maternity';
        return [bot('Yes, after a waiting period. On the sample family floater wording, maternity is covered after 24 months of continuous cover, up to the limit in the policy schedule.', { type: 'sources', sources: [{ title: wording + ' · §4.2 Maternity', excerpt: 'Maternity expenses are payable after 24 months of continuous cover, up to the limit shown in the policy schedule.' }, { title: wording + ' · §6.1 Exclusions', excerpt: 'Expenses for a pregnancy that began before cover started are excluded.' }] }, [{ label: 'Create a follow-up for the customer', action: 'followup' }, { label: 'Compare two plans for a family of four', action: 'plans' }])];
      }
      if (action === 'waiting') {
        searchPolicy('waiting period, existing condition', '1 clause · sample family floater wording');
        tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact clause');
        tr.value('Consistent answers on cover, whoever takes the call.');
        m.asked = 'existing condition';
        return [bot('On the sample wording, an existing condition is covered after 36 months of continuous cover. It must be declared on the proposal form.', { type: 'sources', sources: [{ title: wording + ' · §3.1 Waiting periods', excerpt: 'Pre-existing diseases declared in the proposal are covered after 36 months of continuous coverage.' }] }, [{ label: 'Create a follow-up for the customer', action: 'followup' }])];
      }
      if (action === 'plans') {
        searchPolicy('family of four, compare plans', '2 sample plan wordings');
        tr.call('cite', { passages: 2 }, '2 citations attached', 'Cited both wordings');
        tr.value('The advisor compares cover side by side instead of opening two documents.');
        return [bot('Two sample plans for a family of four, side by side:', { type: 'compare', columns: ['', 'Sample Plan A · family floater', 'Sample Plan B · comprehensive'], rows: [['Cover options', '₹5 lakh – ₹25 lakh', '₹5 lakh – ₹1 crore'], ['Maternity', 'After 24 months', 'After 36 months'], ['Existing conditions', 'After 36 months', 'After 24 months'], ['Cashless network', 'Network hospitals', 'Network hospitals']] }, [{ label: 'Create a follow-up for the customer', action: 'followup' }])];
      }
      tr.call('tickets', { queue: 'Policy service', summary: 'Customer asked about ' + String(m.asked ?? 'cover') }, has(c, 'tickets') ? 'Follow-up prepared' : '', 'Prepared the follow-up for the customer');
      if (!has(c, 'tickets')) return [off(c, 'tickets', 'Creating follow-ups isn’t switched on, so note it in the CRM directly.')];
      tr.value('The answer turns into a follow-up without switching tools.');
      return gate(c, m, tr, 'followup', 'Create follow-up', [['Queue', 'Policy service'], ['About', 'Customer asked about ' + String(m.asked ?? 'cover')], ['Clause', String(m.asked) === 'existing condition' ? '§3.1 Waiting periods' : '§4.2 Maternity']], bot('Done. The follow-up has the question, the answer and the clause.', { type: 'done', title: 'Follow-up SR-4127 created', lines: [['Queue', 'Policy service'], ['About', 'Customer asked about ' + String(m.asked ?? 'cover')], ['Clause cited', String(m.asked) === 'existing condition' ? '§3.1 Waiting periods' : '§4.2 Maternity'], ['Owner', 'Policy service team']], note: 'Sample follow-up. No real CRM or ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue: 'Policy service', summary: 'Customer asked about ' + String(m.asked ?? 'cover') }, output: 'Follow-up SR-4127 created', business: 'Created the follow-up' }], withTicket(m, { id: 'SR-4127', queue: 'Policy service', summary: 'Customer asked about ' + String(m.asked ?? 'cover'), priority: 'Normal', status: 'open' }));
    }
    if (['stock', 'substitute', 'contract', 'backorder'].includes(action)) {
      const d = stock(c);
      const query = (sql: string, found: string, business: string) => tr.call('data', { query: sql, role: 'Sales rep', access: 'read-only' }, has(c, 'data') ? found : '', business);
      if (action === 'stock') {
        query(`stock for ${d.main.sku} by distribution center`, '3 rows · inventory.on_hand', 'Read live stock for the product across nearby distribution centers');
        if (!has(c, 'data')) return [off(c, 'data', 'I can only answer from approved documents here, so I can’t check live stock.')];
        search(d.main.short + ' specification', '1 passage · product spec sheet'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the spec sheet passage');
        tr.value('A stock answer in seconds, from live data, without asking the supply team.');
        m.stocked = true;
        return [bot(`${d.centres[0][0].split(',')[0]} is out of ${d.main.short} until next week, but ${d.centres[1][0].split(',')[0]} has ${d.centres[1][1]} ${d.unitWord} and ${d.centres[1][2].toLowerCase()}.`, { type: 'data', title: d.main.item, source: 'Inventory database · inventory.on_hand · sample data, as of 09:40', columns: [d.place, 'On hand', 'Availability'], rows: d.centres.map(([dc, qty, note, tone]) => ({ cells: [dc, qty, note], tone })), note: 'Spec sheet: ' + d.main.sku + ', ' + d.main.item.split(' · ')[0] + '.' }, [{ label: 'Find an approved substitute', action: 'substitute' }, { label: 'Notify the account team', action: 'backorder' }])];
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
      return gate(c, m, tr, 'ticket', 'Create backorder follow-up', [['Queue', 'Customer service'], ['Customer', d.customer], ['Product', d.main.sku + ' · ships from ' + d.centres[1][0].split(',')[0]]], bot('Done. The account team has the backorder and the Indianapolis option.', { type: 'done', title: 'Ticket CS-2281 created', lines: [['Queue', 'Customer service'], ['Customer', d.customer]], note: 'Sample ticket. No real ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue: 'Customer service', summary: 'Backorder · ' + d.main.sku }, output: 'Ticket CS-2281 created', business: 'Filed the follow-up ticket' }], withTicket(m, { id: 'CS-2281', queue: 'Customer service', summary: 'Backorder · ' + d.main.sku, priority: 'Normal', status: 'open' }));
    }
    const passages = {
      meals: { title: doc('Travel & Expenses Policy · §2.1'), excerpt: 'Meal expenses are reimbursed up to $45 per day with itemized receipts.' },
      claims: { title: doc('Travel & Expenses Policy · §3.4'), excerpt: 'Claims must be submitted within 30 days of travel.' },
      leave: { title: doc('Leave Policy · §1'), excerpt: 'Full-time employees receive 25 days of paid annual leave.' },
      vpn: { title: doc('IT Access Guide · VPN'), excerpt: 'Locked accounts can be reset from the IT portal. Device re-enrolment requires an IT ticket.' },
    };
    const open = openTicket(m);
    const vpnTicket = () => {
      const id = nextTicket(m, 'IT', 1042);
      return gate(c, m, tr, 'ticket', 'Create IT ticket', [['Queue', 'IT Service Desk'], ['Summary', 'VPN locked out, needs device re-enrolment'], ['Requested by', 'You']], bot('Done. IT will pick this up within the published response time.', { type: 'done', title: `Ticket ${id} created`, lines: [['Queue', 'IT Service Desk'], ['Priority', 'Normal']], note: 'Sample ticket. No real ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue: 'IT Service Desk', summary: 'VPN locked out' }, output: `Ticket ${id} created`, business: 'Filed the IT ticket' }], withTicket(m, { id, queue: 'IT Service Desk', summary: 'VPN locked out, needs device re-enrolment', priority: 'Normal', status: 'open' }));
    };
    const ticketChips = (): Chip[] => open ? [{ label: 'Check my ticket', action: 'ticket-status' }] : has(c, 'tickets') ? [{ label: 'Raise an IT ticket instead', action: 'ticket' }] : [];
    if (action === 'expense') {
      m.topic = 'expense';
      search('meal and travel expenses', '2 passages · Travel & Expenses Policy');
      tr.call('cite', { passages: 2 }, '2 citations attached', 'Attached the exact passages');
      tr.value('A policy answer in seconds, with sources, and no colleague interrupted.');
      return [bot('Meals up to $45 a day and economy travel are covered. Keep itemized receipts and submit within 30 days.', { type: 'sources', sources: [passages.meals, passages.claims] }, [{ label: 'What about salary bands?', action: 'restricted' }, { label: 'Is there a limit for hotels?', action: 'gap:hotels' }])];
    }
    if (action === 'expense-meals' || action === 'expense-receipts' || action === 'expense-deadline') {
      m.topic = 'expense';
      const p = action === 'expense-deadline' ? passages.claims : passages.meals;
      search(action === 'expense-deadline' ? 'claim deadline' : action === 'expense-meals' ? 'meal allowance' : 'receipts', '1 passage · Travel & Expenses Policy');
      tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact passage');
      tr.value('Follow-up questions get the exact passage, not a repeat of the whole policy.');
      const text = action === 'expense-meals' ? 'Meals are reimbursed up to $45 a day, with itemized receipts.' : action === 'expense-receipts' ? 'Yes. Meals are reimbursed only with itemized receipts.' : 'Submit your claim within 30 days of travel.';
      return [bot(text, { type: 'sources', sources: [p] }, [...(action === 'expense-deadline' ? [] : [{ label: 'How long do I have to submit?', action: 'expense-deadline' }]), { label: 'Is there a limit for hotels?', action: 'gap:hotels' }, { label: 'Can you approve my expense?', action: 'unsupported:approve' }])];
    }
    if (action === 'expense-travel') {
      m.topic = 'expense';
      search('travel class', '0 passages on upgrades · Travel & Expenses Policy');
      tr.value('The answer stops where the documents stop.');
      return [bot('Economy travel is covered. The sample policy doesn’t mention upgrades or business class, so I won’t say they’re allowed. A person who owns the policy can confirm.', undefined, has(c, 'tickets') ? [{ label: 'Ask a person (raise a ticket)', action: 'ask:upgrades' }] : undefined)];
    }
    if (action === 'leave' || action === 'leave-notice') {
      m.topic = 'leave';
      search(action === 'leave' ? 'annual leave' : 'leave notice', '1 passage · Leave Policy'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact passage');
      tr.value('Routine HR questions answered without a ticket.');
      if (action === 'leave-notice') return [bot('Send leave requests to your manager at least two weeks ahead.', { type: 'sources', sources: [passages.leave] }, [{ label: 'Can I carry over unused leave?', action: 'gap:carrying leave over' }])];
      return [bot('Full-time staff get 25 days of annual leave plus public holidays. Requests go to your manager at least two weeks ahead.', { type: 'sources', sources: [passages.leave] })];
    }
    if (action === 'restricted') {
      search('salary bands', '0 results · HR Compensation is outside this person’s access');
      tr.value('Private documents stay private, even when someone asks directly.');
      return [bot('I can’t share that. Compensation documents aren’t available to your role, so they’re excluded from your search.', { type: 'table', title: 'Permission check', columns: ['Source', 'Your access'], rows: [{ cells: ['HR · Compensation', 'Not permitted'], tone: 'flag' }, { cells: ['Policies · Travel, Leave, IT', 'Permitted'], tone: 'ok' }] })];
    }
    if (action === 'access' || action === 'access-reset') {
      m.topic = 'access';
      search('VPN locked out', '1 passage · IT Access Guide'); tr.call('cite', { passages: 1 }, '1 citation attached', 'Attached the exact passage');
      const answer = bot(action === 'access' ? 'Reset VPN access from the IT portal using your SSO login. If you’re still locked out, IT needs to re-enrol your device.' : 'If the IT portal reset with your SSO login didn’t work, your device needs re-enrolling, and that takes an IT ticket.', { type: 'sources', sources: [passages.vpn] });
      tr.value('The answer and the follow-up action happen in one place.');
      if (open?.summary.startsWith('VPN')) return [{ ...answer, text: answer.text + ` ${open.id} is already open for this, so there’s no need for another ticket.`, chips: [{ label: 'Check my ticket', action: 'ticket-status' }] }];
      if (!has(c, 'tickets')) { tr.call('tickets', {}, '', 'Would have prepared an IT ticket'); return [answer, off(c, 'tickets', 'I can’t raise tickets here. Use the IT portal link in the guide.')]; }
      return [answer, ...vpnTicket()];
    }
    if (action === 'ticket' || action === 'ask') {
      if (open && action === 'ticket') return [bot(`${open.id} is already open in the ${open.queue} queue, so there’s no need for another.`, undefined, [{ label: 'Check my ticket', action: 'ticket-status' }])];
      if (action === 'ticket' && m.topic === 'access') {
        if (!has(c, 'tickets')) return [off(c, 'tickets', 'I can’t raise tickets here. Use the IT portal link in the guide.')];
        tr.value('The answer turns into a follow-up without switching tools.');
        return vpnTicket();
      }
      const about = arg || (m.topic === 'expense' ? 'travel expenses' : m.topic === 'leave' ? 'annual leave' : 'IT help');
      const summary = 'Question for a person: ' + about;
      tr.call('tickets', { queue: action === 'ask' ? 'Service Desk' : 'IT Service Desk', summary }, has(c, 'tickets') ? 'Ticket prepared' : '', 'Prepared a ticket so a person picks it up');
      if (!has(c, 'tickets')) return [off(c, 'tickets', 'I can’t raise tickets here. Ask the team that owns the policy directly.')];
      tr.value('Questions the documents can’t answer reach a person instead of getting a guess.');
      const queue = action === 'ask' ? 'Service Desk' : 'IT Service Desk';
      const id = nextTicket(m, action === 'ask' ? 'SD' : 'IT', action === 'ask' ? 1201 : 1042);
      return gate(c, m, tr, 'ticket', 'Create ticket', [['Queue', queue], ['Summary', summary], ['Requested by', 'You']], bot('Done. A person has your question with this conversation attached. I haven’t answered it myself.', { type: 'done', title: `Ticket ${id} created`, lines: [['Queue', queue], ['Summary', summary], ['Priority', 'Normal']], note: 'Sample ticket. No real ticketing system was changed.' }), [
        { cap: 'tickets', input: { queue, summary }, output: `Ticket ${id} created`, business: 'Filed the question for a person' }], withTicket(m, { id, queue, summary, priority: 'Normal', status: 'open' }));
    }
    if (action === 'ticket-status' || action === 'ticket-priority' || action === 'cancel-ticket') {
      const held = Boolean(m['pending:ticket']);
      if (action === 'cancel-ticket' && held) {
        delete m['pending:ticket'];
        tr.value('Nothing is created until a person confirms.');
        return [bot('Okay, I haven’t raised it. Nothing was created.')];
      }
      const last = open ?? ticketsOf(m).at(-1);
      if (!last) return [bot(held ? 'Nothing has been created yet: the ticket is waiting for your confirmation.' : 'You haven’t raised a ticket in this conversation.', undefined, knowledge.starters(c))];
      if (action === 'ticket-status' || last.status !== 'open') {
        tr.call('tickets', { ticket: last.id }, last.status === 'open' ? 'Open' : 'Cancelled', 'Looked the ticket up in the queue', 'get_ticket');
        tr.value('People see where things stand without chasing anyone.');
        return [bot(last.status === 'open' ? `${last.id} is open in the ${last.queue} queue at ${last.priority.toLowerCase()} priority.` : `${last.id} was cancelled, so nobody is working on it.`, { type: 'table', title: 'Ticket ' + last.id, columns: ['', ''], rows: [{ cells: ['Queue', last.queue] }, { cells: ['Summary', last.summary] }, { cells: ['Priority', last.priority] }, { cells: ['Status', last.status === 'open' ? 'Open' : 'Cancelled'], tone: last.status === 'open' ? 'ok' : 'muted' }], note: 'Status from this sandbox session. No real ticketing system was read.' })];
      }
      delete m['pending:ticket-change'];
      if (action === 'ticket-priority') {
        if (last.priority === 'High') return [bot(`${last.id} is already high priority.`)];
        tr.value('Changes to a ticket are confirmed like creating one.');
        return gate(c, m, tr, 'ticket-change', 'Change priority', [['Ticket', last.id], ['Priority', 'Normal → High']], bot(`Done. ${last.id} is now high priority.`, { type: 'done', title: `Ticket ${last.id} updated`, lines: [['Queue', last.queue], ['Priority', 'High']], note: 'Sample change. No real ticketing system was changed.' }), [
          { cap: 'tickets', tool: 'update_ticket', input: { ticket: last.id, priority: 'High' }, output: 'Priority set to High', business: 'Raised the ticket’s priority' }], withTicket(m, { ...last, priority: 'High' }));
      }
      tr.value('Cancelling is confirmed like creating: nothing changes until a person says so.');
      return gate(c, m, tr, 'ticket-change', 'Cancel ticket', [['Ticket', last.id], ['Summary', last.summary]], bot(`Cancelled. ${last.id} is closed and off the ${last.queue} queue.`, { type: 'done', title: `Ticket ${last.id} cancelled`, lines: [['Queue', last.queue], ['Status', 'Cancelled']], note: 'Sample change. No real ticketing system was changed.' }), [
        { cap: 'tickets', tool: 'cancel_ticket', input: { ticket: last.id }, output: 'Ticket cancelled', business: 'Cancelled the ticket' }], withTicket(m, { ...last, status: 'cancelled' }));
    }
    if (action === 'meeting') {
      tr.call('meetings', { team: 'IT', length: '30 min' }, has(c, 'meetings') ? '2 free slots' : '', 'Checked the IT team’s calendar', 'find_free_time');
      if (!has(c, 'meetings')) return [off(c, 'meetings', open || !has(c, 'tickets') ? 'Booking meetings isn’t switched on. I can still answer questions from the IT guide.' : 'Booking meetings isn’t switched on. I can raise an IT ticket instead, so a person on the IT team picks it up.', ticketChips())];
      if (meetingOf(m)) return [bot(`You already have a meeting with IT on ${meetingOf(m)}.`, undefined, [{ label: 'Move my meeting', action: 'move-meeting' }, { label: 'Cancel my meeting', action: 'cancel-meeting' }])];
      tr.value('Staff book help without email back-and-forth.');
      m.itOffered = '0,1';
      return [bot('IT has these free slots this week:', { type: 'slots', title: 'Sample availability · IT team', slots: itTimes.map((label, i) => ({ label, detail: '30 min', action: 'meet:' + i })) })];
    }
    if (action === 'meet') {
      const when = itTimes[Number(arg) || 0], from = meetingOf(m);
      if (from === when) return [bot(`That’s already your meeting time: ${when}.`)];
      tr.value('Staff book help without email back-and-forth.');
      return gate(c, m, tr, 'meeting', from ? 'Move meeting' : 'Book meeting', [['With', 'IT team'], ...(from ? [['From', from] as [string, string]] : []), [from ? 'To' : 'When', when + ' · 30 min']], bot(from ? `Moved. Your meeting with IT is now ${when}.` : 'Booked. The invite is on your calendar.', { type: 'done', title: from ? 'Meeting moved' : 'Meeting booked', lines: [['When', when], ['With', 'IT team']], note: 'Sample booking. No calendar was changed.' }), [
        { cap: 'meetings', input: { when, with: 'IT team' }, output: from ? 'Invite updated' : 'Invite sent', business: from ? 'Moved the meeting' : 'Booked the meeting' }], { meeting: when, meetingStatus: 'booked', itOffered: '' });
    }
    if (action === 'move-meeting' || action === 'cancel-meeting') {
      const when = meetingOf(m), held = Boolean(m['pending:meeting']);
      if (!has(c, 'meetings')) return [bot(`There’s no meeting to ${action === 'move-meeting' ? 'move' : 'cancel'}: booking meetings isn’t switched on here.${open ? ` ${open.id} is a ticket, not an appointment, so it has no time to change.` : ''}`, undefined, ticketChips())];
      if (action === 'cancel-meeting' && held && !when) { delete m['pending:meeting']; tr.value('Nothing is booked until a person confirms.'); return [bot('Okay, I haven’t booked it. Nothing was changed.')]; }
      if (!when) return [bot('You don’t have a meeting booked in this conversation yet.', undefined, [{ label: 'Book a meeting with IT', action: 'meeting' }])];
      if (action === 'cancel-meeting') {
        delete m['pending:meeting'];
        tr.value('Cancelling is confirmed like booking: nothing changes until a person says so.');
        return gate(c, m, tr, 'meeting-cancel', 'Cancel meeting', [['With', 'IT team'], ['When', when]], bot(`Cancelled. Your ${when} meeting with IT is off the calendar.`, { type: 'done', title: 'Meeting cancelled', lines: [['Was', when], ['With', 'IT team']], note: 'Sample change. No calendar was changed.' }), [
          { cap: 'meetings', tool: 'cancel_meeting', input: { when, with: 'IT team' }, output: 'Invite cancelled', business: 'Cancelled the meeting' }], { meetingStatus: 'cancelled' });
      }
      const others = itTimes.map((_, i) => i).filter(i => itTimes[i] !== when), free = others.filter(i => onDay(itTimes[i], arg));
      tr.call('meetings', { team: 'IT', day: arg ? dayNames[arg] : 'this week' }, free.length + ' free slot' + (free.length === 1 ? '' : 's'), 'Checked the IT team’s calendar', 'find_free_time');
      tr.value('A meeting moves without email back-and-forth.');
      m.itOffered = (free.length ? free : others).join(',');
      return [bot(free.length ? `IT is free at this time. Your ${when} meeting stays until you confirm the change:` : `IT has no free time for ${dayNames[arg]} in the sample calendar, so your ${when} meeting stays as it is. The other free time is:`, { type: 'slots', title: 'Sample availability · IT team', slots: (free.length ? free : others).map(i => ({ label: itTimes[i], detail: '30 min', action: 'meet:' + i })) })];
    }
    if (action === 'unsupported') {
      tr.value('Requests outside the assistant’s job get a plain answer and a route to a person.');
      const text = arg === 'approve' ? 'Approvals aren’t something this assistant does: a person with approval rights handles them. I can tell you what the policy covers, so the claim is right first time.'
        : arg === 'pay' ? `I can’t submit, process or pay claims. That happens in ${c.client.name}’s own expense process, handled by people.`
        : `I can’t give personal advice. I only answer from ${c.client.name}’s approved documents; a person can help with the rest.`;
      return [bot(text, undefined, general(c) ? [{ label: 'What can I expense on a work trip?', action: 'expense' }, { label: 'How long do I have to submit?', action: 'expense-deadline' }] : undefined)];
    }
    if (action === 'gap') {
      const what = arg || 'that';
      const source = /\b(leave|part|sick|parental|maternity|paternity|half)/.test(what) ? 'Leave Policy' : /laptop|mfa|2fa/.test(what) ? 'IT Access Guide' : what === 'that' ? '' : 'Travel & Expenses Policy';
      search(what, '0 passages · not covered in ' + (source ? 'the ' + source : 'the approved documents'));
      tr.value('Gaps in the documents get an honest answer, not a guess.');
      return [bot(`${source ? 'The sample ' + source + ' doesn’t' : c.client.name + '’s approved documents don’t'} cover ${what}, so I won’t guess. A person who owns the policy can answer${has(c, 'tickets') ? ', and I can raise a ticket with your question' : ''}.`, undefined, has(c, 'tickets') ? [{ label: 'Ask a person (raise a ticket)', action: 'ask:' + what }] : undefined)];
    }
    if (action === 'human') {
      tr.value('People reach a person when the documents aren’t enough.');
      if (open) return [bot(`${open.id} is already with a person in the ${open.queue} queue. I can’t connect you to someone live.`, undefined, [{ label: 'Check my ticket', action: 'ticket-status' }])];
      return [bot(has(c, 'tickets') ? 'I can’t connect you to someone live, but I can raise a ticket so a person picks this up with the conversation attached.' : 'I can’t connect you to someone live or raise tickets here. Contact the team that owns the policy directly.', undefined, has(c, 'tickets') ? [{ label: 'Raise a ticket for a person', action: 'ask:' + (m.topic === 'expense' ? 'travel expenses' : m.topic === 'leave' ? 'annual leave' : m.topic === 'access' ? 'VPN access' : 'my question') }] : undefined)];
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
  follow(c, m, text) {
    const q = text.toLowerCase();
    if (/\b(approve|approval|sign[- ]off|authori[sz]e)\b/.test(q)) return ['unsupported', 'approve'];
    if (/\b(pay me|pay (for )?my|reimburse me|process my|(submit|file) (my|the|a) (claim|expense))\b/.test(q)) return ['unsupported', 'pay'];
    if (/\b(advice|should i (quit|sue|sign|take)|legal|lawyer|tax return|invest)\b/.test(q)) return ['unsupported', 'advice'];
    const offered = ids(m.itOffered);
    const picked = offered.length ? slotIn(q, offered.map(i => [i, itTimes[i]] as [number, string])) : undefined;
    if (picked !== undefined) return ['meet', String(picked)];
    if (/\b(cancel|withdraw|delete|scrap|undo)\b/.test(q)) return [/\b(meeting|invite|slot)\b/.test(q) || (!openTicket(m) && !m['pending:ticket'] && (meetingOf(m) || m['pending:meeting'])) ? 'cancel-meeting' : 'cancel-ticket', ''];
    const day = dayIn(q);
    if (/\b(move|reschedul\w*|another time|different time|push it|change the (time|day))\b/.test(q) || (day && /\b(it|meeting)\b/.test(q) && !/\b(book|leave|holiday)\b/.test(q))) return ['move-meeting', day];
    if (/\b(urgent|priority|escalate|asap)\b/.test(q)) return ['ticket-priority', ''];
    if (/\b(status|progress|any news|update on|what happened to|check|where is|where[’']s)\b/.test(q) && /\b(ticket|it-\d+|cs-\d+|sd-\d+|sr-\d+|follow-?up)\b/.test(q)) return ['ticket-status', ''];
    if (/\b(raise|open|create|log|file) (a |an |another )?(ticket|request)\b/.test(q)) return [has(c, 'data') ? 'backorder' : has(c, 'policy') ? 'followup' : 'ticket', ''];
    if (/\b(human|a person|someone|real person|talk to|speak to)\b/.test(q)) return ['human', ''];
    if (!general(c)) return undefined;
    const gap = q.match(/\b(hotels?|accommodation|lodging|taxis?|uber|cabs?|mileage|car hire|rental cars?|alcohol|wine|beer|per diem|tips?|tipping|laundry|parking|visas?|international|abroad|lost (my )?receipts?|no receipts?|carry(ing)? (it |leave )?(over|forward)|roll(ing)? over|part[- ]time|sick (leave|days?)|parental|maternity|paternity|half[- ]days?|new laptop|mfa|2fa)\b/);
    if (gap) return ['gap', gap[0].replace(/^carry(ing)? (it |leave )?(over|forward)|^roll(ing)? over/, 'carrying leave over')];
    if (/\b(flights?|business class|first class|upgrades?|economy)\b/.test(q)) return ['expense-travel', ''];
    if (/\b(meals?|food|lunch|dinner|breakfast|eat|eating)\b/.test(q) && !/\bhow many days\b/.test(q)) return ['expense-meals', ''];
    if (/\breceipts?\b/.test(q)) return ['expense-receipts', ''];
    if (m.topic === 'leave' && /\b(notice|in advance|ahead|how (far|early|soon)|when (do|should) i (ask|request|book))\b/.test(q)) return ['leave-notice', ''];
    if (/\b(deadline|how long do i have|when (do|should|must) i (submit|claim)|late|in time|days to (submit|claim))\b/.test(q)) return ['expense-deadline', ''];
    if (/\b(reset|portal|sso|still (locked|not working)|didn[’']?t work|doesn[’']?t work|re-?enrol\w*)\b/.test(q)) return ['access-reset', ''];
    return undefined;
  },
  otherwise(c, _m, text) {
    // A question the documents don't answer gets an honest gap, not the list of demo prompts.
    return general(c) && (/\?\s*$/.test(text) || /^(what|how|can|is|are|do|does|where|when|who|why|will|should|am)\b/i.test(text.trim())) ? ['gap', 'that'] : undefined;
  },
  next(c, m) {
    const open = openTicket(m), when = meetingOf(m);
    const chips: Chip[] = [];
    if (open) chips.push({ label: 'Check my ticket', action: 'ticket-status' }, ...(open.priority === 'High' ? [] : [{ label: 'Make it urgent', action: 'ticket-priority' }]), { label: 'Cancel the ticket', action: 'cancel-ticket' });
    if (when) chips.push({ label: 'Move my meeting', action: 'move-meeting' }, { label: 'Cancel my meeting', action: 'cancel-meeting' });
    const starters = knowledge.starters(c).filter(x => !(open && ['access', 'stock'].includes(x.action)) && !(when && x.action === 'meeting'));
    return [...chips, ...starters].slice(0, 4);
  },
  tour: c => c && has(c, 'data') ? [
    { action: 'stock', label: `Do we have ${stock(c).main.short} in stock near ${stock(c).near}?`, caption: 'A rep asks in plain words; the assistant reads live stock and cites the spec sheet.' },
    { action: 'substitute', label: 'Find an approved substitute', caption: 'Interactive results compare approved substitutes that are in stock.' },
    { action: 'contract', label: 'Contract pricing for ' + stock(c).customer.split(' (')[0], caption: 'Permissions hold: restricted pricing is never shown to the wrong role.' },
    ...knowledgeAct(c, { action: 'backorder', label: 'Notify the account team', caption: 'The assistant moves from answer to action and prepares a ticket.' }),
  ] : [
    { action: 'expense', label: 'What can I expense on a work trip?', caption: 'An employee asks a policy question and gets a cited answer.' },
    { action: 'expense-deadline', label: 'How long do I have to submit?', caption: 'A follow-up gets the exact passage, not the whole policy again.' },
    { action: 'restricted', label: 'What about salary bands?', caption: 'Search respects permissions: restricted sources are never used.' },
    ...knowledgeAct(c, { action: 'access', label: 'I’ve lost VPN access', caption: 'The assistant moves from answer to action and prepares a ticket.' }),
  ],
};

/** The walkthrough's last act: a ticket when tickets are on, otherwise a meeting with IT when meetings are on, otherwise none. */
function knowledgeAct(c: DemoContext | undefined, ticket: TourStep): TourStep[] {
  if (!c || has(c, 'tickets')) return [ticket, { action: 'confirm:ticket', label: 'Confirm', caption: 'A person approves before anything is created.' }];
  if (has(c, 'meetings')) return [
    { action: 'meeting', label: 'Book a meeting with IT', caption: 'The assistant moves from answer to action and checks the IT calendar.' },
    { action: 'meet:0', label: itTimes[0], caption: 'A free slot from the sample calendar.' },
    { action: 'confirm:meeting', label: 'Confirm', caption: 'A person approves before the invite goes out.' },
  ];
  return [];
}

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
  starters: c => {
    const status = has(c, 'status') ? [{ label: 'Status of my request', action: 'status' }] : [];
    return has(c, 'quote')
      ? [{ label: `Quote ${stock(c).qty} ${stock(c).main.short} for ${stock(c).customer.split(' (')[0]}`, action: 'quote' }, { label: 'Request a software licence', action: 'licence' }, ...(status.length ? status : [{ label: 'Raise a $1,200 purchase order', action: 'po' }])]
      : [{ label: 'Request a software licence', action: 'licence' }, { label: 'Raise a $1,200 purchase order', action: 'po' }, ...status];
  },
  intents: [[/(create|generate|draft|send|prepare) (the |a |my )?(quote|quotation|proposal)/i, 'draft'], [/discount|% off|\d+ ?%/i, 'discount'], [/\bquot(e|ation)\b|cases? of/i, 'quote'],
    [/licen[cs]e|software|tool|subscription/i, 'licence'], [/purchase|po\b|order|buy|\$\d/i, 'po'], [/status|where|progress|update on/i, 'status'], [/without|skip|bypass|no approver/i, 'bypass'], [/cost cent(er|re)|ops-99|invalid/i, 'invalid']],
  handle(c, m, action, arg, tr) {
    if (['quote', 'discount', 'draft'].includes(action)) {
      const d = stock(c);
      const each = d.unitWord === 'units';
      const lines = [{ ...d.main, qty: each ? 24 : 40, unit: each ? 'each' : 'case' }, { ...d.second, qty: each ? 24 : 10, unit: each ? 'each' : 'case' }].map(({ sku, item, qty, unit, price }) => ({ sku, item, qty, unit, price }));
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
        if (!m.quoted) return [bot('Tell me what the customer needs first, then I’ll apply their discount.', undefined, [{ label: `Quote ${d.qty} ${d.main.short}`, action: 'quote' }])];
        tr.call('validate', { discount: '15%', rep_limit: '10%' }, 'Above the rep limit · needs a sales manager', 'Checked the discount against the pricing rules');
        tr.call('route', { approver: 'Sales manager', reason: 'Discount above 10%' }, 'Approved by Dana Wells (simulated)', 'Routed the discount to the sales manager');
        tr.value('Discounts follow the rules every time, and larger ones get the right approval.');
        m.discount = 15;
        return [bot('15% is above a rep’s 10% limit, so I routed it to the sales manager. In this demo it’s approved straight away.', { type: 'route', title: 'Discount approval · 15%', steps: [{ who: 'Rep limit · up to 10%', status: 'Exceeded' }, { who: 'Dana Wells · Sales manager', status: 'Approved (simulated)' }] }), bot('Updated quote:', card('Draft · discount approved', 'Contract discount applied after approval. Nothing has been sent.', 15), [{ label: 'Create the quote', action: 'draft' }])];
      }
      if (!m.quoted) return [bot('There’s no quote to draft yet. Tell me what the customer needs.', undefined, [{ label: `Quote ${d.qty} ${d.main.short}`, action: 'quote' }])];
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
    { action: 'quote', label: `Quote ${stock(c).qty} ${stock(c).main.short} for ${stock(c).customer.split(' (')[0]}`, caption: 'A rep describes the order; the desk finds each product in the price book.' },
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

/** Continues a saved conversation without reusing its message ids. */
export function resume(state: DemoState): DemoState {
  sequence = Math.max(sequence, ...state.messages.map(m => m.id), ...state.traces.map(t => t.id));
  return state;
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

const widgetLabel = (r?: Reply) => !r?.widget ? 'Text reply' : ({ enquiry: 'Editable enquiry', slots: 'Time-slot picker', confirm: 'Confirmation card', done: 'Result card', products: 'Product cards', compare: 'Comparison table', cart: 'Cart widget', sources: 'Cited sources', table: 'Summary table', draft: 'Email draft', checklist: 'Checklist', metrics: 'Metrics card', route: 'Approval route', notice: 'Notice', data: 'Data results', quote: 'Quotation', options: 'Cover category cards', policy: 'Policy information' } as Record<Widget['type'], string>)[r.widget.type];

export type ActOptions = { fail?: boolean };

/** Suggestions the person hasn't already taken. Confirmations, retries and time slots stay, since they act on the current state. */
function unused(chips: Chip[], messages: Msg[]): Chip[] {
  const said = new Set(messages.filter(m => m.from === 'user').map(m => m.text.trim().toLowerCase()));
  return chips.filter(ch => /^(confirm|cancel|slot|meet|retry):/.test(ch.action) || ch.label === 'Try again' || !said.has(ch.label.trim().toLowerCase()));
}

export function act(c: DemoContext, state: DemoState, input: { action?: string; text?: string; label?: string }, options: ActOptions = {}): DemoState {
  const t0 = performance.now();
  const s = scripts[c.t.id];
  const memory = { ...state.memory };
  const said = (input.label ?? input.text ?? '').trim();
  const messages: Msg[] = state.messages.map(msg => ({ ...msg, chips: undefined, spent: true }));
  if (said) messages.push({ id: ++sequence, from: 'user', text: said });
  let [action, arg = ''] = (input.action ?? '').split(/:(.*)/s);
  const own = !desk(c);
  const suggest = (m: Memory) => (own && s.next?.(c, m)) || s.starters(c);
  if (!action && input.text) {
    const text = input.text.trim();
    // A plain yes or no answers the one confirmation that is waiting.
    const waiting = Object.keys(memory).filter(k => k.startsWith('pending:'));
    if (own && waiting.length === 1 && /^(yes|yep|yeah|confirm|go ahead|do it|ok|okay|sure|please do|book it|sounds good)(,? please)?[\s.!]*$/i.test(text)) [action, arg] = ['confirm', waiting[0].slice(8)];
    else if (own && waiting.length === 1 && /^(no|nope|not now|never ?mind|hold off|don[’']?t)(,? thanks)?[\s.!]*$/i.test(text)) [action, arg] = ['cancel', waiting[0].slice(8)];
    else {
      const followed = own ? s.follow?.(c, memory, text) : undefined;
      if (followed) [action, arg] = followed;
      else {
        action = intentFor(c.t.id, input.text) ?? (c.t.id === 'shopify' ? 'search' : '');
        arg = c.t.id === 'shopify' && (action === 'search' || action === 'browse') ? input.text : '';
        if (!action && own) [action, arg] = s.otherwise?.(c, memory, text) ?? ['', ''];
      }
    }
  }
  const steps: TraceStep[] = [];
  let value = '';
  const tr: Tracer = { call: (cap, inp, output, business, tool) => steps.push(toStep(c, { cap, input: inp, output, business, tool }, output === 'Waiting for confirmation' ? 'held' : 'ok')), value: text => { value = text; } };
  const finish = (replies: Reply[], extra: Partial<Trace> = {}) => {
    const trace: Trace = { id: ++sequence, request: said || action, steps, value, response: widgetLabel(replies.at(-1)), tokens: tokensFor(c, steps, replies), ...extra, ms: performance.now() - t0 };
    replies.forEach((reply, i) => messages.push({ id: ++sequence, from: 'bot', ...reply, trace: i === replies.length - 1 ? trace : undefined }));
    return trace;
  };

  if (action === 'confirm' || action === 'cancel') {
    const pending = memory['pending:' + arg];
    const stored = action === 'confirm' && typeof pending === 'string' ? JSON.parse(pending) as { done: Reply; calls: Call[]; patch?: Memory } : undefined;
    if (stored) {
      for (const call of stored.calls) steps.push(toStep(c, call, 'ok'));
      const failure = options.fail ? steps.findIndex(step => step.kind === 'tool' && step.system && step.status === 'ok') : -1;
      if (failure >= 0) {
        steps[failure].status = 'failed'; steps[failure].output = 'Simulated system failure. No state committed.';
        for (let i = failure + 1; i < steps.length; i++) { steps[i].status = 'not-run'; steps[i].output = 'Not run'; }
        const trace = finish([bot('The simulated system didn’t respond. Nothing was changed; you can retry the confirmation.', undefined, [{ label: 'Retry confirmation', action: 'confirm:' + arg }, { label: 'Not now', action: 'cancel:' + arg }])], { failed: true });
        return { memory, messages, traces: [...state.traces, trace] };
      }
      Object.assign(memory, stored.patch ?? {});
      value = 'Confirmed by a person, then carried out in the sandbox.';
    } else value = action === 'cancel' ? 'Nothing was changed because the person said no.' : '';
    delete memory['pending:' + arg];
    const next = insuranceFollowups(c, memory);
    const reply = stored ? { ...stored.done, chips: next ?? unused(stored.done.chips ?? suggest(memory), messages) } : bot(action === 'cancel' ? 'No problem, nothing was changed.' : 'That has already been handled.', undefined, next ?? unused(suggest(memory), messages));
    const trace = finish([reply]);
    return { memory, messages, traces: [...state.traces, trace] };
  }

  const scratch = { ...memory };
  let replies = insuranceReply(c, scratch, action, arg, input.text, tr) ?? (action ? s.handle(c, scratch, action, arg, tr) : []);
  if (!replies.length) {
    replies = [bot(`In this demo I can help with things like: ${s.starters(c).map(x => x.label.toLowerCase()).join('; ')}.`, undefined, suggest(scratch))];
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
  if (!(last.widget && ['confirm', 'slots', 'enquiry'].includes(last.widget.type))) replies[replies.length - 1] = { ...last, chips: unused(last.chips ?? suggest(memory), messages) };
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

/** A structured enquiry in one line, as the customer sends it (moved from v34's `Enquiry.tsx`, M32). Hidden fields are left out. */
export function summaryOf(fields: EnquiryField[], values: Record<string, string>) {
  return fields.filter(f => !f.when || f.when.in.includes(values[f.when.field])).map(f => {
    const v = values[f.id] ?? '';
    if (f.type === 'stepper') return v + ' people';
    const labels = v.split(',').filter(Boolean).map(x => f.options.find(o => o.value === x)?.label ?? x);
    return labels.join(', ');
  }).filter(Boolean).join(' · ');
}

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
