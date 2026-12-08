import { CalendarDays, Check, CircleAlert, FileText, MailCheck, ShieldCheck, ShoppingBag, TrendingDown, TrendingUp, UserRound } from 'lucide-react';
import { SuccessMark } from './Craft';
import { isOn, playgroundKind, type Template } from '@agentkit/domain';
import { insuranceProfile } from '@agentkit/domain';
import { enquiryForm, type DemoClient, type DemoContext, type Msg, type Trace, type Widget } from '@agentkit/domain';
import { scenarioOf } from '@agentkit/domain';
import { heroOf, type PlaygroundData } from './Playground';
import { formatMetric, quoteDefaults, quoteTotals, type SandboxContext } from '@agentkit/domain';
import { storyFor } from '@agentkit/domain';

/**
 * The business object each template produces, drawn as the thing itself: a booked consultation and lead profile, a cited
 * answer, a quotation, an approval record, a validated checklist, a follow-up list, a briefing or product picks.
 * Everything shown comes from the sandbox run. Without a run, the same object is drawn empty and labelled as not run.
 */

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

const lastWidget = <T extends Widget['type']>(msgs: Msg[], type: T) => [...msgs].reverse().find(m => m.widget?.type === type)?.widget as Extract<Widget, { type: T }> | undefined;

/** `outcome`: the celebratory view in the outcome scene, which leaves out empty fields; the full record stays in the product. */
export function ArtifactView({ x, d, compact, outcome }: { x: SandboxContext; d?: PlaygroundData; compact?: boolean; outcome?: boolean }) {
  const { ran, node } = artifactOf(x, d, outcome);
  return <figure className={'af-wrap' + (ran ? ' ran' : ' prepared') + (compact ? ' compact' : '')} style={{ ['--hue' as string]: x.t.hue }}>
    <figcaption className="af-label">{ran ? 'Result from your session · sample data' : 'Prepared preview · not run'}</figcaption>
    {node}
  </figure>;
}

export function artifactOf(x: SandboxContext, d?: PlaygroundData, outcome?: boolean): { ran: boolean; node: JSX.Element } {
  const kind = playgroundKind(x.t);
  if (x.t.id === 'leads') return leadArtifact(x, d?.kind === 'chat' ? d.chat.messages : [], d?.kind === 'chat' ? d.chat.memory : undefined, outcome);
  if (x.t.id === 'knowledge') return answerArtifact(x, d?.kind === 'chat' ? d.chat.messages : []);
  if (x.t.id === 'shopify') return shopArtifact(x, d?.kind === 'chat' ? d.chat.messages : []);
  if (kind === 'approval' && isOn(x.t, x.caps, 'quote')) return quoteArtifact(x, d);
  if (kind === 'approval') return requestArtifact(x, d);
  if (d?.kind === 'workflow' && d.run && heroOf(d)) return { ran: true, node: <div className="af af-list">
    <header className="af-head"><MailCheck size={16} aria-hidden="true"/><strong>{d.run.eligible.length} follow-ups, by priority</strong><span className={'af-badge' + (d.run.status === 'queued' ? ' ok sm34-badge' : '')}>{d.run.status === 'queued' ? <><SuccessMark size={16}/> Approved</> : 'Waiting for approval'}</span></header>
    <ul>{d.run.eligible.slice(0, 4).map(c => <li key={c.name}><span className="af-avatar sm" aria-hidden="true">{c.name.split(' ').map(w => w[0]).join('')}</span><span>{c.name}</span><em>{c.months} months · {c.last}</em></li>)}</ul>
    {d.run.excluded.length > 0 && <p className="af-foot"><ShieldCheck size={13} aria-hidden="true"/>{d.run.excluded.length} left out for consent</p>}
  </div> };
  if (d?.kind === 'document' && d.run && heroOf(d)) return { ran: true, node: <div className="af af-list">
    <header className="af-head"><FileText size={16} aria-hidden="true"/><strong>Onboarding checklist</strong><span className={'af-badge' + (d.run.done === d.run.total ? ' ok' : '')}>{d.run.done} of {d.run.total} complete</span></header>
    <ul>{d.run.results.slice(0, 5).map(r => { const ok = r.provided && !r.issues.length; return <li key={r.id} className={ok ? 'ok' : 'flag'}>{ok ? <Check size={14} aria-hidden="true"/> : <CircleAlert size={14} aria-hidden="true"/>}<span>{r.label}</span><em>{r.issues[0] ?? (r.provided ? 'Valid' : 'Missing')}</em></li>; })}</ul>
  </div> };
  if (d?.kind === 'intelligence' && d.run && heroOf(d)) return { ran: true, node: <div className="af af-brief">
    <header className="af-head"><FileText size={16} aria-hidden="true"/><strong>Briefing · last {d.run.input.days} days</strong>{d.run.flags.length > 0 && <span className="af-badge">{d.run.flags.length} flagged</span>}</header>
    <div className="af-kpis">{d.run.kpis.slice(0, 4).map(k => { const s = d.run!.series.find(v => v.id === k.id); const max = Math.max(...(s?.values ?? [1])); return <div key={k.id} className="af-kpi">
      <small>{k.label}</small><strong>{formatMetric(k.unit, k.value)}</strong>
      <span className={k.change >= 0 ? 'up' : 'down'}>{k.change >= 0 ? <TrendingUp size={12} aria-hidden="true"/> : <TrendingDown size={12} aria-hidden="true"/>}{Math.abs(k.change).toFixed(0)}%</span>
      {s && <i className="af-spark" aria-hidden="true">{s.values.slice(-14).map((v, i) => <b key={i} style={{ height: Math.max(8, v / max * 100) + '%' }}/>)}</i>}
    </div>; })}</div>
  </div> };
  const story = storyFor(x.t, x.caps);
  return { ran: false, node: <div className="af af-empty"><header className="af-head"><FileText size={16} aria-hidden="true"/><strong>{story.artifact}</strong></header><p>{story.action}, and the {story.artifact.toLowerCase()} appears here.</p></div> };
}

