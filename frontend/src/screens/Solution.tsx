import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronRight, CircleAlert, CircleDashed, Loader2, Plug, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import {
  assistance, blocking, builderFor, currentTests, demoClientForV18, deployable, enabledCapabilities, health, helpOf, liveRelease, num, previewed,
  requiredIntegrations, workStageLabel, stages, verified, withHelp,
  type Client, type Connection, type MutationDTO, type Stage, type Template, type TestResult, type Trace, type Work, type Workspace,
} from '@agentkit/domain';
import { Demo } from './Demo';
import { Earnings } from './Earnings';
import { Dialog, Disclosure, Dock, Flash, Status, Toggle, reduceMotion, useFlash } from './ui';
import { runTests } from '../api/work';

export type Change = (fn: (w: Work) => void, immediate?: boolean) => void;
export type Action = <T extends MutationDTO>(run: () => Promise<T>) => Promise<T>;
export type Go = (s: Stage, query?: string) => void;
export type StageProps = { w: Work; t: Template; client: Client; state: Workspace; change: Change; action: Action; go: Go; focus?: string };

/** The URL says "economics"; the stage id stays "earnings". */
export const stageSlug = (s: Stage) => s === 'earnings' ? 'economics' : s;

const objective: Record<Stage, string> = {
  earnings: 'Agree what you charge and confirm it pays.',
  build: 'Configure the solution for your client.',
  test: 'Prove it works before anyone relies on it.',
  preview: 'Experience the configured solution end to end.',
  deploy: 'Ship the tested configuration to an environment.',
  verify: 'Confirm the deployed version behaves like the tested one.',
  maintain: 'Keep it healthy and profitable.',
};

export function StageHead({ stage, children }: { stage: Stage; children?: ReactNode }) {
  return <header className="stage-head"><div><h2>{workStageLabel[stage]}</h2><p className="lede">{objective[stage]}</p></div>{children}</header>;
}

type Props = Omit<StageProps, 'go' | 'focus'> & { stage: Stage; welcome?: boolean; focus?: string; remove: () => Promise<void>; later: Partial<Record<Stage, (p: StageProps) => ReactNode>> };

export function Solution({ w, t, client, state, stage, change, action, remove, welcome, focus, later }: Props) {
  const navigate = useNavigate();
  const go: Go = (s, query = '') => { change(x => { x.stage = s; }, true); navigate('/solutions/' + w.id + '/' + stageSlug(s) + query); };
  const live = liveRelease(w);
  const anyLive = w.releases.some(r => r.status === 'live');
  const h = health(w);
  const reached = stages.indexOf(w.stage);
  const done: Record<Stage, boolean> = {
    earnings: reached > 0 || anyLive, build: Boolean(w.tests) || anyLive, test: deployable(w) || anyLive, preview: previewed(w) || anyLive,
    deploy: anyLive, verify: w.releases.some(r => r.status === 'live' && verified(r)), maintain: false,
  };
  const delivery = stages.filter(s => s !== 'earnings');
  const next = delivery.find(s => !done[s]);
  const props: StageProps = { w, t, client, state, change, action, go, focus };
  const Later = later[stage];
  return <div className="solution" style={{ ['--hue' as string]: t.hue }}>
    <header className="sol-head">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/clients">Clients</Link><ChevronRight size={13} aria-hidden="true"/><Link className="eyebrow" to={'/clients/' + client.id}>{client.name}</Link></nav>
      <div className="sol-title"><h1>{t.name}</h1>
        {live && <Status tone={h.state === 'ok' ? 'ok' : 'warn'}>Live v{live.version}</Status>}
        <span className="spacer"/>
        <Link className={'econ-link' + (stage === 'earnings' ? ' on' : '')} to={'/solutions/' + w.id + '/economics'} aria-current={stage === 'earnings' ? 'page' : undefined} onClick={() => change(x => { x.stage = 'earnings'; }, true)}>Economics</Link></div>
    </header>
    <nav className="lifecycle" aria-label="Solution lifecycle"><ol>{delivery.map((s, i) => <li key={s}>
      <Link to={'/solutions/' + w.id + '/' + s} aria-current={s === stage ? 'step' : undefined} className={(done[s] ? 'done' : '') + (s === next && s !== stage ? ' next' : '')} onClick={() => change(x => { x.stage = s; }, true)}>
        <span className="n" aria-hidden="true">{done[s] ? <Check size={12}/> : i + 1}</span>{workStageLabel[s]}{s === next && s !== stage && <span className="sr-only"> (next)</span>}</Link></li>)}</ol></nav>
    {welcome && <p className="welcome-banner" role="status"><Check size={16}/> Saved to your workspace. When {client.name} agrees, configure it here.</p>}
    <div className="sol-main" key={stage}>
      {stage === 'earnings' && <Economics {...props} remove={remove}/>}
      {stage === 'build' && <Build {...props}/>}
      {stage === 'test' && <Test {...props}/>}
      {Later && Later(props)}
    </div>
  </div>;
}

