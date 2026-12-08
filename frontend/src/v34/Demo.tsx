import { EnquiryCard } from './Enquiry';
import { PUBLIC_APP_URL } from '../brand';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, Check, CirclePause, CirclePlay, Database, FileText, Link2, Lock, RotateCcw, ShoppingBag, WandSparkles } from 'lucide-react';
import type { Template } from '@agentkit/domain';
import { act, startDemo, tourFor, type Chip, type DemoClient, type DemoContext, type DemoState, type Msg, type Widget } from '@agentkit/domain';
import { ExecutionCanvas, type View } from './Diagram';
import type { SiteRead } from '@agentkit/domain';
import { starterMessagesFor } from '@agentkit/domain';
import { reduceMotion } from './ui';

export type DemoProps = {
  t: Template; client: DemoClient; caps: string[]; assistantName: string; approval: boolean;
  variant?: 'stage' | 'compact' | 'immersive'; site?: SiteRead; share?: string; onInteract?: () => void;
  /** Shows the execution canvas beside the demo. */
  canvas?: boolean; view?: View; onView?: (v: View) => void;
  /** Keeps the conversation when the user switches away and back. */
  memoryKey?: string;
  /** Incrementing this number starts the guided walkthrough. */
  play?: number; onTourDone?: () => void;
  /** Starts the guided walkthrough once, as soon as the demo appears. */
  autoplay?: boolean;
};

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Quote({ w }: { w: Extract<Widget, { type: 'quote' }> }) {
  const subtotal = w.lines.reduce((n, l) => n + l.qty * l.price, 0);
  const off = w.discount ? subtotal * w.discount / 100 : 0;
  return <div className="w w-quote">
    <div className="wq-head"><span><FileText size={15}/><strong>{w.title}</strong></span><em>{w.status}</em></div>
    <small>{w.customer}</small>
    <table><thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Unit</th><th scope="col">Total</th></tr></thead>
      <tbody>{w.lines.map(l => <tr key={l.sku}><th scope="row"><strong>{l.item}</strong><small>{l.sku}</small></th><td>{l.qty}</td><td>{money(l.price)}</td><td>{money(l.qty * l.price)}</td></tr>)}</tbody></table>
    <dl className="wq-sum">
      <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
      {w.discount ? <div className="disc"><dt>Discount · {w.discount}%</dt><dd>−{money(off)}</dd></div> : null}
      <div className="total"><dt>Total</dt><dd>{money(subtotal - off)}</dd></div>
    </dl>
    <small className="w-source">{w.note}</small>
  </div>;
}

const memory = new Map<string, { key: string; state: DemoState }>();

/** The public interactive experience. `by` is the agency's name for the page header (D28). */
export function shareLink(t: Template, client: DemoClient, caps: string[], approval: boolean, rules?: Record<string, number>, by?: string) {
  const q = new URLSearchParams({ n: client.name, h: client.host, k: client.kind, c: caps.join(','), a: approval ? '1' : '0' });
  if (by?.trim()) q.set('by', by.trim().slice(0, 80));
  const set = Object.entries(rules ?? {}).filter(([, v]) => Number.isFinite(v));
  if (set.length) q.set('r', set.map(([k, v]) => k + ':' + v).join(','));
  return PUBLIC_APP_URL + '/share/' + t.id + '?' + q.toString();
}

export function labelFor(messages: Msg[], action: string) {
  for (const m of [...messages].reverse()) {
    const chip = m.chips?.find(c => c.action === action);
    if (chip) return chip.label;
    const w = m.widget;
    if (w?.type === 'slots') { const s = w.slots.find(x => x.action === action); if (s) return s.label; }
    if (w?.type === 'confirm' && w.confirm.action === action) return w.confirm.label;
  }
  return undefined;
}

