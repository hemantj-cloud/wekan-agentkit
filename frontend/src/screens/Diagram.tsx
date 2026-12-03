import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Bot, Check, ChevronRight, CircleAlert, CircleDashed, Hand, Maximize2, Minus, MousePointer2, Pause, Plus, Server, User, Wrench, Database, MonitorSmartphone, X } from 'lucide-react';
import { enabledCapabilities, requiredIntegrations, type Template } from '@agentkit/domain';
import type { Trace, TraceStep } from '@agentkit/domain';
import { num, published } from '@agentkit/domain';
import { reduceMotion } from './ui';

export type View = 'business' | 'technical';

export function ViewToggle({ view, onView }: { view: View; onView: (v: View) => void }) {
  return <div className="view-toggle" role="radiogroup" aria-label="Level of detail">
    {(['business', 'technical'] as View[]).map(v => <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => onView(v)}>{v === 'business' ? 'Business view' : 'Technical view'}</button>)}
  </div>;
}

const surfaceShort = (t: Template) => ({ website: 'Website chat', chatgpt: 'ChatGPT', internal: 'Internal assistant', console: 'Campaign console' } as const)[t.surface];

type Node = { id: string; col: number; title: string; sub: string; icon: typeof User; dim?: boolean; detail: { label: string; value: string }[]; capability?: string; optional?: boolean };

const W = 172, H = 118, TILE = 60, GAP_X = 60, GAP_Y = 14, PAD = 32, HEAD = 38, GX = 16;