/* ---------------- Economics ---------------- */

function Economics({ w, t, client, state, change, go, remove }: StageProps & { remove: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const live = liveRelease(w);
  return <section>
    <StageHead stage="earnings"/>
    <Earnings t={t} caps={w.config.capabilities} onCaps={live ? undefined : ids => change(x => { x.config.capabilities = ids; })} estimate={w.estimate} change={e => change(x => { x.estimate = e; })} clientName={client.name} recommended={state.agency.developers ? builderFor(state.agency) : undefined} full/>
    <Dock>{live ? <button className="btn-primary lg" onClick={() => go('maintain')}>Back to operations <ArrowRight size={18}/></button> : <button className="btn-primary lg" onClick={() => go('build')}>Client said yes: start building <ArrowRight size={18}/></button>}</Dock>
    {!w.releases.length && <div className="quiet-actions"><button className="btn-link sm danger" onClick={() => setConfirm(true)}><Trash2 size={14}/> Not pursuing this</button></div>}
    <Dialog open={confirm} onClose={() => setConfirm(false)} title="Remove this opportunity?">
      <p className="muted">{client.name} stays in your clients, and you can start this solution again later. The configuration and estimate for it will be removed.</p>
      <div className="actions"><button className="btn-danger" onClick={() => { setConfirm(false); remove(); }}>Remove opportunity</button><button className="btn-ghost" autoFocus onClick={() => setConfirm(false)}>Keep it</button></div>
    </Dialog>
  </section>;
}

/* ---------------- Build ---------------- */

type BuildTab = 'capabilities' | 'integrations' | 'tools' | 'customize' | 'help';
const buildTabs: { id: BuildTab; label: string }[] = [
  { id: 'capabilities', label: 'Capabilities & rules' }, { id: 'integrations', label: 'Integrations' }, { id: 'tools', label: 'Tools & resources' }, { id: 'customize', label: 'Customize' }, { id: 'help', label: 'Get help' },
];

export function Tabs<T extends string>({ tabs, value, onChange, label, badge }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string; badge?: (t: T) => ReactNode }) {
  return <div className="tabs" role="tablist" aria-label={label}>{tabs.map(x => <button key={x.id} type="button" role="tab" id={'tab-' + x.id} aria-selected={value === x.id} onClick={() => onChange(x.id)}>{x.label}{badge?.(x.id)}</button>)}</div>;
}

