/**
 * The business result a sandbox session produced, read from its validated state. Moved out of v34's `Artifacts.tsx` (M32):
 * the screen draws the artifact; these rules decide whether there is one.
 */
import { isOn, playgroundKind, type Template } from './catalogue';
import type { DemoClient, Msg, Trace, Widget } from './conversation';
import { heroOf, type PlaygroundData } from './playground';
import type { SandboxContext } from './sandbox';
import { scenarioOf } from './scenarios';

/** Widgets that count as the finished result of a conversation, per template. */
const results: Record<string, Widget['type'][]> = { leads: ['done'], knowledge: ['sources', 'compare', 'data', 'done'], shopify: ['products', 'compare', 'cart'] };

/** `label` confirms the completion in the product; `headline` introduces the result on the outcome scene. */
/** `impact` is set for journeys with their own value line (a cancellation); otherwise the template's value copy applies. */
export type Outcome = { key: string; label: string; headline: string; traces: Trace[]; impact?: [string, string] };

/**
 * The meaningful completion the person reached, derived from the sandbox state, or nothing. Failed runs never count, and the
 * completion disappears again if the state stops supporting it (a cancelled appointment, for example).
 */
export function outcomeOf(t: Template, caps: string[], d?: PlaygroundData, client?: Pick<DemoClient, 'kind'>): Outcome | undefined {
  if (!d) return undefined;
  // Only the template's whole success scenario counts; one answer, one search or one run is still exploration.
  const sc = scenarioOf({ t, caps, client }, d);
  if (!sc.complete) return undefined;
  if (d.kind === 'chat') {
    const mem = d.chat.memory, msgs = d.chat.messages;
    // Cancelling is a journey of its own: the finish line is the confirmed cancellation.
    if (sc.reached?.id === 'cancelled') {
      const last = [...msgs].reverse().find(m => m.from === 'bot' && !m.trace?.failed);
      const lead = t.id === 'leads';
      const what = lead ? (client?.kind === 'insurance' ? 'Appointment cancelled' : 'Booking cancelled') : mem.meetingStatus === 'cancelled' ? 'Meeting cancelled' : 'Request withdrawn';
      return { key: 'cancel-' + (last?.id ?? ''), label: what, traces: d.chat.traces,
        headline: lead ? 'The customer cancelled without a phone call.' : 'It was withdrawn without anyone chasing it.',
        impact: lead ? ['The calendar is updated', ' and the time is free for another customer.'] : ['The queue stays accurate', ', with nothing left open by mistake.'] };
    }
    const ok = msgs.filter(m => m.from === 'bot' && m.widget && !m.trace?.failed);
    const lastOf = (types: Widget['type'][]) => [...ok].reverse().find(m => types.includes(m.widget!.type));
    if (t.id === 'leads') {
      if (mem.bookingStatus === 'booked' && mem.booking) {
        const lines = JSON.parse(String(mem.booking)) as [string, string][];
        const when = lines.find(([k]) => k === 'Consultation')?.[1].split(' · ')[0] ?? '';
        const who = lines.find(([k]) => k === 'Advisor')?.[1] ?? 'An advisor';
        return { key: 'lead-booked-' + mem.bookingVersion, label: 'Consultation booked', headline: `${who} has a prepared consultation for ${when}.`, traces: d.chat.traces };
      }
      const done = lastOf(['done']);
      if (done?.widget?.type === 'done' && !/cancel/i.test(done.widget.title)) return { key: 'lead-' + done.id, label: done.widget.title, headline: /hand/i.test(done.widget.title) ? 'The enquiry reached a person, with its context.' : 'A booking, captured with the customer’s details.', traces: done.trace ? [done.trace] : [] };
      const bookable = isOn(t, caps, 'consult') || isOn(t, caps, 'book');
      if (!bookable && mem.enquiryReady) return { key: 'lead-qualified', label: 'Enquiry qualified', headline: 'A qualified enquiry, ready for an advisor.', traces: d.chat.traces };
      return undefined;
    }
    if (t.id === 'knowledge') {
      // The insurance desk records the topics it answered; premium and eligibility questions it can't answer don't count.
      const substantive = mem.seen === undefined || mem.followupTopic || String(mem.seen ?? '').split(',').some(s => ['compare', 'waiting', 'conditions', 'maternity'].includes(s));
      // A cancelled ticket or meeting no longer counts; the sourced answer still does.
      const cancelled = /cancel/i.test((lastOf(['done'])?.widget as Extract<Widget, { type: 'done' }> | undefined)?.title ?? '');
      const answer = lastOf(['policy', 'options', 'sources', 'compare', 'data', ...(cancelled ? [] : ['done' as const])]);
      if (!answer || !substantive) return undefined;
      return { key: 'answer-' + answer.id, label: answer.widget?.type === 'done' ? answer.widget.title : 'Answer ready, with sources', headline: answer.widget?.type === 'done' ? answer.widget.title + '.' : 'A sourced answer, ready to share with the customer.', traces: answer.trace ? [answer.trace] : [] };
    }
    // An emptied cart is not a cart outcome.
    const cart = lastOf(['cart'])?.widget;
    const want = (results[t.id] ?? ['done']).filter(x => !(x === 'cart' && cart?.type === 'cart' && !cart.items.length));
    const last = lastOf(want);
    if (!last) return undefined;
    return { key: 'chat-' + last.id, label: last.widget?.type === 'cart' ? 'Cart ready' : last.widget?.type === 'done' ? last.widget.title : 'Recommendations ready', headline: last.widget?.type === 'cart' ? 'A cart built from the conversation.' : 'Products that match what the shopper asked for.', traces: last.trace ? [last.trace] : [] };
  }
  const hero = heroOf(d);
  return hero && { key: d.kind + '-' + hero.traces.at(-1)?.id, label: hero.label, headline: hero.label + '.', traces: hero.traces };
}

