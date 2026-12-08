import { isOn, playgroundKind, type Template } from './catalogue';
import type { DemoClient, Msg, Widget } from './conversation';
import { parseEnquiryValues } from './insurance';
import type { PlaygroundData } from './playground';

/**
 * Each template's success scenario: the business context it opens in, what it needs to know, the steps a person usually
 * takes, the alternatives it supports and the artifact it ends with. A scenario holds one or more journeys, each with its
 * own finish line read from the validated sandbox state: a confirmed booking, a cancelled appointment, a raised ticket, an
 * approved batch. The scenario is complete as soon as any finish line is reached, however few or many messages it took —
 * never from a message count, a single prompt or keywords. The steps are guidance only; they never gate completion.
 * Undoing a result (a booking that was never confirmed, an emptied cart, a new run) is reassessed on every change.
 */

export type Milestone = { id: string; label: string; done: boolean };
/** A journey's finish line: creating, completing or closing something in the sandbox. */
export type FinishLine = { id: string; label: string; reached: boolean };
export type JourneyScenario = {
  /** The situation the experience opens in. */
  context: string;
  /** The information the solution needs before it can finish. */
  requires: string[];
  /** Alternative paths and edge cases it handles without leaving the scenario. */
  alternatives: string[];
  /** The business artifact the scenario ends with. */
  artifact: string;
  /** The steps a person usually takes: guidance, never a gate. */
  steps: Milestone[];
  /** The journeys' finish lines; the first is the main one. */
  finish: FinishLine[];
  complete: boolean;
  /** The finish line reached, if any. */
  reached?: FinishLine;
  /** The first step not yet done, for a quiet hint. */
  next?: Milestone;
};

type Ctx = { t: Template; caps: string[]; client?: Pick<DemoClient, 'kind'> };
type Bot = Msg & { widget?: Widget };

const finish = (s: Omit<JourneyScenario, 'complete' | 'next' | 'reached'>): JourneyScenario => {
  const reached = s.finish.find(f => f.reached);
  return { ...s, complete: Boolean(reached), reached, next: s.steps.find(m => !m.done) };
};
const f = (id: string, label: string, reached: unknown): FinishLine => ({ id, label, reached: Boolean(reached) });
const m = (id: string, label: string, done: unknown): Milestone => ({ id, label, done: Boolean(done) });
const list = (v: unknown) => String(v ?? '').split(',').map(x => x.trim()).filter(Boolean);

/** The steps a sandbox (non-chat) session has taken, recorded by `track`: what each run used and what happened next. */
export type SessionLog = { initial?: string; events: { kind: string; input?: string }[] };