function Build({ w, t, client, change, go, focus }: StageProps) {
  const [tab, setTab] = useState<BuildTab>(buildTabs.some(x => x.id === focus) ? focus as BuildTab : 'capabilities');
  const [flash, setFlash] = useFlash();
  const [connecting, setConnecting] = useState('');
  const timer = useRef<number>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const c = w.config;
  const needed = requiredIntegrations(t, c.capabilities);
  const missing = needed.filter(i => (c.connections[i.id] ?? 'none') !== 'sandbox').length + (c.dataAccess ? 0 : 1);
  const toggleCap = (id: string, on: boolean) => {
    const cap = t.capabilities.find(x => x.id === id)!;
    change(x => { x.config.capabilities = on ? [...x.config.capabilities, id] : x.config.capabilities.filter(y => y !== id); });
    const integration = cap.needs && t.integrations.find(i => i.id === cap.needs);
    setFlash(`${on ? 'Added' : 'Removed'} ${cap.name} · ${on ? '+1 test' : '−1 test'}${on && integration && (c.connections[integration.id] ?? 'none') !== 'sandbox' ? ' · needs ' + integration.name : ''}`);
  };
  const connect = (id: string, state: Connection) => {
    if (connecting) return;
    if (state !== 'sandbox') { change(x => { x.config.connections[id] = state; }, true); return; }
    // A sandbox connection is simulated: the short wait stands in for the provider's consent screen.
    setConnecting(id);
    timer.current = window.setTimeout(() => {
      change(x => { x.config.connections[id] = 'sandbox'; }, true);
      setConnecting('');
      setFlash('Sandbox connected (simulated).');
    }, 900);
  };
  const caps = enabledCapabilities(t, c.capabilities);
  return <section className="build">
    <StageHead stage="build"/>
    <div className="studio">
      <div className="studio-main">
        <Tabs tabs={buildTabs} value={tab} onChange={setTab} label="Configuration" badge={id => id === 'integrations' && missing > 0 ? <em className="tab-badge">{missing}</em> : null}/>
        <Flash message={flash}/>
        <div className="tab-panel" role="tabpanel" aria-labelledby={'tab-' + tab}>
          {tab === 'capabilities' && <div id="capabilities">
            <h3>What it does</h3>
            {t.capabilities.filter(x => x.core).map(cap => <Toggle key={cap.id} checked label={cap.name} detail={cap.detail} onChange={() => {}} locked="Always included"/>)}
            {t.capabilities.filter(x => !x.core).map(cap => <Toggle key={cap.id} checked={c.capabilities.includes(cap.id)} label={cap.name} detail={cap.detail} onChange={on => toggleCap(cap.id, on)}/>)}
            <h3>Business rules</h3>
            {caps.some(x => x.consequential) ? <Toggle checked={c.approval} label="Ask a person to confirm before consequential actions" detail={c.approval ? 'Bookings, sends, record changes and executed actions wait for confirmation.' : 'Actions run without confirmation. Tests will block deployment.'} onChange={v => change(x => { x.config.approval = v; })}/>
              : <p className="muted">Nothing enabled can book, send or change records, so no confirmation rule is needed.</p>}
          </div>}
          {tab === 'integrations' && <div id="connections">
            <h3>Connect {client.name}’s systems</h3>
            {!needed.length && <p className="muted">This configuration needs no external connections.</p>}
            {needed.map(i => { const state = c.connections[i.id] ?? 'none'; return <div key={i.id} className={'connection' + (state === 'sandbox' ? ' ok' : '')}>
              <Plug size={18} aria-hidden="true"/>
              <div className="connection-text"><strong>{i.name}</strong><small>{i.examples} · Needs: {i.scope.toLowerCase()}</small></div>
              <div className="connection-state">
                {connecting === i.id ? <span className="muted"><Loader2 size={14} className="spin"/> Connecting…</span>
                  : state === 'sandbox' ? <><Status tone="ok">Sandbox · simulated</Status><button className="btn-link sm" onClick={() => connect(i.id, 'none')}>Disconnect</button></>
                  : state === 'unavailable' ? <><Status tone="bad">Not available for this client</Status><button className="btn-link sm" onClick={() => connect(i.id, 'none')}>Undo</button></>
                  : <><button className="btn-ghost sm" disabled={Boolean(connecting)} onClick={() => connect(i.id, 'sandbox')}>Connect sandbox</button><button className="btn-link sm" onClick={() => connect(i.id, 'unavailable')}>They don’t use one</button></>}
              </div></div>; })}
            <div id="approval"><Toggle checked={c.dataAccess} label={client.name + ' approved this access'} detail={needed.length ? 'Ask them to approve: ' + needed.map(i => i.scope.toLowerCase()).join('; ') + '.' : 'Record that the client approved the solution’s data use.'} onChange={v => change(x => { x.config.dataAccess = v; }, true)}/></div>
            <p className="fine">Sandbox connections are simulated: nothing connects to {client.name}’s real systems yet. Real connectors are built during implementation.</p>
          </div>}
          {tab === 'tools' && <ToolInspector t={t} w={w}/>}
          {tab === 'customize' && <div id="details">
            <div className="panel-head"><h3>Assistant</h3></div>
            <label className="mini-field"><span>Assistant name</span><input value={c.assistantName} maxLength={60} onChange={e => { const v = e.target.value; change(x => { x.config.assistantName = v; }); }}/></label>
            <label className="mini-field" id="contact"><span>Escalation email <small>Who hears about errors and handoffs</small></span><input type="email" value={c.contact} maxLength={200} placeholder="name@company.com" onChange={e => { const v = e.target.value; change(x => { x.config.contact = v; }); }}/></label>
          </div>}
          {tab === 'help' && <HelpChoice w={w} change={change} onPick={setFlash}/>}
        </div>
      </div>
      <aside className="studio-preview" aria-label="Live preview"><div className="preview-label"><span className="live-dot" aria-hidden="true"/>Live preview <small>draft · simulated</small></div>
        <Demo t={t} client={demoClientForV18(client)} caps={c.capabilities} assistantName={c.assistantName} approval={c.approval} variant="compact"/></aside>
    </div>
    <Dock><button className="btn-primary lg" onClick={() => go('test')}>Run tests <ArrowRight size={18}/></button></Dock>
  </section>;
}