export const lastWidget = <T extends Widget['type']>(msgs: Msg[], type: T) => [...msgs].reverse().find(m => m.widget?.type === type)?.widget as Extract<Widget, { type: T }> | undefined;

/**
 * Whether the session produced the template's artifact, or the screen should draw it empty and labelled "Prepared preview ·
 * not run". Mirrors v34's `artifactOf`: a booked or confirmed lead (or a sent enquiry), a sourced answer, product picks or a
 * non-empty cart, a drafted quote, an approved request, or a successful workflow, checklist or briefing run.
 */
export function artifactRan(x: Pick<SandboxContext, 't' | 'caps'>, d?: PlaygroundData): boolean {
  const msgs = d?.kind === 'chat' ? d.chat.messages : [];
  const memory = d?.kind === 'chat' ? d.chat.memory : undefined;
  if (x.t.id === 'leads') {
    const booked = memory?.bookingStatus === 'booked' && Boolean(memory?.booking);
    const done = booked ? undefined : memory?.bookingStatus ? undefined : lastWidget(msgs, 'done');
    return booked || Boolean(done && /booked|confirmed/i.test(done.title)) || typeof memory?.enquiry === 'string';
  }
  if (x.t.id === 'knowledge') return msgs.some(m => m.from === 'bot' && m.widget && ['sources', 'compare', 'data', 'policy', 'options'].includes(m.widget.type) && !m.trace?.failed);
  if (x.t.id === 'shopify') return Boolean(lastWidget(msgs, 'products') || lastWidget(msgs, 'cart')?.items.length);
  if (playgroundKind(x.t) === 'approval' && isOn(x.t, x.caps, 'quote')) return d?.kind === 'approval' && d.quoteRun?.status === 'drafted';
  if (playgroundKind(x.t) === 'approval') return d?.kind === 'approval' && ['approved', 'executed'].includes(d.requestRun?.status ?? '');
  return (d?.kind === 'workflow' || d?.kind === 'document' || d?.kind === 'intelligence') && Boolean(d.run && heroOf(d));
}