/** Static architecture of a configured template, drawn on a pannable, zoomable canvas. */
export function SolutionDiagram({ t, caps, clientName, view, onView, onToggle, onInteract }: { t: Template; caps: string[]; clientName: string; view: View; onView: (v: View) => void; onToggle?: (capability: string, on: boolean) => void; onInteract?: () => void }) {
  const enabled = new Set(enabledCapabilities(t, caps).map(c => c.id));
  const needed = new Set(requiredIntegrations(t, caps).map(i => i.id));
  const tech = view === 'technical';
  const nodes: Node[] = useMemo(() => {
    const list: Node[] = [
      { id: 'people', col: 0, title: t.users, sub: tech ? 'End users' : 'Ask in their own words', icon: User, detail: [{ label: 'Who', value: t.users }, { label: 'Audience', value: t.audience }] },
      { id: 'channel', col: 1, title: surfaceShort(t), sub: tech ? t.surfaceLabel : 'Where they meet it', icon: MonitorSmartphone, detail: [{ label: 'Surface', value: t.surfaceLabel }, { label: 'For', value: clientName }] },
      { id: 'assistant', col: 2, title: 'AI assistant', sub: tech ? 'LLM client · calls tools over MCP' : 'Understands and decides', icon: Bot, detail: [{ label: 'Role', value: 'Reads the request, chooses which approved tool to use, and writes the reply.' }, { label: 'Model', value: 'Configurable. The estimate defaults to Claude Sonnet.' }] },
      { id: 'mcp', col: 3, title: tech ? 'MCP server' : 'Approved actions', sub: tech ? 'Hosted on NitroStack' : 'Only what it’s allowed to do', icon: Server, detail: [{ label: 'What it is', value: 'The Model Context Protocol server lists the tools the assistant may call, with their inputs and permissions.' }, { label: 'How it runs', value: t.howItRuns }] },
    ];
    for (const c of t.capabilities) {
      const on = enabled.has(c.id);
      list.push({ id: 'cap-' + c.id, col: 4, title: tech ? c.tool : c.name, sub: tech ? (c.calls > 0 ? 'MCP tool · ' + c.calls + ' call' + (c.calls === 1 ? '' : 's') : 'Model step · no tool call') : on ? c.detail : 'Optional · not included', icon: Wrench, dim: !on, capability: c.id, optional: !c.core,
        detail: [{ label: 'Does', value: c.detail }, { label: 'Tested by', value: c.test }, ...(c.consequential ? [{ label: 'Safety', value: 'Waits for a person to confirm.' }] : []), { label: 'Build effort', value: c.hours + ' h' }] });
    }
    for (const i of t.integrations) {
      list.push({ id: 'sys-' + i.id, col: 5, title: i.name, sub: tech ? i.scope : i.examples, icon: Database, dim: !needed.has(i.id), detail: [{ label: 'Examples', value: i.examples }, { label: 'Access needed', value: i.scope }, { label: 'Status', value: needed.has(i.id) ? 'Needed by this configuration' : 'Not needed by this configuration' }] });
    }
    return list;
  }, [t, caps, tech, clientName]);

  const columns = [0, 1, 2, 3, 4, 5].map(col => nodes.filter(n => n.col === col));
  const tallest = Math.max(...columns.map(c => c.length));
  const span = tallest * H + (tallest - 1) * GAP_Y;
  const height = PAD * 2 + HEAD + span + 8;
  const width = PAD * 2 + 6 * W + 5 * GAP_X;
  const pos = new Map<string, { x: number; y: number }>();
  columns.forEach((col, ci) => {
    const total = col.length * H + (col.length - 1) * GAP_Y;
    col.forEach((n, i) => pos.set(n.id, { x: PAD + ci * (W + GAP_X), y: PAD + HEAD + (span - total) / 2 + i * (H + GAP_Y) }));
  });
  const edges: [string, string][] = [['people', 'channel'], ['channel', 'assistant'], ['assistant', 'mcp']];
  for (const c of t.capabilities) { edges.push(['mcp', 'cap-' + c.id]); if (c.needs) edges.push(['cap-' + c.id, 'sys-' + c.needs]); }

  const [selected, setSelected] = useState<string>('');
  const [cam, setCam] = useState({ x: 0, y: 0, k: 1 });
  const [tool, setTool] = useState<'select' | 'hand'>('select');
  const [flowing, setFlowing] = useState(!reduceMotion());
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const fit = () => {
    const el = box.current;
    if (!el) return;
    const k = Math.min(1.1, (el.clientWidth - 24) / width, (el.clientHeight - 128) / height);
    setCam({ k, x: (el.clientWidth - width * k) / 2, y: (el.clientHeight - height * k) / 2 });
  };
  useEffect(() => { fit(); const r = new ResizeObserver(fit); if (box.current) r.observe(box.current); return () => r.disconnect(); }, [width, height]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function zoomAt(f: number, px: number, py: number) {
    setCam(c => { const k = Math.min(2.2, Math.max(0.35, c.k * f)); const r = k / c.k; return { k, x: px - (px - c.x) * r, y: py - (py - c.y) * r }; });
  }
  const zoomCenter = (f: number) => { const el = box.current; if (el) zoomAt(f, el.clientWidth / 2, el.clientHeight / 2); };
  function down(e: ReactPointerEvent) {
    if (tool === 'select' && (e.target as HTMLElement).closest('.d-node')) return;
    drag.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: ReactPointerEvent) {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 3) d.moved = true;
    setCam(c => ({ ...c, x: d.cx + e.clientX - d.x, y: d.cy + e.clientY - d.y }));
  }
  function up() { if (drag.current?.moved) onInteract?.(); drag.current = null; }
  function key(e: React.KeyboardEvent) {
    const step = 40;
    if (e.key === '+' || e.key === '=') zoomCenter(1.15);
    else if (e.key === '-') zoomCenter(1 / 1.15);
    else if (e.key === '0') fit();
    else if (e.key === 'ArrowLeft') setCam(c => ({ ...c, x: c.x + step }));
    else if (e.key === 'ArrowRight') setCam(c => ({ ...c, x: c.x - step }));
    else if (e.key === 'ArrowUp') setCam(c => ({ ...c, y: c.y + step }));
    else if (e.key === 'ArrowDown') setCam(c => ({ ...c, y: c.y - step }));
    else if (e.key === 'Escape') setSelected('');
    else return;
    e.preventDefault();
  }
  const active = (id: string) => {
    if (!selected) return true;
    const chain = new Set([selected]);
    const n = nodes.find(x => x.id === selected);
    if (n?.capability) { chain.add('mcp'); chain.add('assistant'); chain.add('channel'); chain.add('people'); const need = t.capabilities.find(c => c.id === n.capability)?.needs; if (need) chain.add('sys-' + need); }
    if (n?.id.startsWith('sys-')) { for (const c of t.capabilities) if ('sys-' + c.needs === n.id) chain.add('cap-' + c.id); }
    return chain.has(id);
  };
  const sel = nodes.find(n => n.id === selected);
  const selCap = sel?.capability ? t.capabilities.find(c => c.id === sel.capability) : undefined;
  const heads = tech ? ['End users', 'Client surface', 'LLM client', 'MCP server', 'MCP tools', 'Connected systems'] : ['People', 'Channel', 'Assistant', 'Guardrails', 'What it does', 'Their systems'];

  return <div className={'canvas diagram' + (tool === 'hand' ? ' hand' : '')}>
    <div className="canvas-bar">
      <ViewToggle view={view} onView={v => { onView(v); onInteract?.(); }}/>
      <span className="spacer"/>
      <div className="canvas-tools" role="toolbar" aria-label="Canvas tools">
        <button type="button" aria-pressed={tool === 'select'} title="Select (V)" aria-label="Select tool" onClick={() => setTool('select')}><MousePointer2 size={15}/></button>
        <button type="button" aria-pressed={tool === 'hand'} title="Pan (H)" aria-label="Pan tool" onClick={() => setTool('hand')}><Hand size={15}/></button>
        <i aria-hidden="true"/>
        <button type="button" aria-label="Zoom out" onClick={() => zoomCenter(1 / 1.2)}><Minus size={15}/></button>
        <span className="zoom" aria-live="polite">{Math.round(cam.k * 100)}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => zoomCenter(1.2)}><Plus size={15}/></button>
        <button type="button" aria-label="Fit to screen" onClick={fit}><Maximize2 size={14}/></button>
        <button type="button" aria-label={flowing ? 'Pause flow animation' : 'Play flow animation'} onClick={() => setFlowing(!flowing)}>{flowing ? <Pause size={14}/> : <ChevronRight size={15}/>}</button>
      </div>
    </div>
    <div className="canvas-stage" ref={box} tabIndex={0} aria-label={'Solution map for ' + t.name + '. Use arrow keys to pan, plus and minus to zoom, 0 to fit.'} onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="canvas-world" style={{ width, height, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }}>
        {columns.map((col, ci) => {
          if (!col.length) return null;
          const top = pos.get(col[0].id)!.y - HEAD, bottom = pos.get(col[col.length - 1].id)!.y + H;
          return <div key={ci} className={'d-group g-' + ci} style={{ left: PAD + ci * (W + GAP_X) - GX, top, width: W + GX * 2, height: bottom - top + 8 }}><span>{heads[ci]}</span></div>;
        })}
        <svg width={width} height={height} className={'edges' + (flowing ? ' flowing' : '')} aria-hidden="true">
          <defs><marker id="d-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z"/></marker></defs>
          {edges.map(([a, b]) => {
            const p = pos.get(a)!, q = pos.get(b)!;
            const x1 = p.x + (W + TILE) / 2 + 5, y1 = p.y + TILE / 2, x2 = q.x + (W - TILE) / 2 - 6, y2 = q.y + TILE / 2, mx = (x1 + x2) / 2;
            const dim = nodes.find(n => n.id === b)?.dim || nodes.find(n => n.id === a)?.dim;
            return <path key={a + b} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} markerEnd="url(#d-arrow)" className={(dim ? 'dim ' : '') + (active(a) && active(b) ? 'on' : 'off')}/>;
          })}
        </svg>
        {nodes.map(n => { const p = pos.get(n.id)!; const Icon = n.icon; return <button key={n.id} type="button" className={'d-node col-' + n.col + (n.dim ? ' dim' : '') + (selected === n.id ? ' selected' : '') + (active(n.id) ? '' : ' faded')} style={{ left: p.x, top: p.y, width: W, height: H }}
          onClick={() => { setSelected(selected === n.id ? '' : n.id); onInteract?.(); }} aria-pressed={selected === n.id}>
          <span className="d-tile" aria-hidden="true"><i className="port in"/><Icon size={24} strokeWidth={1.75}/><i className="port out"/></span><span className="d-text"><strong>{n.title}</strong><small>{n.sub}</small></span>
        </button>; })}
      </div>
      {!selected && <p className="canvas-hint" aria-hidden="true">Click any box to see what it does · drag to move · ⌘ + scroll to zoom</p>}
    </div>
    {sel && <aside className={'inspector' + (sel.col >= 3 ? ' left' : '')} aria-label={sel.title + ' details'}>
      <div className="inspector-head"><strong>{sel.title}</strong><button className="icon-btn" aria-label="Close details" onClick={() => setSelected('')}><X size={15}/></button></div>
      <dl>{sel.detail.map(d => <div key={d.label}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}</dl>
      {selCap && !selCap.core && onToggle && <button type="button" className={enabled.has(selCap.id) ? 'btn-ghost sm' : 'btn-primary sm'} onClick={() => onToggle(selCap.id, !enabled.has(selCap.id))}>{enabled.has(selCap.id) ? 'Remove from this solution' : 'Add to this solution'}</button>}
      {selCap?.core && <small className="muted">Always included.</small>}
    </aside>}
  </div>;
}