/** Records the meaningful step between two states of a non-chat sandbox. Typing into a field is not a step; running, approving, opening a case or scheduling is. */
export function track(prev: PlaygroundData, next: PlaygroundData): PlaygroundData {
  if (next.kind === 'chat' || prev.kind !== next.kind) return next;
  // The first state seen is the starting point, so a run with edited inputs counts as tailored.
  const log: SessionLog = { initial: prevLog(prev).initial ?? inputOf(prev), events: [...prevLog(prev).events] };
  for (const kind of eventsBetween(prev, next)) log.events.push({ kind, input: inputOf(next) });
  return { ...next, log };
}
const prevLog = (d: PlaygroundData): SessionLog => (d.kind === 'chat' ? undefined : d.log) ?? { events: [] };
const logOf = (d: PlaygroundData) => prevLog(d);
function inputOf(d: PlaygroundData) {
  if (d.kind === 'approval') return JSON.stringify(d.mode === 'quote' ? d.quote : d.request);
  if (d.kind === 'chat') return '';
  return JSON.stringify(d.input);
}
function eventsBetween(a: PlaygroundData, b: PlaygroundData): string[] {
  if (b.kind === 'approval' && a.kind === 'approval') {
    const out: string[] = [];
    const ra = a.requestRun, rb = b.requestRun;
    if (rb && rb !== ra) {
      if (!ra || rb.traces[0]?.id !== ra.traces[0]?.id) out.push(rb.status === 'invalid' ? 'request:invalid' : 'request:submit');
      else if (rb.status === 'executed' && ra.status !== 'executed') out.push('request:execute');
      else if (rb.status !== ra.status || rb.route.some((x, i) => x.status !== ra.route[i]?.status)) out.push('request:' + (rb.status === 'rejected' ? 'reject' : 'approve'));
    }
    const qa = a.quoteRun, qb = b.quoteRun;
    if (qb && qb !== qa) {
      if (!qa || qb.traces[0]?.id !== qa.traces[0]?.id) out.push(qb.status === 'review' ? 'quote:price-review' : qb.status === 'invalid' ? 'quote:invalid' : 'quote:price');
      else if (qb.status === 'drafted' && qa.status !== 'drafted') out.push('quote:draft');
      else if (qb.status !== qa.status) out.push(qb.status === 'rejected' ? 'quote:reject' : 'quote:approve');
    }
    return out;
  }
  if (b.kind === 'chat' || a.kind === 'chat' || b.kind === 'approval' || a.kind === 'approval') return [];
  const ra = a.run, rb = b.run;
  if (!rb || rb === ra) return [];
  if (!ra || rb.traces[0]?.id !== ra.traces[0]?.id) return ['run:' + rb.status];
  return rb.status !== ra.status ? ['then:' + rb.status] : [];
}

