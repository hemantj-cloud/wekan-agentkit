import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Bot, Check, ChevronRight, CircleAlert, CircleDashed, Hand, KeyRound, Maximize2, Minus, MousePointer2, Pause, Plus, Server, ShieldCheck, BadgeCheck, User, Database, MonitorSmartphone, X } from 'lucide-react';
import { defaultValue, enabledCapabilities, requiredIntegrations, type Capability, type Integration, type Template } from '@agentkit/domain';
import { starterMessagesFor } from '@agentkit/domain';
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

type Props = { t: Template; caps: string[]; clientName: string; view: View; onView: (v: View) => void; onToggle?: (capability: string, on: boolean) => void; onInteract?: () => void;
  /** Names the result instead of the illustrative value estimate, for screens that show no economics. */
  artifact?: string };
type Detail = { label: string; value: string };
type Picked = { id: string; title: string; detail: Detail[]; capability?: string };

/** How the configured solution works: a journey for the business view, the architecture for the technical view. */
export function SolutionDiagram(props: Props) {
  const [picked, setPicked] = useState<Picked | null>(null);
  useEffect(() => setPicked(null), [props.view, props.t.id]);
  const pick = (p: Picked) => { setPicked(cur => cur?.id === p.id ? null : p); props.onInteract?.(); };
  const tech = props.view === 'technical';
  return <div className={'canvas diagram ' + (tech ? 'arch' : 'journey')} onKeyDown={e => { if (e.key === 'Escape') setPicked(null); }}>
    {tech ? <Architecture {...props} picked={picked?.id ?? ''} pick={pick}/> : <Journey {...props} picked={picked?.id ?? ''} pick={pick}/>}
    {picked && <Inspector t={props.t} caps={props.caps} picked={picked} close={() => setPicked(null)} onToggle={props.onToggle} left={tech && /^(tool|step|res|sys)-/.test(picked.id)}/>}
  </div>;
}