function HelpChoice({ w, change, onPick }: { w: Work; change: Change; onPick: (message: string) => void }) {
  const help = helpOf(w.estimate);
  return <div id="assistance"><h3>Optional assistance</h3><p className="muted">{assistance.team.detail} Add either or both kinds of help.</p>
    <div className="help-options">{(['consultation', 'implementation'] as const).map(k => <button key={k} type="button" role="switch" className={'help-option' + (help[k] ? ' on' : '')} aria-checked={help[k]}
      onClick={() => { change(x => { x.estimate = withHelp(x.estimate, k, !help[k]); }, true); onPick(assistance[k].name + (help[k] ? ' removed.' : ' added. See Economics for the cost.')); }}>
      <strong>{assistance[k].name}</strong><span>{assistance[k].detail}</span><small>{assistance[k].deliverables.join(' · ')}</small></button>)}</div>
    <p className="fine">Changing this updates your estimate. It doesn’t book or charge anything.</p></div>;
}

function ToolInspector({ t, w }: { t: Template; w: Work }) {
  const c = w.config;
  const caps = enabledCapabilities(t, c.capabilities);
  const needed = requiredIntegrations(t, c.capabilities);
  return <div id="tools" className="tools-panel">
    <h3>MCP tools <small>{caps.length}</small></h3>
    <table className="tool-table"><thead><tr><th scope="col">Tool</th><th scope="col">Capability</th><th scope="col">Uses</th><th scope="col">Rule</th></tr></thead>
      <tbody>{caps.map(cap => <tr key={cap.id}><td><code>{cap.tool}</code></td><td>{cap.name}</td><td>{cap.needs ? t.integrations.find(i => i.id === cap.needs)?.name : 'Model only'}</td><td>{cap.consequential ? (c.approval ? 'Confirm first' : <span className="neg">Runs unconfirmed</span>) : 'No confirmation needed'}</td></tr>)}</tbody></table>
    <h3>Resources <small>{needed.length}</small></h3>
    {needed.length ? <ul className="resource-list">{needed.map(i => <li key={i.id}><strong>{i.name}</strong><span>{i.scope}</span><Status tone={c.connections[i.id] === 'sandbox' ? 'ok' : 'idle'}>{c.connections[i.id] === 'sandbox' ? 'Sandbox' : 'Not connected'}</Status></li>)}</ul> : <p className="muted">No external resources.</p>}
    <p className="fine">Tool names are the interface the implementation exposes. Until it’s built they run in the simulation against sample data.</p>
  </div>;
}