const statusIcon = (s: TraceStep['status']) => s === 'ok' ? <Check size={13}/> : s === 'failed' ? <CircleAlert size={13}/> : s === 'held' ? <Pause size={12}/> : <CircleDashed size={13}/>;
const statusLabel: Record<TraceStep['status'], string> = { ok: 'Done', held: 'Waiting for confirmation', skipped: 'Not included', failed: 'Failed', 'not-run': 'Not run' };

/** Shows how the last message was handled: request, assistant, MCP tool calls, systems, response. */
const tokenCost = (input: number, output: number) => (input * published.models.sonnet.input + output * published.models.sonnet.output) / 1_000_000;
const cents = (n: number) => n < 0.01 ? '<$0.01' : '$' + n.toFixed(n < 1 ? 3 : 2);

export function ExecutionCanvas({ t, trace, view, onView, failNext, onFailNext, count, session, caps }: { t: Template; trace?: Trace; view: View; onView: (v: View) => void; failNext: boolean; onFailNext: (v: boolean) => void; count: number; session?: { turns: number; input: number; output: number }; caps?: string[] }) {
  const systems = caps ? requiredIntegrations(t, caps) : [];
  const [open, setOpen] = useState<number>(-1);
  useEffect(() => setOpen(-1), [trace?.id]);
  const tech = view === 'technical';
  const tools = trace?.steps.filter(s => s.kind === 'tool' && s.status !== 'skipped').length ?? 0;
  return <aside className="exec" aria-label="How it works" aria-live="polite">
    <div className="exec-head"><strong>How it worked</strong><ViewToggle view={view} onView={onView}/></div>
    {!trace ? <div className="exec-empty">
      <div className="exec-chain idle" aria-hidden="true">{['You', surfaceShort(t), 'AI assistant', tech ? 'MCP tools' : 'Approved actions', 'Their systems'].map((x, i) => <span key={x} style={{ animationDelay: i * 0.15 + 's' }}>{x}</span>)}</div>
      <p>Send a message in the demo. Each step the assistant takes appears here as it happens.</p>
    </div> : <div className="exec-body" key={trace.id}>
      <div className="exec-node req"><span className="n-icon"><User size={13}/></span><div><small>{tech ? 'User message' : 'They asked'}</small><strong>“{trace.request}”</strong></div></div>
      <div className="exec-node"><span className="n-icon"><Bot size={13}/></span><div><small>{tech ? 'LLM client · ' + surfaceShort(t) : 'AI assistant'}</small><strong>{tech ? 'Selected ' + tools + ' tool call' + (tools === 1 ? '' : 's') : 'Understood the request'}</strong></div></div>
      {tech && <div className="exec-node"><span className="n-icon"><Server size={13}/></span><div><small>MCP server · hosted on NitroStack</small><strong>{trace.steps.length} step{trace.steps.length === 1 ? '' : 's'}</strong></div></div>}
      <ol className="exec-steps">{trace.steps.map((s, i) => <li key={i} className={'st-' + s.status} style={{ animationDelay: (reduceMotion() ? 0 : i * 0.12) + 's' }}>
        <button type="button" className="exec-step" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
          <span className="st-icon" aria-label={statusLabel[s.status]}>{statusIcon(s.status)}</span>
          <span className="st-text"><strong>{tech ? <code>{s.tool}</code> : s.business}</strong><small>{tech ? (s.kind === 'tool' ? 'MCP tool' : 'Model step') + (s.system ? ' → ' + s.system : '') : s.status === 'ok' ? s.output : statusLabel[s.status]}</small></span>
          {s.system && !tech && <span className="sys-chip">{s.system}</span>}
        </button>
        {open === i && <div className="exec-detail">
          <dl>
            <div><dt>Status</dt><dd>{statusLabel[s.status]}</dd></div>
            <div><dt>Capability</dt><dd>{s.name}</dd></div>
            {s.system && <div><dt>System</dt><dd>{s.system} <small>(simulated)</small></dd></div>}
            {tech && <div><dt>Input</dt><dd><code className="io">{s.input.length ? '{ ' + s.input.map(([k, v]) => k + ': "' + v + '"').join(', ') + ' }' : '{}'}</code></dd></div>}
            <div><dt>{tech ? 'Output' : 'Result'}</dt><dd>{s.output}</dd></div>
          </dl>
        </div>}
      </li>)}
        {!trace.steps.length && <li className="st-ok"><span className="exec-step static"><span className="st-icon"><Check size={13}/></span><span className="st-text"><strong>{tech ? 'No tool calls' : 'Answered directly'}</strong><small>{tech ? 'The model replied without calling a tool' : 'No system needed'}</small></span></span></li>}
      </ol>
      <div className="exec-node out"><span className="n-icon"><MonitorSmartphone size={13}/></span><div><small>{tech ? 'Rendered response' : 'They got'}</small><strong>{trace.response}</strong></div></div>
      {trace.value && <p className={'exec-value' + (trace.failed ? ' failed' : '')}>{trace.failed ? <CircleAlert size={14}/> : <Check size={14}/>}{trace.value}</p>}
      {tech && <p className="exec-meta">≈ {num(trace.tokens.input)} input · {num(trace.tokens.output)} output tokens · ≈ {cents(tokenCost(trace.tokens.input, trace.tokens.output))} <span>estimated</span></p>}
    </div>}
    {(session?.turns || systems.length > 0) && <dl className="exec-usage">
      {systems.length > 0 && <div><dt>Connected systems</dt><dd>{systems.map(i => i.name).join(' · ')} <small>(simulated)</small></dd></div>}
      {session && session.turns > 0 && <div><dt>Consumption so far</dt><dd>{session.turns} turn{session.turns === 1 ? '' : 's'} · ≈ {num(session.input + session.output)} tokens · ≈ {cents(tokenCost(session.input, session.output))} <small>estimated at {published.models.sonnet.label} published rates</small></dd></div>}
    </dl>}
    <div className="exec-foot">
      <label className="fail-toggle"><input type="checkbox" checked={failNext} onChange={e => onFailNext(e.target.checked)}/> Make the next tool call fail</label>
      <small>Simulated trace{count > 1 ? ' · ' + count + ' turns so far' : ''}. No real systems are called; token counts are estimates.</small>
    </div>
  </aside>;
}