function Inspector({ t, caps, picked, close, onToggle, left }: { t: Template; caps: string[]; picked: Picked; close: () => void; onToggle?: Props['onToggle']; left?: boolean }) {
  const cap = picked.capability ? t.capabilities.find(c => c.id === picked.capability) : undefined;
  const on = cap ? enabledCapabilities(t, caps).some(c => c.id === cap.id) : false;
  return <aside className={'inspector' + (left ? ' left' : '')} aria-label={picked.title + ' details'}>
    <div className="inspector-head"><strong>{picked.title}</strong><button className="icon-btn" aria-label="Close details" onClick={close}><X size={15}/></button></div>
    <dl>{picked.detail.map(d => <div key={d.label}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}</dl>
    {cap && !cap.core && onToggle && <button type="button" className={on ? 'btn-ghost sm' : 'btn-primary sm'} onClick={() => onToggle(cap.id, !on)}>{on ? 'Remove from this solution' : 'Add to this solution'}</button>}
    {cap?.core && <small className="muted">Always included.</small>}
  </aside>;
}

const isSurface = (c: Capability) => c.tool === 'chatgpt_app';

/** Business view: who asks, what happens for them step by step, and what the business gets. */
function Journey({ t, caps, clientName, picked, pick, onView, onInteract, ...props }: Props & { picked: string; pick: (p: Picked) => void }) {
  const enabled = enabledCapabilities(t, caps);
  const steps = enabled.filter(c => !isSurface(c));
  const optional = t.capabilities.filter(c => !c.core && !enabled.some(e => e.id === c.id));
  const ask = starterMessagesFor(t.id, caps)[0];
  const system = (c: Capability) => t.integrations.find(i => i.id === c.needs);
  const benefit = props.artifact ?? t.value.sentence(defaultValue(t));
  const stepDetail = (c: Capability): Detail[] => [{ label: 'What happens', value: c.detail }, ...(c.consequential ? [{ label: 'Who decides', value: 'A person reviews it first. Nothing happens without their approval.' }] : []), ...(system(c) ? [{ label: 'Works with', value: system(c)!.examples }] : [])];
  const sel = (id: string) => picked === id ? ' selected' : '';
  return <>
    <div className="canvas-bar"><ViewToggle view="business" onView={v => { onView(v); onInteract?.(); }}/></div>
    <div className="jm">
      <section className="jm-stage jm-who">
        <h4>Who</h4>
        <button type="button" className={'d-node jm-card' + sel('who')} aria-pressed={picked === 'who'} onClick={() => pick({ id: 'who', title: t.users, detail: [{ label: 'Who', value: t.users }, { label: 'Where', value: t.surfaceLabel }, { label: 'For', value: clientName }] })}>
          <span className="jm-icon"><User size={20}/></span>
          <span className="jm-text"><strong>{t.users}</strong><small>{surfaceShort(t)}</small></span>
        </button>
        {ask && <p className="jm-bubble">“{ask}”</p>}
      </section>
      <i className="jm-link" aria-hidden="true"/>
      <section className="jm-stage jm-flow">
        <h4>What happens</h4>
        <ol>
          <li><button type="button" className={'d-node jm-step' + sel('understand')} aria-pressed={picked === 'understand'} onClick={() => pick({ id: 'understand', title: 'Understands the request', detail: [{ label: 'What happens', value: 'Reads the request in plain words and works out what the person needs.' }, { label: 'How it decides', value: 'It can only use the steps approved for this solution.' }] })}>
            <span className="jm-num">1</span><span className="jm-text"><strong>Understands the request</strong><small>In plain words, any time</small></span></button></li>
          {steps.map((c, i) => <li key={c.id}><button type="button" className={'d-node jm-step' + (c.consequential ? ' gated' : '') + sel('cap-' + c.id)} aria-pressed={picked === 'cap-' + c.id} onClick={() => pick({ id: 'cap-' + c.id, title: c.name, detail: stepDetail(c), capability: c.id })}>
            <span className="jm-num">{i + 2}</span>
            <span className="jm-text"><strong>{c.name}</strong><small>{c.detail}</small></span>
            {c.consequential && <span className="jm-gate" title="A person approves this step"><Hand size={13}/></span>}
          </button></li>)}
        </ol>
        {optional.length > 0 && <div className="jm-more">{optional.map(c => <button key={c.id} type="button" className={'d-node jm-chip' + sel('cap-' + c.id)} aria-pressed={picked === 'cap-' + c.id} onClick={() => pick({ id: 'cap-' + c.id, title: c.name, detail: stepDetail(c), capability: c.id })}><Plus size={13}/>{c.name}</button>)}</div>}
      </section>
      <i className="jm-link" aria-hidden="true"/>
      <section className="jm-stage jm-outcome">
        <h4>Outcome</h4>
        <button type="button" className={'d-node jm-card jm-win' + sel('outcome')} aria-pressed={picked === 'outcome'} onClick={() => pick({ id: 'outcome', title: t.value.label, detail: [{ label: 'Outcome', value: t.outcome }, ...(props.artifact ? [] : [{ label: 'Benefit', value: benefit + ' (illustrative)' }]), { label: 'Before', value: t.problem }] })}>
          <span className="jm-icon"><BadgeCheck size={20}/></span>
          <span className="jm-text"><small>{props.artifact ? 'Result' : t.value.label + ' · illustrative'}</small><strong>{benefit}</strong></span>
        </button>
        <p className="jm-result">{t.outcome}</p>
      </section>
    </div>
  </>;
}

const NW = 212, NH = 68, CW = 300, ROW = 42, RG = 8, SEC = 30, GAP = 88, PADX = 40, PADY = 72;

type ArchRow = { id: string; kind: 'tool' | 'step' | 'res'; label: string; dim: boolean; cap?: Capability; sys?: Integration };

/** Technical view: client surface, LLM client, the MCP server with its tools and resources, and the systems it connects to. */
function Architecture({ t, caps, clientName, picked, pick, onView, onInteract }: Props & { picked: string; pick: (p: Picked) => void }) {
  const enabled = new Set(enabledCapabilities(t, caps).map(c => c.id));
  const needed = new Set(requiredIntegrations(t, caps).map(i => i.id));
  const chatgpt = t.capabilities.find(c => isSurface(c) && enabled.has(c.id));
  const surfaces = [{ id: 'surface', title: t.surfaceLabel.split(' · ')[0], sub: t.surface === 'website' ? 'Web widget · HTTPS' : t.surface === 'chatgpt' ? 'ChatGPT app · MCP' : 'Web app · SSO', icon: MonitorSmartphone }, ...(chatgpt ? [{ id: 'surface-chatgpt', title: 'ChatGPT app', sub: 'Apps SDK · same MCP tools', icon: MonitorSmartphone }] : [])];
  const tools: ArchRow[] = t.capabilities.filter(c => !isSurface(c) && c.calls > 0).map(c => ({ id: 'tool-' + c.id, kind: 'tool', label: c.tool + '()', dim: !enabled.has(c.id), cap: c }));
  const stepsIn: ArchRow[] = t.capabilities.filter(c => !isSurface(c) && c.calls === 0).map(c => ({ id: 'step-' + c.id, kind: 'step', label: c.tool, dim: !enabled.has(c.id), cap: c }));
  const resources: ArchRow[] = t.integrations.filter(i => needed.has(i.id) && /^read/i.test(i.scope)).map(i => ({ id: 'res-' + i.id, kind: 'res', label: i.id + '://', dim: false, sys: i }));
  const sections = ([['Tools', tools], ['Model steps', stepsIn], ['Resources', resources]] as [string, ArchRow[]][]).filter(([, r]) => r.length);
  const gated = t.capabilities.some(c => c.consequential && enabled.has(c.id));

  const x0 = PADX, x1 = x0 + NW + GAP, x2 = x1 + NW + GAP, x3 = x2 + CW + GAP;
  const rowY = new Map<string, number>();
  let y = PADY + 64;
  const secY: [string, number][] = [];
  for (const [name, rows] of sections) { secY.push([name, y]); y += SEC; for (const r of rows) { rowY.set(r.id, y); y += ROW + RG; } y += 8; }
  const guardsY = y;
  const boxTop = PADY, boxH = guardsY + 44 - PADY + 16;
  const mid = boxTop + boxH / 2;
  const sysY = new Map<string, number>();
  let floor = PADY;
  for (const i of t.integrations) {
    const user = tools.find(r => r.cap?.needs === i.id && !r.dim) ?? tools.find(r => r.cap?.needs === i.id);
    const want = (user ? rowY.get(user.id)! + ROW / 2 : floor + NH / 2) - NH / 2;
    const at = Math.max(want, floor);
    sysY.set(i.id, at); floor = at + NH + 14;
  }
  const width = x3 + NW + PADX;
  const height = Math.max(boxTop + boxH, floor) + PADY - 24;
  const sTop = mid - (surfaces.length * NH + (surfaces.length - 1) * 16) / 2;

  const [cam, setCam] = useState({ x: 0, y: 0, k: 1 });
  const [tool, setTool] = useState<'select' | 'hand'>('select');
  const [flowing, setFlowing] = useState(!reduceMotion());
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const fit = () => {
    const el = box.current;
    if (!el) return;
    const k = Math.min(1.05, (el.clientWidth - 32) / width, (el.clientHeight - 40) / height);
    if (el.clientWidth < 640) { const n = Math.min(0.6, (el.clientHeight - 80) / height); return setCam({ k: n, x: 8, y: (el.clientHeight - height * n) / 2 }); }
    setCam({ k, x: (el.clientWidth - width * k) / 2, y: (el.clientHeight - height * k) / 2 + 12 });
  };
  useEffect(() => { fit(); const r = new ResizeObserver(fit); if (box.current) r.observe(box.current); return () => r.disconnect(); }, [width, height]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const rect = el.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function zoomAt(f: number, px: number, py: number) { setCam(c => { const k = Math.min(2.2, Math.max(0.35, c.k * f)); const r = k / c.k; return { k, x: px - (px - c.x) * r, y: py - (py - c.y) * r }; }); }
  const zoomCenter = (f: number) => { const el = box.current; if (el) zoomAt(f, el.clientWidth / 2, el.clientHeight / 2); };
  function down(e: ReactPointerEvent) {
    if (tool === 'select' && (e.target as HTMLElement).closest('.d-node')) return;
    drag.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: ReactPointerEvent) { const d = drag.current; if (!d) return; if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 3) d.moved = true; setCam(c => ({ ...c, x: d.cx + e.clientX - d.x, y: d.cy + e.clientY - d.y })); }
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
    else return;
    e.preventDefault();
  }

  const sysOf = (id: string) => t.integrations.find(i => i.id === id);
  const usedBy = (sys: string) => t.capabilities.filter(c => c.needs === sys).map(c => c.tool + '()').join(', ');
  const toolDetail = (c: Capability): Detail[] => {
    const sys = c.needs ? sysOf(c.needs) : undefined;
    return [
      { label: 'Input', value: c.consequential ? 'A draft the assistant prepared, plus the approving user' : sys ? 'The request’s query or filters, plus the user’s identity' : 'The conversation so far' },
      { label: 'Output', value: c.consequential ? 'The created item’s ID and status' : sys ? 'Matching records with their source and time' : 'A structured result for the reply' },
      { label: 'Depends on', value: sys ? `${sys.name} (${sys.scope.charAt(0).toLowerCase() + sys.scope.slice(1)})` : 'No external system' },
      { label: 'Execution', value: (c.calls > 0 ? `${c.calls} MCP tool call${c.calls === 1 ? '' : 's'} per use` : 'Runs inside the model, no tool call') + (c.consequential ? ' · held until a person approves' : sys ? ' · read-only' : '') },
      { label: 'Tested by', value: c.test },
      { label: 'Build effort', value: c.hours + ' h' },
    ];
  };
  const detailFor = (id: string): Picked => {
    if (id.startsWith('surface')) return { id, title: id === 'surface' ? surfaces[0].title : 'ChatGPT app', detail: [{ label: 'Input', value: 'The user’s message and session' }, { label: 'Output', value: 'The streamed reply, with cards and confirmations' }, { label: 'Transport', value: t.surface === 'website' ? 'HTTPS from an embedded widget on ' + clientName + '’s site' : id === 'surface' ? 'HTTPS, signed in through the client’s identity provider' : 'ChatGPT calls the same MCP server' }] };
    if (id === 'llm') return { id, title: 'LLM client', detail: [{ label: 'Model', value: 'Claude Sonnet by default; configurable' }, { label: 'Per request', value: `About ${num(t.usage.inputTokens)} input and ${num(t.usage.outputTokens)} output tokens, ${t.usage.calls} tool call${t.usage.calls === 1 ? '' : 's'} (estimate)` }, { label: 'Role', value: 'Reads the request, chooses an approved tool, calls it over MCP and writes the reply.' }] };
    if (id === 'mcp') return { id, title: 'MCP server', detail: [{ label: 'Hosting', value: 'WeKan AI Studios' }, { label: 'Protocol', value: 'Model Context Protocol over Streamable HTTP (JSON-RPC)' }, { label: 'Exposes', value: `${tools.filter(r => !r.dim).length} tools · ${resources.length} resource${resources.length === 1 ? '' : 's'}` }, { label: 'How it runs', value: t.howItRuns }] };
    if (id === 'guard-auth') return { id, title: 'Scoped credentials', detail: [{ label: 'What it does', value: 'Each connector uses its own credentials with only the access listed for it.' }] };
    if (id === 'guard-approve') return { id, title: 'Approval gate', detail: [{ label: 'What it does', value: 'Tools that change something are held until a person confirms in the conversation.' }, { label: 'Applies to', value: t.capabilities.filter(c => c.consequential && enabled.has(c.id)).map(c => c.tool + '()').join(', ') }] };
    if (id.startsWith('res-')) { const i = sysOf(id.slice(4))!; return { id, title: i.id + '://', detail: [{ label: 'What it is', value: 'An MCP resource the assistant can read as context' }, { label: 'Backed by', value: i.name + ' · ' + i.examples }, { label: 'Access', value: i.scope }, { label: 'Read by', value: usedBy(i.id) || 'The assistant directly' }] }; }
    if (id.startsWith('sys-')) { const i = sysOf(id.slice(4))!; return { id, title: i.name, detail: [{ label: 'Examples', value: i.examples }, { label: 'Access needed', value: i.scope }, { label: 'Used by', value: usedBy(i.id) || 'Nothing in this configuration' }, { label: 'Status', value: needed.has(i.id) ? 'Needed by this configuration' : 'Not needed by this configuration' }] }; }
    const c = t.capabilities.find(x => id.endsWith('-' + x.id))!;
    return { id, title: c.tool + (c.calls > 0 ? '()' : ''), detail: toolDetail(c), capability: c.id };
  };
  const chain = (() => {
    if (!picked) return null;
    const set = new Set([picked]);
    const c = t.capabilities.find(x => picked === 'tool-' + x.id || picked === 'step-' + x.id);
    if (c) { set.add('mcp'); set.add('llm'); surfaces.forEach(s => set.add(s.id)); if (c.needs) set.add('sys-' + c.needs); }
    if (picked.startsWith('sys-')) t.capabilities.filter(x => 'sys-' + x.needs === picked).forEach(x => set.add('tool-' + x.id));
    return set;
  })();
  const faded = (id: string) => chain && !chain.has(id) ? ' faded' : '';
  const sel = (id: string) => picked === id ? ' selected' : '';
  const press = (id: string) => pick(detailFor(id));

  const sx = x0 + NW, lx = x1, lr = x1 + NW, bx = x2;
  const ly = mid;
  const curve = (ax: number, ay: number, bx2: number, by: number) => { const m = (ax + bx2) / 2; return `M${ax},${ay} C${m},${ay} ${m},${by} ${bx2},${by}`; };
  const surfaceEdges = surfaces.map((s, i) => { const yy = sTop + i * (NH + 16) + NH / 2; return { id: s.id, go: curve(sx + 6, yy - 6, lx - 8, ly - 6), back: curve(lx - 8, ly + 6, sx + 6, yy + 6) }; });
  const llmGo = `M${lr + 6},${ly - 6} L${bx - 8},${ly - 6}`, llmBack = `M${bx - 8},${ly + 6} L${lr + 6},${ly + 6}`;
  const sysEdges = tools.filter(r => r.cap?.needs).map(r => { const yy = rowY.get(r.id)! + ROW / 2, sy = sysY.get(r.cap!.needs!)! + NH / 2; return { id: r.id, sys: 'sys-' + r.cap!.needs, d: curve(x2 + CW - 14, yy, x3 - 8, sy), write: Boolean(r.cap!.consequential), dim: r.dim }; });

  return <>
    <div className={'canvas-bar'}>
      <ViewToggle view="technical" onView={v => { onView(v); onInteract?.(); }}/>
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
    <div className={'canvas-stage' + (tool === 'hand' ? ' hand' : '')} ref={box} tabIndex={0} aria-label={'Architecture of ' + t.name + '. Use arrow keys to pan, plus and minus to zoom, 0 to fit.'} onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="canvas-world" style={{ width, height, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }}>
        <span className="a-col" style={{ left: x0, top: PADY - 34, width: NW }}>Client</span>
        <span className="a-col" style={{ left: x1, top: PADY - 34, width: NW }}>Agent</span>
        <span className="a-col" style={{ left: x3, top: PADY - 34, width: NW }}>Connected systems</span>
        <svg width={width} height={height} className={'edges a-edges' + (flowing ? ' flowing' : '')} aria-hidden="true">
          <defs><marker id="a-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z"/></marker></defs>
          {surfaceEdges.map(e => <g key={e.id} className={faded(e.id) ? 'off' : 'on'}><path d={e.go} markerEnd="url(#a-arrow)"/><path className="back" d={e.back} markerEnd="url(#a-arrow)"/>{flowing && <circle r="4" className="pulse"><animateMotion dur="2.4s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.45;1" calcMode="linear" path={e.go}/></circle>}</g>)}
          <g className={faded('llm') ? 'off' : 'on'}><path d={llmGo} markerEnd="url(#a-arrow)"/><path className="back" d={llmBack} markerEnd="url(#a-arrow)"/>{flowing && <circle r="4" className="pulse"><animateMotion dur="2.4s" begin=".6s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.3;1" calcMode="linear" path={llmGo}/></circle>}</g>
          {sysEdges.map(e => <path key={e.id} d={e.d} markerEnd="url(#a-arrow)" className={(e.dim ? 'dim ' : '') + (e.write ? 'write ' : '') + (chain && !(chain.has(e.id) && chain.has(e.sys)) ? 'off' : 'on')}/>)}
          <text x={(sx + lx) / 2} y={ly - 16} className="e-tag" textAnchor="middle">message</text>
          <text x={(sx + lx) / 2} y={ly + 26} className="e-tag" textAnchor="middle">streamed reply</text>
          <text x={(lr + bx) / 2} y={ly - 16} className="e-tag" textAnchor="middle">tools/call</text>
          <text x={(lr + bx) / 2} y={ly + 26} className="e-tag" textAnchor="middle">result</text>
        </svg>
        {surfaces.map((s, i) => <ArchNode key={s.id} id={s.id} x={x0} y={sTop + i * (NH + 16)} title={s.title} sub={s.sub} icon={s.icon} tone="rose" cls={sel(s.id) + faded(s.id)} press={press} picked={picked}/>)}
        <ArchNode id="llm" x={x1} y={ly - NH / 2} title="LLM client" sub="Claude Sonnet · tool calling" icon={Bot} tone="sky" cls={sel('llm') + faded('llm')} press={press} picked={picked}/>
        <div className={'a-server' + faded('mcp')} style={{ left: x2, top: boxTop, width: CW, height: boxH }}>
          <button type="button" className={'d-node a-server-head' + sel('mcp')} aria-pressed={picked === 'mcp'} onClick={() => press('mcp')}><span className="a-icon"><Server size={16}/></span><span><strong>MCP server</strong><small>Studios · Streamable HTTP</small></span></button>
        </div>
        {secY.map(([name, yy]) => <span key={name} className="a-sec" style={{ left: x2 + 16, top: yy + 6 }}>{name}</span>)}
        {sections.flatMap(([, rows]) => rows).map(r => <button key={r.id} type="button" className={'d-node a-row ' + r.kind + (r.dim ? ' dim' : '') + (r.cap?.consequential ? ' gated' : '') + sel(r.id) + faded(r.id)} aria-pressed={picked === r.id} style={{ left: x2 + 12, top: rowY.get(r.id), width: CW - 24, height: ROW }} onClick={() => press(r.id)}>
          <code>{r.label}</code>{r.cap?.consequential && <span className="a-lock" title="Waits for approval"><Hand size={12}/></span>}{r.dim && <small>not included</small>}
        </button>)}
        <div className="a-guards" style={{ left: x2 + 12, top: guardsY, width: CW - 24 }}>
          <button type="button" className={'d-node a-guard' + sel('guard-auth')} aria-pressed={picked === 'guard-auth'} onClick={() => press('guard-auth')}><KeyRound size={12}/>Scoped credentials</button>
          {gated && <button type="button" className={'d-node a-guard' + sel('guard-approve')} aria-pressed={picked === 'guard-approve'} onClick={() => press('guard-approve')}><ShieldCheck size={12}/>Approval gate</button>}
        </div>
        {t.integrations.map(i => <ArchNode key={i.id} id={'sys-' + i.id} x={x3} y={sysY.get(i.id)!} title={i.name} sub={i.examples.split(',')[0]} icon={Database} tone="peach" dim={!needed.has(i.id)} cls={sel('sys-' + i.id) + faded('sys-' + i.id)} press={press} picked={picked}/>)}
      </div>
      {!picked && <p className="canvas-hint" aria-hidden="true">Click any part to inspect it · drag to move · ⌘ + scroll to zoom</p>}
    </div>
  </>;
}

function ArchNode({ id, x, y, title, sub, icon: Icon, tone, dim, cls, press, picked }: { id: string; x: number; y: number; title: string; sub: string; icon: typeof User; tone: string; dim?: boolean; cls: string; press: (id: string) => void; picked: string }) {
  return <button type="button" className={'d-node a-node tone-' + tone + (dim ? ' dim' : '') + cls} aria-pressed={picked === id} style={{ left: x, top: y, width: NW, height: NH }} onClick={() => press(id)}>
    <span className="a-icon"><Icon size={18} strokeWidth={1.8}/></span><span className="a-text"><strong>{title}</strong><small>{sub}</small></span>
  </button>;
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
      {tech && <div className="exec-node"><span className="n-icon"><Server size={13}/></span><div><small>MCP server · hosted by WeKan AI Studios</small><strong>{trace.steps.length} step{trace.steps.length === 1 ? '' : 's'}</strong></div></div>}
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