/* ---------------- Test ---------------- */

type TestTab = 'cases' | 'chat';
const fixTab = (fix?: string) => fix?.startsWith('Connect') || fix?.startsWith('Record') ? 'integrations' : fix?.startsWith('Add an escalation') ? 'customize' : 'capabilities';

export function TraceView({ trace }: { trace: Trace }) {
  return <div className="trace">
    <p className="trace-req"><small>Request</small>{trace.request}</p>
    {!trace.steps.length && <p className="muted">No tools ran for this request.</p>}
    {trace.steps.length > 0 && <ol className="trace-steps">{trace.steps.map((s, i) => <li key={i} className={'st-' + s.status}>
      <span className="st" aria-hidden="true">{s.status === 'ok' ? <Check size={12}/> : s.status === 'failed' ? <CircleAlert size={12}/> : <CircleDashed size={12}/>}</span>
      <div><strong>{s.name}</strong> <code>{s.tool}</code> <em>{s.status}</em>
        {s.input.length > 0 && <dl>{s.input.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <small>{s.output}</small></div></li>)}</ol>}
    <p className="trace-req"><small>Response</small>{trace.response}</p>
    <p className="fine">Simulated execution with sample data · estimated {num(trace.tokens.input)} input and {num(trace.tokens.output)} output tokens.</p>
  </div>;
}

function Test({ w, t, client, action, go }: StageProps) {
  const [tab, setTab] = useState<TestTab>('cases');
  const [selected, setSelected] = useState('');
  const [revealed, setRevealed] = useState(Infinity);
  const [ms, setMs] = useState<number>();
  const [busy, setBusy] = useState(false);
  const tests = currentTests(w);
  const stale = w.tests && !tests;
  const results = tests?.results ?? [];
  const running = busy || revealed < results.length;
  useEffect(() => {
    if (revealed >= results.length) return;
    const id = window.setTimeout(() => setRevealed(n => n + 1), 45);
    return () => clearTimeout(id);
  }, [revealed, results.length]);
  async function run() {
    if (running) return;
    setBusy(true);
    try {
      const r = await action(() => runTests(w.id));
      setMs(r.ms);
      setSelected('');
      setRevealed(reduceMotion() ? Infinity : 0);
    } catch { /* shown by the route */ } finally { setBusy(false); }
  }
  const blockers = blocking(results);
  const passed = results.filter(r => r.passed).length;
  const notes = results.filter(r => !r.passed && !r.critical).length;
  const groups = [...new Set(results.map(r => r.group))];
  const current = results.find(r => r.id === selected) ?? blockers[0] ?? results[0];
  const state = (r: TestResult) => results.indexOf(r) >= revealed ? 'pending' : r.passed ? 'pass' : r.critical ? 'fail' : 'info';
  return <section className="tests">
    <StageHead stage="test"/>
    <Tabs tabs={[{ id: 'cases' as TestTab, label: 'Test cases' }, { id: 'chat' as TestTab, label: 'Simulation chat' }]} value={tab} onChange={setTab} label="Test views"/>
    {tab === 'chat' ? <div className="tab-panel" role="tabpanel" aria-labelledby="tab-chat">
      <p className="muted">Talk to the draft configuration. Open “How this worked” on any reply to see the tool calls. Scripted simulation with sample data, not a live model.</p>
      <Demo t={t} client={demoClientForV18(client)} caps={w.config.capabilities} assistantName={w.config.assistantName} approval={w.config.approval} canvas memoryKey={'test-' + w.id}/>
    </div> : <div className="tab-panel" role="tabpanel" aria-labelledby="tab-cases">
      {stale && <p className="warning" role="status"><CircleAlert size={15}/> The configuration changed since the last run. Run the tests again before deploying.</p>}
      {!tests ? <div className="test-empty"><ShieldCheck size={28} aria-hidden="true"/><h3>Ready to test {w.config.assistantName || 'the assistant'}</h3>
          <p className="muted">Functional journeys, edge cases, integrations and permissions run on the server against sandbox connections and the scripted assistant.</p></div>
        : <>
          <div className={'run-bar ' + (running ? 'run' : blockers.length ? 'bad' : 'ok')} role="status">
            <span className="run-icon" aria-hidden="true">{running ? <Loader2 size={18} className="spin"/> : blockers.length ? <CircleAlert size={18}/> : <Check size={18}/>}</span>
            {running ? <span>Running {results.length} checks…</span> : <span><strong>{blockers.length ? passed + ' of ' + results.length + ' passed' : 'All ' + results.length + ' checks passed'}</strong>{blockers.length ? blockers.length + ' must be fixed before deployment.' : 'Ready to deploy.'}{notes ? ' ' + notes + ' informational.' : ''}</span>}
            <span className="spacer"/>{ms !== undefined && !running && <small>Ran in {ms < 1 ? '<1' : Math.round(ms)} ms on the server</small>}
          </div>
          <div className="suite">
            <ul className="suite-list" aria-label="Test cases">{groups.map(g => <li key={g}><small className="suite-group">{g}</small><ul>{results.filter(r => r.group === g).map(r => <li key={r.id}>
              <button type="button" className={'case ' + state(r)} aria-current={current?.id === r.id ? 'true' : undefined} onClick={() => setSelected(r.id)}>
                <span className="icon" aria-hidden="true">{state(r) === 'pending' ? <Loader2 size={14} className="spin"/> : r.passed ? <Check size={14}/> : r.critical ? <CircleAlert size={14}/> : <CircleDashed size={14}/>}</span>{r.name}</button></li>)}</ul></li>)}</ul>
            {current && state(current) !== 'pending' && <div className="case-detail" aria-live="polite">
              <div className="cd-head"><Status tone={current.passed ? 'ok' : current.critical ? 'bad' : 'idle'}>{current.passed ? 'Passed' : current.critical ? 'Failed · blocks deployment' : 'Not testable here'}</Status><small>{current.group}</small></div>
              <h3>{current.name}</h3>
              <div className="ea"><div><small>Expected</small><p>{current.expected}</p></div><div className={current.passed ? 'ok' : 'bad'}><small>Actual</small><p>{current.actual}</p></div></div>
              {!current.passed && <p className="why">{current.why}</p>}
              {!current.passed && current.fix && (current.fix === 'Run tests again' ? <button className="btn-ghost sm" onClick={run}>Run tests again</button>
                : <button className="btn-ghost sm" onClick={() => go('build', '?focus=' + fixTab(current.fix))}><Wrench size={14}/> {current.fix} <ArrowRight size={13}/></button>)}
              {current.trace && <Disclosure title="Execution details"><TraceView trace={current.trace}/></Disclosure>}
            </div>}
          </div>
          {blockers.length > 0 && !running && <p className="sr-only">{blockers.map(b => b.fix).filter(Boolean).join('. ')}</p>}
        </>}
      <Dock>
        {tests && !blockers.length && !running ? <><button className="btn-ghost lg" onClick={run}>Run again</button><button className="btn-primary lg" onClick={() => go('preview')}>Preview the solution <ArrowRight size={18}/></button></>
          : <button className="btn-primary lg" disabled={running} aria-busy={running} onClick={run}>{w.tests ? 'Run tests again' : 'Run tests'}</button>}
      </Dock>
      {blockers.length > 0 && !running && <div className="fix-list">{blockers.filter(b => b.fix && b.fix !== 'Run tests again').map(b => <button key={b.id} className="btn-link sm" onClick={() => go('build', '?focus=' + fixTab(b.fix))}>{b.fix} <ArrowRight size={13}/></button>)}</div>}
    </div>}
  </section>;
}