function leadArtifact(x: SandboxContext, msgs: Msg[], memory?: Record<string, string | number | boolean>, outcome?: boolean) {
  const booked = memory?.bookingStatus === 'booked';
  const cancelled = memory?.bookingStatus === 'cancelled';
  const enquiry: Record<string, string> | undefined = typeof memory?.enquiry === 'string' ? Object.fromEntries(memory.enquiry.split(';').map(v => v.split('='))) : undefined;
  const currentLines = booked && memory?.booking ? JSON.parse(String(memory.booking)) as [string, string][] : undefined;
  const done = currentLines ? { type: 'done' as const, title: 'Consultation booked', lines: currentLines, note: 'Sandbox only' } : memory?.bookingStatus ? undefined : lastWidget(msgs, 'done');
  const ran = Boolean(done && /booked|confirmed/i.test(done.title));
  const ctx: DemoContext = { t: x.t, client: x.client, caps: x.caps, assistantName: '', approval: x.approval };
  const form = enquiryForm(ctx);
  const line = (k: string) => done?.lines.find(([key]) => key === k)?.[1];
  const insured = x.client.kind === 'insurance';
  const when = (line('Consultation') ?? line('When') ?? '').split(' · ')[0];
  const [day, time] = when.split(' ');
  const who = (line('Advisor') ?? line('With') ?? '').split(', ');
  const fallback = (id: string) => { const f = form.find(v => v.id === id); return f?.options.find(o => o.value === f.value)?.label ?? f?.value ?? ''; };
  const rows: [string, string][] = ran
    ? (insured ? ['Cover', 'Cover amount', 'Priorities', 'City'] : ['Service', 'Customer']).map(k => [k, line(k) ?? '—'] as [string, string])
    : insured ? [['Cover', fallback('cover')], ['Cover amount', fallback('sum')], ['City', fallback('city')]] : [['Service', fallback('service')], ['Customer', fallback('visited')]];
  if (enquiry && insured) rows.splice(0, rows.length, ...insuranceProfile(enquiry));
  else if (enquiry) {
    const label = (id: string) => { const field = form.find(v => v.id === id); return (enquiry[id] || '').split(',').map(v => field?.options.find(o => o.value === v)?.label ?? v).join(', '); };
    rows.splice(0, rows.length, ['Cover', label('cover') + (['family','parents'].includes(enquiry.cover) ? ' · ' + enquiry.members + ' people' : '')], ['Cover amount', label('sum')], ['Priorities', label('needs') || 'Not specified'], ['City', label('city')]);
  }
  return { ran: ran || Boolean(enquiry), node: <div className="af af-lead">
    <div className={'af-ticket' + (ran ? '' : ' is-empty')}>
      <div className="af-cal" aria-hidden="true"><small>{ran ? day : '—'}</small><strong>{ran ? time : <CalendarDays size={18}/>}</strong></div>
      <div className="af-ticket-text"><small>{ran ? done!.title : cancelled ? 'Consultation cancelled' : 'No time booked yet'}</small><strong>{ran ? who[0] : insured ? 'Advisor consultation' : 'Appointment'}</strong><span>{ran ? (who[1] ? who[1] + ' · ' : '') + (insured ? '20 min · phone' : '') : cancelled ? 'Requirements retained · no active appointment' : 'Booked once the visitor confirms'}</span></div>
      {ran && <span className="af-badge ok sm34-badge"><SuccessMark size={16}/> Confirmed</span>}
    </div>
    <div className="af-profile">
      <header><span className="af-avatar" aria-hidden="true"><UserRound size={16}/></span><div><strong>{enquiry ? 'Current enquiry' : ran ? 'New lead' : 'Lead profile'}</strong><small>From the website · sample</small></div>{ran && line('Lead score') && <span className="af-score">{line('Lead score')}</span>}</header>
      <dl>{rows.filter(([, v]) => !outcome || !/^(Not specified|—)$/.test(v)).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  </div> };
}

function answerArtifact(x: SandboxContext, msgs: Msg[]) {
  const answerAt = msgs.map((m, i) => ({ m, i })).reverse().find(({ m }) => m.from === 'bot' && m.widget && ['sources', 'compare', 'data', 'policy', 'options'].includes(m.widget.type) && !m.trace?.failed);
  const lastDone = [...msgs].reverse().find(m => m.widget?.type === 'done')?.widget as Extract<Widget, { type: 'done' }> | undefined;
  const follow = lastDone && !/cancel/i.test(lastDone.title) ? lastDone : undefined;
  if (!answerAt) {
    const story = storyFor(x.t, x.caps);
    return { ran: false, node: <div className="af af-answer is-empty"><p className="af-q">{isOn(x.t, x.caps, 'policy') ? '“Is maternity covered on a family floater plan?”' : 'Ask a question'}</p><p className="af-a muted">{story.action}. The answer appears here with its sources.</p></div> };
  }
  const { m, i } = answerAt;
  const q = [...msgs.slice(0, i)].reverse().find(u => u.from === 'user')?.text;
  const w = m.widget!;
  return { ran: true, node: <div className="af af-answer">
    {q && <p className="af-q">“{q}”</p>}
    <p className="af-a">{m.text}</p>
    {w.type === 'policy' && <ul className="af-points">{w.points.slice(0, 4).map(p => <li key={p.label} className={p.you ? 'you' : ''}><strong>{p.label}</strong><span>{p.detail}</span></li>)}</ul>}
    {w.type === 'options' && <ul className="af-points">{w.options.map(o => <li key={o.id} className={o.id === w.chosen ? 'you' : ''}><strong>{o.title}</strong><span>{o.points[0]}</span></li>)}</ul>}
    {(w.type === 'policy' || w.type === 'options') && <ol className="af-cites">{w.sources.slice(0, 2).map((s, n) => <li key={s.title}><b aria-hidden="true">{n + 1}</b><div><strong>{s.title}</strong></div></li>)}</ol>}
    {w.type === 'sources' && <ol className="af-cites">{w.sources.map((s, n) => <li key={s.title}><b aria-hidden="true">{n + 1}</b><div><strong>{s.title}</strong><span>{s.excerpt}</span></div></li>)}</ol>}
    {w.type === 'compare' && <table className="af-table"><thead><tr>{w.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}</tr></thead><tbody>{w.rows.slice(0, 4).map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody></table>}
    {w.type === 'data' && <table className="af-table"><thead><tr>{w.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{w.rows.slice(0, 3).map((r, n) => <tr key={n} className={r.tone ? 'tone-' + r.tone : ''}>{r.cells.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table>}
    {follow && <p className="af-follow"><Check size={13} aria-hidden="true"/>{follow.title}</p>}
  </div> };
}

function shopArtifact(_x: SandboxContext, msgs: Msg[]) {
  const products = lastWidget(msgs, 'products');
  const latest = lastWidget(msgs, 'cart');
  const cart = latest?.items.length ? latest : undefined;
  if (!products && !cart) return { ran: false, node: <div className="af af-empty"><header className="af-head"><ShoppingBag size={16} aria-hidden="true"/><strong>Product recommendations</strong></header><p>Ask for a recommendation and the picks appear here, with stock checked.</p></div> };
  return { ran: true, node: <div className="af af-shop">
    {products && <div className="af-products">{products.products.slice(0, 3).map(p => <div key={p.title} className="af-product"><span className="af-img" aria-hidden="true">{p.image ? <img src={p.image + (p.image.includes('?') ? '&' : '?') + 'width=200'} alt="" referrerPolicy="no-referrer"/> : <ShoppingBag size={18}/>}</span><strong>{p.title}</strong><span>{p.price}</span>{p.available !== undefined && <small className={p.available ? 'in' : 'out'}>{p.available ? 'In stock' : 'Sold out'}</small>}</div>)}</div>}
    {cart && <p className="af-follow"><ShoppingBag size={13} aria-hidden="true"/>Cart ready · {cart.items.map(i => i.title).join(', ')}</p>}
  </div> };
}

function quoteArtifact(x: SandboxContext, d?: PlaygroundData) {
  const run = d?.kind === 'approval' ? d.quoteRun : undefined;
  const ran = Boolean(run && run.status === 'drafted');
  const input = run ? run.input : quoteDefaults(x);
  const lines = input.lines.filter(l => l.qty > 0);
  const { subtotal, total } = quoteTotals({ ...input, lines });
  const status = !run ? 'Not priced yet' : run.status === 'drafted' ? 'Ready for review' : run.status === 'review' ? 'Waiting for discount approval' : 'Priced';
  return { ran, node: <div className="af af-quote">
    <header className="af-head"><FileText size={16} aria-hidden="true"/><strong>{ran && run!.number ? 'Quotation ' + run!.number : 'Quotation · draft'}</strong><span className={'af-badge' + (ran ? ' ok' : '')}>{status}</span></header>
    <p className="af-for">{input.customer}</p>
    <table className="af-table"><tbody>{lines.slice(0, 4).map(l => <tr key={l.sku}><th scope="row">{l.item}</th><td>{l.qty}</td><td>{money(l.qty * l.price)}</td></tr>)}
      {lines.length > 4 && <tr className="more"><td colSpan={3}>+ {lines.length - 4} more line{lines.length - 4 === 1 ? '' : 's'}</td></tr>}</tbody></table>
    <div className="af-total"><span>Subtotal {money(subtotal)}{input.discount ? ' · ' + input.discount + '% off' : ''}</span><strong>{money(total)}</strong></div>
  </div> };
}

function requestArtifact(_x: SandboxContext, d?: PlaygroundData) {
  const run = d?.kind === 'approval' ? d.requestRun : undefined;
  const ran = Boolean(run && ['approved', 'executed'].includes(run.status));
  const route = run?.route.length ? run.route : [{ name: 'Manager', role: 'Approver', status: 'next' as const }];
  return { ran, node: <div className="af af-list">
    <header className="af-head"><ShieldCheck size={16} aria-hidden="true"/><strong>{run?.id ? run.id + ' · ' + run.input.item : 'Request · not submitted'}</strong><span className={'af-badge' + (ran ? ' ok sm34-badge' : '')}>{ran ? <><SuccessMark size={16}/> {run!.status === 'executed' ? 'Approved and done' : 'Approved'}</> : 'Not decided'}</span></header>
    {run && <p className="af-for">${run.input.amount.toLocaleString('en-US')} · cost centre {run.input.costCentre}</p>}
    <ol className="af-audit">{route.map(a => <li key={a.name} className={'s-' + a.status}><i aria-hidden="true">{a.status === 'approved' ? <Check size={11}/> : null}</i><span>{a.name} · {a.role}</span><em>{a.status}</em></li>)}</ol>
  </div> };
}