export function scenarioOf(x: Ctx, d?: PlaygroundData): JourneyScenario {
  const { t, caps } = x;
  const on = (c: string) => isOn(t, caps, c);
  const kind = playgroundKind(t);
  if (!d || (d.kind === 'chat') !== (kind === 'chat')) return finish({ context: '', requires: [], alternatives: [], artifact: '', steps: [], finish: [] });

  if (d.kind === 'chat') {
    const mem = d.chat.memory;
    const bots = d.chat.messages.filter(y => y.from === 'bot' && !y.trace?.failed) as Bot[];
    const widgets = (type: Widget['type']) => bots.filter(y => y.widget?.type === type);
    const tools = new Set(bots.flatMap(y => y.trace?.steps.filter(s => s.status === 'ok').map(s => s.tool) ?? []));
    const pending = (k: string) => Object.keys(mem).includes('pending:' + k);
    // The insurance desk answers only for insurance clients, and for the knowledge template only with policy wording on (as insuranceReply does).
    // The knowledge desk becomes a policy desk whenever the policy capability is on, whoever the client; the lead desk follows the client.
    const insured = t.id === 'knowledge' ? on('policy') : x.client ? x.client.kind === 'insurance' : mem.seen !== undefined || tools.has('read_guidance');
    const lastDone = widgets('done').at(-1)?.widget as Extract<Widget, { type: 'done' }> | undefined;
    const cancelledLast = Boolean(lastDone && /cancel/i.test(lastDone.title));

    if (t.id === 'leads' && insured) {
      const e = parseEnquiryValues(String(mem.enquiry ?? ''));
      const seen = list(mem.seen);
      const bookable = on('consult') || on('book');
      const booked = mem.bookingStatus === 'booked';
      const cancelled = mem.bookingStatus === 'cancelled';
      return finish({
        context: 'A visitor exploring health cover for their family wants to talk to the right advisor.',
        requires: ['Who needs cover', 'Cover amount', 'City', 'A consultation time'],
        alternatives: ['Several requirements in one message', 'Changing who needs cover or the amount', 'Comparing cover categories', 'Questions the guidance can’t answer (premiums, eligibility) are declined', 'Rescheduling or cancelling the appointment'],
        artifact: bookable ? 'A booked consultation with the customer’s requirements' : 'A qualified enquiry for an advisor',
        steps: [
          m('need', 'Understand who needs cover', e.cover),
          m('prefs', 'Capture the cover amount and city', e.sum && e.city),
          m('options', 'Present suitable cover options', seen.includes('compare') || widgets('options').length),
          m('answer', 'Answer a follow-up question, with sources', widgets('policy').length || seen.some(s => ['waiting', 'conditions', 'maternity', 'exclusions', 'cashless'].includes(s))),
          ...(bookable ? [
            m('slot', 'Choose a consultation time', booked || pending('booking')),
            m('booked', 'Confirm the appointment', booked),
          ] : [m('qualified', 'Qualify the enquiry', mem.enquiryReady)]),
        ],
        finish: bookable
          ? [f('booked', 'Confirm a consultation', booked), f('cancelled', 'Cancel an appointment', cancelled)]
          : [f('qualified', 'Qualify the enquiry for an advisor', mem.enquiryReady)],
      });
    }
    if (t.id === 'leads') {
      const bookable = on('book');
      const booked = typeof mem.booked === 'number' && mem.booked >= 0 && mem.bookingStatus !== 'cancelled';
      return finish({
        context: 'A visitor on the website wants to know what’s offered and get booked in.',
        requires: ['What they need', 'Whether they’re new or returning', 'A time'],
        alternatives: ['Price questions get qualifying questions, not invented prices', 'Asking for a specific day', 'Moving or cancelling the booking', 'Asking for a person'],
        artifact: bookable ? 'A confirmed booking with the visitor’s details' : 'An enquiry handed to a person, with context',
        steps: [
          m('need', 'Understand what the visitor needs', tools.has('score_lead') || mem.enquiry || mem.service),
          m('info', 'Answer a question about services or prices', widgets('table').length || mem.qualified),
          m('qualify', 'Ask whether they’re new or returning', mem.visited),
          ...(bookable ? [
            m('slot', 'Choose a time', booked || pending('booking')),
            m('booked', 'Confirm the booking', booked),
          ] : [m('handoff', 'Hand the enquiry to a person', lastDone && !cancelledLast)]),
        ],
        finish: bookable
          ? [f('booked', 'Confirm a booking', booked), f('cancelled', 'Cancel a booking', mem.bookingStatus === 'cancelled')]
          : [f('handoff', 'Hand the enquiry to a person', lastDone && !cancelledLast)],
      });
    }
    if (t.id === 'knowledge' && insured) {
      const seen = list(mem.seen);
      // The insurance desk answers with policy cards; the policy desk for any other client answers with cited passages.
      const answers = [...widgets('policy'), ...widgets('options'), ...widgets('compare'), ...widgets('sources')];
      const followup = on('followup') || on('tickets');
      return finish({
        context: 'An advisor needs an answer from the approved policy wording while a customer waits.',
        requires: ['The question', 'The plan or topic it concerns'],
        alternatives: ['Comparing plans', 'Questions the wording doesn’t answer are declined with what to check', 'Premium and eligibility questions go to a person'],
        artifact: followup ? 'A sourced answer and a prepared follow-up' : 'A sourced answer, ready to share',
        steps: [
          m('answer', 'Answer a policy question with the clause cited', answers.length),
          m('second', 'Answer a follow-up on another topic', seen.length >= 2 || answers.length >= 2),
          ...(followup ? [m('followup', 'Prepare the follow-up for the customer', lastDone && !cancelledLast)] : [m('compare', 'Compare plans side by side', seen.includes('compare') || widgets('compare').length > 0)]),
        ],
        // With follow-ups on, the journey ends in a follow-up created (or one cancelled); otherwise in a cited answer.
        finish: followup
          ? [f('followup', 'Create a follow-up for the customer', lastDone && !cancelledLast), f('cancelled', 'Cancel a follow-up', lastDone && cancelledLast)]
          : [f('answer', 'Answer a policy question with the clause cited', answers.length)],
      });
    }
    if (t.id === 'knowledge') {
      const answers = [...widgets('sources'), ...widgets('data'), ...widgets('compare')];
      const tickets = (() => { try { return JSON.parse(String(mem.tickets ?? '[]')) as { status: string }[]; } catch { return []; } })();
      const acts = on('tickets') || on('meetings');
      const acted = tickets.some(k => k.status !== 'cancelled') || mem.meetingStatus === 'booked';
      const closed = tickets.some(k => k.status === 'cancelled') || mem.meetingStatus === 'cancelled';
      return finish({
        context: 'An employee needs an answer from the company’s own documents, and sometimes something done about it.',
        requires: ['The question', 'Enough detail to act on it'],
        alternatives: ['Follow-up questions on the last answer', 'Topics the documents don’t cover are declined, with a person offered', 'Cancelling or changing a ticket or meeting', 'Approvals and advice stay with people'],
        artifact: acts ? 'A sourced answer and an open ticket' : 'Sourced answers, with citations',
        steps: [
          m('answer', 'Answer a question with sources', answers.length),
          m('followup', 'Answer a follow-up question', answers.length >= 2),
          ...(acts ? [m('act', 'Raise a ticket or book a meeting', acted)] : []),
        ],
        finish: acts
          ? [f('act', on('tickets') ? 'Raise a ticket' : 'Book a meeting', acted), f('cancelled', 'Cancel a ticket or meeting', closed)]
          : [f('answer', 'Answer a question with sources', answers.length)],
      });
    }
    // Shopping assistant.
    const cart = widgets('cart').at(-1)?.widget as Extract<Widget, { type: 'cart' }> | undefined;
    const question = bots.some(y => !y.widget && y.trace?.steps.some(s => s.status === 'ok' && ['compare_products', 'search_products', 'check_inventory', 'answer_question'].includes(s.tool))) || widgets('products').length >= 2;
    return finish({
      context: 'A shopper describes what they want and needs help choosing.',
      requires: ['What they’re looking for'],
      alternatives: ['Refining the search', 'Questions about details the catalogue lists', 'Swapping or removing items', 'Returns, shipping and discounts are declined honestly'],
      artifact: on('cart') ? 'A cart built from the conversation, finished on the store’s own checkout' : 'Recommendations that match what the shopper asked for',
      steps: [
        m('browse', 'Find matching products', widgets('products').length),
        m('compare', 'Compare two products', widgets('compare').length),
        m('question', 'Answer a question about the products', question),
        ...(on('cart') ? [m('cart', 'Build the cart', cart && cart.items.length > 0)] : []),
      ],
      finish: on('cart') ? [f('cart', 'Add a product to the cart', cart && cart.items.length > 0)] : [f('recommend', 'Recommend matching products', widgets('products').length)],
    });
  }

  const log = logOf(d);
  const ran = (prefix: string) => log.events.filter(e => e.kind.startsWith(prefix));
  const tailored = (prefix: string) => ran(prefix).some(e => e.input !== undefined && e.input !== log.initial) || new Set(ran(prefix).map(e => e.input)).size >= 2;

  if (d.kind === 'workflow') {
    const r = d.run;
    return finish({
      context: 'Past customers haven’t come back, and nobody has time to write to each of them.',
      requires: ['How long they’ve been inactive', 'The offer'],
      alternatives: ['A window with nobody eligible', 'Contacts without consent are excluded', 'Sending waits for approval'],
      artifact: 'A batch of personal follow-ups',
      steps: [
        m('find', 'Find inactive customers who can be contacted', r && r.eligible.length > 0 && !['failed', 'empty'].includes(r.status)),
        m('tailor', 'Adjust the audience or the offer', tailored('run:') && r && r.eligible.length > 0),
        m('approve', on('send') ? 'Approve the batch' : 'Prepare the drafts', r && (r.status === 'queued' || (!on('send') && r.status === 'drafted'))),
      ],
      finish: [f('approve', on('send') ? 'Approve the follow-ups' : 'Prepare the follow-ups', r && r.eligible.length > 0 && (r.status === 'queued' || (!on('send') && r.status === 'drafted')))],
    });
  }
  if (d.kind === 'document') {
    const r = d.run;
    return finish({
      context: 'A new starter has sent some documents; some are missing or about to expire.',
      requires: ['The documents received'],
      alternatives: ['Missing documents', 'Expiring documents', 'A case for staff when something can’t be fixed'],
      artifact: 'A validated onboarding checklist',
      steps: [
        m('process', 'Read and check the documents', ran('run:').length),
        m('fix', 'Add or correct a document and check again', tailored('run:')),
        m('close', on('escalate') ? 'Complete the checklist or open a case for staff' : 'Complete the checklist', r && (r.status === 'complete' || r.status === 'case')),
      ],
      finish: [f('complete', 'Complete the checklist', r?.status === 'complete'), f('case', 'Open a case for staff', r?.status === 'case')],
    });
  }
  if (d.kind === 'intelligence') {
    const r = d.run;
    const asked = new Set(ran('run:').filter(e => !e.kind.endsWith('empty') && !e.kind.endsWith('failed')).map(e => { try { return JSON.parse(e.input ?? '{}').question as string; } catch { return ''; } }));
    return finish({
      context: 'Managers want this week’s numbers without anyone preparing them.',
      requires: ['Which datasets', 'The period', 'The question'],
      alternatives: ['Changing datasets or the period', 'Unusual days are flagged as signals, not conclusions'],
      artifact: 'A weekly briefing',
      steps: [
        m('brief', 'Run the briefing', asked.size >= 1),
        m('second', 'Ask a second question', asked.size >= 2),
        m('unusual', 'Review the unusual days', asked.has('unusual')),
        ...(on('schedule') ? [m('schedule', 'Schedule it every week', r?.status === 'scheduled')] : []),
      ],
      finish: on('schedule') ? [f('schedule', 'Schedule the weekly briefing', r?.status === 'scheduled')] : [f('brief', 'Produce the briefing', asked.size >= 1 && r && !['failed', 'empty'].includes(r.status))],
    });
  }
  // Approvals: an internal request, or a quotation.
  if (d.mode === 'quote' && on('quote')) {
    const r = d.quoteRun;
    const reviewed = ran('quote:price-review').length > 0;
    return finish({
      context: 'A customer asks for a quotation; discounts above the rep’s limit need a manager.',
      requires: ['The customer', 'The lines and quantities', 'The discount'],
      alternatives: ['Lines that aren’t in the price book', 'A discount above the maximum', 'A rejected discount'],
      artifact: 'A drafted quotation',
      steps: [
        m('tailor', 'Set the lines, quantities or discount', tailored('quote:')),
        m('price', 'Price it from the price book', r && r.status !== 'invalid' && r.status !== 'failed'),
        ...(reviewed ? [m('approve', 'Approve the discount as the manager', r && ['ready', 'drafted'].includes(r.status))] : []),
        m('draft', 'Create the quotation draft', r?.status === 'drafted'),
      ],
      finish: [f('draft', 'Create the quotation draft', r?.status === 'drafted')],
    });
  }
  const r = d.requestRun;
  const approvers = r?.route.length ?? 0;
  return finish({
    context: 'Someone needs a purchase or a licence approved without chasing anyone.',
    requires: ['What’s needed', 'The amount', 'The cost centre', 'The reason'],
    alternatives: ['An invalid cost centre is caught before it reaches anyone', 'Amounts above the threshold go to Finance too', 'A rejection with a reason'],
    artifact: 'An approved request',
    steps: [
      m('submit', 'Submit a valid request', r && r.status !== 'invalid' && r.status !== 'failed'),
      m('approve', approvers > 1 ? `Approve it at each of the ${approvers} steps` : 'Approve it as the approver', r && ['approved', 'executed'].includes(r.status)),
      ...(on('execute') ? [m('execute', 'Carry out the approved action', r?.status === 'executed')] : []),
    ],
    finish: on('execute') ? [f('execute', 'Carry out the approved request', r?.status === 'executed')] : [f('approve', 'Approve the request', r && ['approved', 'executed'].includes(r.status))],
  });
}