export function Card({ w, spent, run, ctx }: { ctx?: DemoContext; w: Widget; spent?: boolean; run: (c: Chip) => void }) {
  switch (w.type) {
    case 'enquiry': return ctx ? <EnquiryCard ctx={ctx} initial={w.values} disabled={spent} run={input => run({ action: input.action!, label: input.label! })}/> : null;
    case 'slots': return <div className="w w-slots"><small>{w.title}</small><div>{w.slots.map(s => <button key={s.action} disabled={spent} onClick={() => run({ label: s.label + ' ' + s.detail, action: s.action })}><strong>{s.label}</strong><span>{s.detail}</span></button>)}</div></div>;
    case 'confirm': return <div className="w w-confirm"><strong>{w.title}</strong><dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="w-actions"><button className="btn-primary sm" disabled={spent} onClick={() => run(w.confirm)}>{w.confirm.label}</button><button className="btn-ghost sm" disabled={spent} onClick={() => run(w.cancel)}>{w.cancel.label}</button></div></div>;
    case 'done': return <div className="w w-done"><strong><Check size={15}/>{w.title}</strong><dl>{w.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><small>{w.note}</small></div>;
    case 'products': return <div className="w w-products"><div className="product-row">{w.products.map(p => <div className="product" key={p.title}>
      <div className="product-img">{p.image ? <img src={p.image + (p.image.includes('?') ? '&' : '?') + 'width=240'} alt="" loading="lazy" referrerPolicy="no-referrer"/> : <ShoppingBag size={22} aria-hidden="true"/>}</div>
      <strong>{p.title}</strong><span>{p.price || 'Price on site'}</span>{p.detail && <small>{p.detail}</small>}
      {w.showStock && p.available !== undefined && <small className={p.available ? 'in' : 'out'}>{p.available ? 'In stock' : 'Sold out'}</small>}
      {p.action && <button className="btn-ghost sm" disabled={spent} onClick={() => run({ label: 'Add ' + p.title + ' to cart', action: p.action! })}>Add to cart</button>}
    </div>)}</div><small className="w-source">{w.source}</small></div>;
    case 'compare': return <div className="w w-table"><table><thead><tr>{w.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{w.rows.map(([label, ...cells]) => <tr key={label}><th scope="row">{label}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>;
    case 'cart': return <div className="w w-cart"><strong><ShoppingBag size={15}/> Cart</strong>{w.items.map(i => <div key={i.title} className="cart-line"><span>{i.title}</span><span>{i.price}</span></div>)}<button className="btn-primary sm" disabled>Continue to checkout</button><small>{w.note}</small></div>;
    case 'sources': return <div className="w w-sources">{w.sources.map(s => <blockquote key={s.title}><cite>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</cite><p>{s.excerpt}</p></blockquote>)}</div>;
    case 'table': return <div className="w w-table"><small>{w.title}</small><table><tbody>{w.rows.map((r, i) => <tr key={i} className={r.tone ? 'tone-' + r.tone : ''}>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>{w.note && <small className="w-source">{w.note}</small>}</div>;
    case 'draft': return <div className="w w-draft"><small>To {w.to}</small><strong>{w.subject}</strong><p>{w.body}</p><small className="w-source">{w.note}</small></div>;
    case 'checklist': return <div className="w w-check"><small>{w.title} · {w.items.filter(i => i.done).length} of {w.items.length}</small><ul>{w.items.map(i => <li key={i.label} className={i.done ? 'done' : ''}><span aria-hidden="true">{i.done ? <Check size={13}/> : null}</span>{i.label}<span className="sr-only">{i.done ? ' (done)' : ' (missing)'}</span></li>)}</ul></div>;
    case 'metrics': return <div className="w w-metrics"><small>{w.title}</small><table><tbody>{w.rows.map(r => <tr key={r.label} className={r.flag ? 'tone-flag' : ''}><th scope="row">{r.label}</th><td>{r.value}</td><td className={/^[−-]/.test(r.change) ? 'neg' : 'pos'}>{r.change}</td></tr>)}</tbody></table><small className="w-source">{w.source}</small></div>;
    case 'route': return <div className="w w-route"><small>{w.title}</small><ol>{w.steps.map(s => <li key={s.who} className={s.active ? 'active' : s.status === 'Approved' ? 'done' : ''}><strong>{s.who}</strong><span>{s.status}</span></li>)}</ol></div>;
    case 'notice': return <div className="w w-notice" role="note">{w.text}</div>;
    case 'data': return <div className="w w-table w-data"><small>{w.title}</small><table><thead><tr>{w.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{w.rows.map((r, i) => <tr key={i} className={r.tone ? 'tone-' + r.tone : ''}>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
      <small className="w-source"><Database size={12}/> {w.source}</small>{w.note && <small className="w-source">{w.note}</small>}</div>;
    case 'quote': return <Quote w={w}/>;
  }
}

export function Chat({ ctx, state, shown, run, placeholder, compact, immersive, typing, onInspect, inspected }: { ctx: DemoContext; state: DemoState; shown: number; run: (input: { action?: string; text?: string; label?: string }) => void; placeholder: string; compact?: boolean; immersive?: boolean; typing: boolean; onInspect?: (id: number) => void; inspected?: number }) {
  const [text, setText] = useState('');
  const fills = useRef(0);
  const samples = starterMessagesFor(ctx.t.id, ctx.caps);
  const log = useRef<HTMLDivElement>(null);
  const visible = state.messages.slice(0, shown);
  const last = visible.at(-1);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: reduceMotion() ? 'auto' : 'smooth' }); }, [shown, typing]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || typing) return;
    run({ text: text.trim() });
    setText('');
  }
  const hello = immersive && visible.length === 1 && !typing;
  return <div className={'chat' + (compact ? ' compact' : '') + (immersive ? ' immersive' : '')}>
    {!immersive && <div className="chat-head"><span className="avatar" aria-hidden="true">{ctx.assistantName.trim().charAt(0).toUpperCase() || 'A'}</span><div><strong>{ctx.assistantName || 'Assistant'}</strong><small>{ctx.client.name}</small></div></div>}
    {hello ? <div className="imm-hello">
      <span className="avatar lg" aria-hidden="true">{ctx.assistantName.trim().charAt(0).toUpperCase() || 'A'}</span>
      <h2>{visible[0].text}</h2>
      {visible[0].chips && <div className="chips imm-starters">{visible[0].chips.map((c, i) => <button key={c.action + c.label} style={{ ['--i' as string]: i }} onClick={() => run({ action: c.action, label: c.label })}>{c.label}<ArrowUp size={15} aria-hidden="true"/></button>)}</div>}
    </div> : <div className="chat-log" ref={log} role="log" aria-live="polite" aria-label="Conversation">
      {visible.map(m => <div key={m.id} className={'msg ' + m.from}>
        {m.text && <p>{m.text}</p>}
        {m.widget && <Card ctx={ctx} w={m.widget} spent={m.spent || typing} run={c => run({ action: c.action, label: c.label })}/>}
        {onInspect && m.trace && <button type="button" className={'how-link' + (inspected === m.trace.id ? ' on' : '')} onClick={() => onInspect(m.trace!.id)}>{inspected === m.trace.id ? 'Shown on the right' : 'How this worked'}</button>}
      </div>)}
      {typing && <div className="msg bot typing" aria-label="Assistant is typing"><span/><span/><span/></div>}
    </div>}
    {!typing && !hello && last?.chips && <div className="chips">{last.chips.map(c => <button key={c.action + c.label} onClick={() => run({ action: c.action, label: c.label })}>{c.label}</button>)}</div>}
    <form className="composer" onSubmit={submit}><input value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label="Type a message"/>
      {samples.length > 0 && <button type="button" className="fill-mini" title="Suggest a message" aria-label="Suggest a message to try" onClick={() => { setText(samples[fills.current++ % samples.length]); }}><WandSparkles size={15}/></button>}
      <button aria-label="Send message" disabled={!text.trim() || typing}><ArrowUp size={16}/></button></form>
  </div>;
}

export function Demo({ t, client, caps, assistantName, approval, variant = 'stage', site, share, onInteract, canvas, view: viewProp, onView, memoryKey, play: playSignal, onTourDone, autoplay }: DemoProps) {
  const ctx: DemoContext = useMemo(() => ({ t, client, caps, assistantName: assistantName.trim() || 'Assistant', approval }), [t, client.name, client.kind, client.host, client.products?.length, caps.join(','), assistantName, approval]);
  const configKey = [t.id, client.name, client.kind, [...caps].sort().join(','), approval, assistantName.trim()].join('|');
  const remembered = memoryKey ? memory.get(memoryKey) : undefined;
  const [state, setStateRaw] = useState(() => remembered?.key === configKey ? remembered.state : startDemo(ctx));
  const setState = (next: DemoState) => { setStateRaw(next); if (memoryKey) memory.set(memoryKey, { key: configKey, state: next }); };
  const [shown, setShown] = useState(() => remembered?.key === configKey ? remembered.state.messages.length : 1);
  const [ownView, setOwnView] = useState<View>('business');
  const view = viewProp ?? ownView;
  const [failNext, setFailNext] = useState(false);
  const [inspected, setInspected] = useState<number>();
  const [typing, setTyping] = useState(false);
  const [tour, setTour] = useState<{ playing: boolean; step: number } | null>(null);
  const [updated, setUpdated] = useState(false);
  const [copied, setCopied] = useState('');
  const [drawer, setDrawer] = useState(false);
  const shownKey = useRef(configKey);
  const timer = useRef<number>();
  const steps = useMemo(() => tourFor(t.id, ctx).filter(s => approval || !s.action.startsWith('confirm:')), [ctx, approval]);

  useEffect(() => {
    if (shownKey.current === configKey) return;
    shownKey.current = configKey;
    clearTimeout(timer.current);
    setState(startDemo(ctx)); setShown(1); setTyping(false); setTour(null); setUpdated(true);
    const off = window.setTimeout(() => setUpdated(false), 2200);
    return () => clearTimeout(off);
  }, [configKey]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function run(input: { action?: string; text?: string; label?: string }, fromTour = false) {
    if (typing) return;
    if (!fromTour) setTour(null);
    onInteract?.();
    const next = act(ctx, state, input, { fail: failNext });
    if (failNext && next.traces.at(-1)?.failed) setFailNext(false);
    setInspected(undefined);
    let userIndex = next.messages.length - 1;
    while (userIndex >= 0 && next.messages[userIndex].from !== 'user') userIndex--;
    setState(next);
    if (reduceMotion()) { setShown(next.messages.length); return; }
    setShown(userIndex + 1);
    setTyping(true);
    timer.current = window.setTimeout(() => { setTyping(false); setShown(next.messages.length); }, 650);
  }

  useEffect(() => {
    if (!tour?.playing || typing) return;
    if (tour.step >= steps.length) { setTour({ playing: false, step: tour.step }); onTourDone?.(); return; }
    const id = window.setTimeout(() => {
      const step = steps[tour.step];
      run({ action: step.action, label: labelFor(state.messages, step.action) ?? step.label }, true);
      setTour({ playing: true, step: tour.step + 1 });
    }, tour.step === 0 ? 700 : 1700);
    return () => clearTimeout(id);
  }, [tour, typing]);

  function reset() { clearTimeout(timer.current); setState(startDemo(ctx)); setShown(1); setTyping(false); setTour(null); setInspected(undefined); }
  const lastPlay = useRef(playSignal);
  useEffect(() => { if (playSignal !== undefined && playSignal !== lastPlay.current) { lastPlay.current = playSignal; play(); } }, [playSignal]);
  useEffect(() => { if (autoplay) play(); }, []);
  function play() {
    if (tour && !tour.playing && tour.step < steps.length && tour.step > 0) { setTour({ ...tour, playing: true }); return; }
    clearTimeout(timer.current); setState(startDemo(ctx)); setShown(1); setTyping(false); setTour({ playing: true, step: 0 });
  }
  async function copy() {
    const url = shareLink(t, client, caps, approval);
    try { await navigator.clipboard.writeText(url); setCopied('Link copied. It opens this demo wherever this prototype is running.'); }
    catch { setCopied('Copy this link: ' + url); }
  }

  const caption = tour && tour.step > 0 ? steps[Math.min(tour.step, steps.length) - 1]?.caption : '';
  const placeholder = t.surface === 'chatgpt' ? 'Ask ' + client.name + ' anything' : 'Type a message';
  const visibleTraces = state.messages.slice(0, shown).filter(m => m.trace).map(m => m.trace!);
  const trace = visibleTraces.find(x => x.id === inspected) ?? visibleTraces.at(-1);
  const session = { turns: visibleTraces.length, input: visibleTraces.reduce((n, x) => n + x.tokens.input, 0), output: visibleTraces.reduce((n, x) => n + x.tokens.output, 0) };
  const chat = <Chat ctx={ctx} state={state} shown={shown} run={run} placeholder={placeholder} compact={variant === 'compact'} typing={typing} onInspect={canvas ? setInspected : undefined} inspected={canvas ? trace?.id : undefined}/>;
  const exec = canvas && <ExecutionCanvas t={t} trace={typing ? undefined : trace} view={view} onView={v => { setOwnView(v); onView?.(v); }} failNext={failNext} onFailNext={setFailNext} count={visibleTraces.length} session={session} caps={caps}/>;
  const controls = <div className="demo-controls">
    {tour?.playing ? <button className="btn-ghost sm" onClick={() => setTour({ ...tour, playing: false })}><CirclePause size={16}/> Pause</button>
      : <button className="btn-ghost sm" onClick={play}><CirclePlay size={16}/> {tour && tour.step >= steps.length ? 'Replay walkthrough' : tour && tour.step > 0 ? 'Resume walkthrough' : 'Play guided walkthrough'}</button>}
    {tour && <span className="tour-progress" aria-live="polite">{tour.step >= steps.length && !tour.playing ? 'Walkthrough complete' : `Step ${Math.max(1, tour.step)} of ${steps.length}`}{caption && <> · {caption}</>}</span>}
    <span className="spacer"/>
    {updated && <span className="updated" role="status">Preview updated</span>}
    <button className="btn-ghost sm icon" onClick={reset} aria-label="Restart demo" title="Restart demo"><RotateCcw size={15}/></button>
    {share !== undefined && <button className="btn-ghost sm" onClick={copy}><Link2 size={15}/> Share demo</button>}
  </div>;
  if (variant === 'immersive') {
    const inspect = (id: number) => { setInspected(id); setDrawer(true); };
    return <section className={'demo immersive' + (drawer ? ' with-exec' : '')} aria-label="Interactive demo" style={{ ['--hue' as string]: t.hue }}>
      <div className="imm-bar">
        {tour?.playing ? <button className="btn-ghost sm" onClick={() => setTour({ ...tour, playing: false })}><CirclePause size={16}/> Pause</button>
          : <button className="btn-ghost sm" onClick={play}><CirclePlay size={16}/> {tour && tour.step >= steps.length ? 'Replay walkthrough' : tour && tour.step > 0 ? 'Resume walkthrough' : 'Play guided walkthrough'}</button>}
        {tour && <span className="tour-progress" aria-live="polite">{tour.step >= steps.length && !tour.playing ? 'Walkthrough complete' : `Step ${Math.max(1, tour.step)} of ${steps.length}`}</span>}
        <span className="spacer"/>
        <button className="btn-ghost sm icon" onClick={reset} aria-label="Restart demo" title="Restart demo"><RotateCcw size={15}/></button>
        <button type="button" className={'btn-ghost sm' + (drawer ? ' on' : '')} aria-pressed={drawer} onClick={() => setDrawer(!drawer)}>Technical details</button>
      </div>
      <div className="imm-split">
        <Chat ctx={ctx} state={state} shown={shown} run={run} placeholder={placeholder} immersive typing={typing} onInspect={inspect} inspected={drawer ? trace?.id : undefined}/>
        {drawer && <aside className="imm-drawer" aria-label="Technical details">
          <ExecutionCanvas t={t} trace={typing ? undefined : trace} view={view} onView={v => { setOwnView(v); onView?.(v); }} failNext={failNext} onFailNext={setFailNext} count={visibleTraces.length} session={session} caps={caps}/>
        </aside>}
      </div>
    </section>;
  }
  if (variant === 'compact') return <section className="demo compact" aria-label="Interactive demo" style={{ ['--hue' as string]: t.hue }}>{chat}{controls}{copied && <p className="copied" role="status">{copied}</p>}</section>;

  const hero = site && site.status === 'read' ? { title: site.description || site.title || client.name, note: site.prepared ? 'Illustrative sample business' : 'Text from their homepage' } : undefined;
  return <section className={'demo' + (canvas ? ' with-exec' : '')} aria-label="Interactive demo" style={{ ['--hue' as string]: t.hue }}>
    {controls}
    <div className="demo-split"><div className={'surface surface-' + t.surface}>
      {t.surface === 'website' && <>
        <div className="browser-bar"><span className="dots" aria-hidden="true"><i/><i/><i/></span><span className="address"><Lock size={11}/>{client.host || 'client-website.com'}</span></div>
        <div className="site">
          <div className="site-nav"><strong>{client.name}</strong><span aria-hidden="true">Services · About · Contact</span></div>
          <div className="site-hero">{hero ? <><p className="site-title">{hero.title}</p><small>{hero.note}</small></> : <><p className="site-title">{client.name}</p><small>Placeholder page. The assistant is what this demo shows.</small></>}</div>
          <div className="dock">{chat}</div>
        </div>
      </>}
      {t.surface === 'chatgpt' && <div className="gpt">
        <div className="gpt-top"><strong>ChatGPT</strong><span className="app-pill">{client.name} app</span><small>Simulated surface</small></div>
        {chat}
      </div>}
      {(t.surface === 'internal' || t.surface === 'console') && <div className="app-window">
        <aside aria-hidden="true"><strong>{client.name}</strong><span className="active">{t.surface === 'console' ? 'Campaigns' : assistantName || 'Assistant'}</span><span>{t.surface === 'console' ? 'Contacts' : 'Policies'}</span><span>{t.surface === 'console' ? 'Results' : 'Requests'}</span></aside>
        {chat}
      </div>}
    </div>{exec}</div>
    {copied && <p className="copied" role="status">{copied}</p>}
  </section>;
}
