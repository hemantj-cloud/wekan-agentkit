import { useEffect, useState } from 'react';
import { Bot, Check, CircleAlert, CircleDashed, Database, FileText, Pause, Server, X } from 'lucide-react';
import { enabledCapabilities, requiredIntegrations, type Template } from '@agentkit/domain';
import type { Trace, TraceStep } from '@agentkit/domain';

const statusLabel: Record<TraceStep['status'], string> = { ok: 'Done', held: 'Waiting for a person', skipped: 'Not in this configuration', failed: 'Failed', 'not-run': 'Not run' };
const kindLabel: Record<TraceStep['kind'], string> = { tool: 'MCP tool', resource: 'MCP resource', model: 'Model step' };
const StatusIcon = ({ s }: { s: TraceStep['status'] }) => s === 'ok' ? <Check size={12}/> : s === 'failed' ? <CircleAlert size={12}/> : s === 'held' ? <Pause size={12}/> : <CircleDashed size={12}/>;
export const ms = (n?: number) => n === undefined ? '' : n < 1 ? '<1 ms' : Math.round(n) + ' ms';

/** The message the sandbox sent for a step, shaped like the MCP request it stands in for. */
export function requestOf(s: TraceStep, i: number) {
  if (s.kind === 'model') return undefined;
  const args = s.args ?? Object.fromEntries(s.input);
  return s.kind === 'resource' ? { jsonrpc: '2.0', id: i + 1, method: 'resources/read', params: { uri: s.uri ?? args.uri } } : { jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name: s.tool, arguments: args } };
}
export function responseOf(s: TraceStep, i: number) {
  if (s.status === 'failed') return { jsonrpc: '2.0', id: i + 1, error: { code: -32001, message: s.output } };
  if (s.status !== 'ok') return undefined;
  if (s.kind === 'resource') return { jsonrpc: '2.0', id: i + 1, result: { contents: [{ uri: s.uri, mimeType: 'application/json', text: JSON.stringify(s.result ?? s.output) }] } };
  return { jsonrpc: '2.0', id: i + 1, result: { content: [{ type: 'text', text: s.output }], ...(s.result !== undefined ? { structuredContent: s.result } : {}) } };
}

type Props = { t: Template; caps: string[]; traces: Trace[]; failNext: boolean; onFailNext: (v: boolean) => void; onClose?: () => void };

/** The technical view of a sandbox run: components, the run timeline, and each step's request and response. */
export function Inspector({ t, caps, traces, failNext, onFailNext, onClose }: Props) {
  const latest = traces.at(-1);
  const [runId, setRunId] = useState(latest?.id);
  const [stepAt, setStepAt] = useState(0);
  const [tab, setTab] = useState<'request' | 'response'>('request');
  useEffect(() => { setRunId(latest?.id); setStepAt(Math.max(0, (latest?.steps.findIndex(s => s.status === 'failed') ?? -1))); }, [latest?.id]);
  const run = traces.find(x => x.id === runId) ?? latest;
  const step = run?.steps[stepAt];
  const tools = enabledCapabilities(t, caps).filter(c => c.calls > 0);
  const systems = requiredIntegrations(t, caps);
  const payload = step && (tab === 'request' ? requestOf(step, stepAt) : responseOf(step, stepAt));
  const total = traces.reduce((n, x) => ({ input: n.input + x.tokens.input, output: n.output + x.tokens.output }), { input: 0, output: 0 });

  return <aside className="xi" aria-label="Technical view">
    <header className="xi-head">
      <strong>Technical view</strong><span className="xi-sim">Sandbox · simulated</span>
      {onClose && <button type="button" className="icon-btn" aria-label="Close technical view" onClick={onClose}><X size={15}/></button>}
    </header>

    <div className="xi-components" aria-label="Components">
      <span title={t.surfaceLabel}><Bot size={13}/>{t.surfaceLabel.split(' · ')[0]}</span>
      <span title="MCP server hosted by WeKan AI Studios"><Server size={13}/>MCP server · {tools.length} tool{tools.length === 1 ? '' : 's'}</span>
      {systems.map(i => <span key={i.id} className="sim" title={i.examples}><Database size={13}/>{i.name}<small>simulated</small></span>)}
    </div>

    {!run ? <p className="xi-empty">Run something in the sandbox. Each run appears here with every tool call, its request and its response.</p> : <>
      <div className="xi-runs" role="listbox" aria-label="Runs">
        {[...traces].reverse().slice(0, 8).map(x => <button key={x.id} type="button" role="option" aria-selected={x.id === run.id} className={'xi-run' + (x.failed ? ' bad' : '')} onClick={() => { setRunId(x.id); setStepAt(0); }}>
          <span>{x.request}</span><small>{x.steps.length} step{x.steps.length === 1 ? '' : 's'} · {ms(x.ms)}</small>
        </button>)}
      </div>

      <ol className="xi-flow" aria-label="Steps">
        {run.steps.map((s, i) => <li key={i}><button type="button" aria-current={i === stepAt} className={'xi-node s-' + s.status} onClick={() => setStepAt(i)}>
          <span className="xi-dot" aria-hidden="true"><StatusIcon s={s.status}/></span>
          <span className="xi-node-text"><code>{s.tool}</code><small>{s.business}</small></span>
          <span className="sr-only">{statusLabel[s.status]}</span>
        </button></li>)}
      </ol>

      {step && <section className="xi-detail" aria-label={step.tool + ' details'}>
        <dl className="xi-meta">
          <div><dt>Type</dt><dd>{kindLabel[step.kind]}</dd></div>
          <div><dt>Status</dt><dd className={'t-' + step.status}>{statusLabel[step.status]}</dd></div>
          {step.system && <div><dt>System</dt><dd>{step.system} <small>(simulated)</small></dd></div>}
          <div><dt>Output</dt><dd>{step.output}</dd></div>
        </dl>
        {step.kind === 'model' ? <p className="xi-note"><FileText size={13}/> Runs inside the assistant. No MCP request is sent; the result below is what it produced.</p> : <div className="xi-tabs" role="tablist" aria-label="Message">
          {(['request', 'response'] as const).map(k => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === 'request' ? 'Request' : 'Response'}</button>)}
        </div>}
        <pre className="xi-json" tabIndex={0}>{step.kind === 'model' ? JSON.stringify(step.result ?? step.output, null, 2) : payload ? JSON.stringify(payload, null, 2) : step.status === 'held' ? 'Not sent yet: waiting for a person to confirm.' : 'Not sent.'}</pre>
      </section>}

      <dl className="xi-totals">
        <div><dt>This run</dt><dd>{ms(run.ms)} measured in your browser</dd></div>
        <div><dt>Tokens</dt><dd>{run.tokens.input + run.tokens.output ? `≈ ${run.tokens.input.toLocaleString()} in · ${run.tokens.output.toLocaleString()} out (estimate)` : 'No model calls'}</dd></div>
        {traces.length > 1 && <div><dt>Session</dt><dd>{traces.length} runs · ≈ {(total.input + total.output).toLocaleString()} tokens (estimate)</dd></div>}
      </dl>
    </>}

    <label className="xi-fail"><input type="checkbox" checked={failNext} onChange={e => onFailNext(e.target.checked)}/> Make the next external call fail</label>
    <p className="xi-fine">Generated by the sandbox in your browser from sample data. No production system, credential or model was called.</p>
  </aside>;
}
