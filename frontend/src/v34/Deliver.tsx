import { useMemo, useState } from 'react';
import { ArrowRight, Check, CircleAlert, CircleDashed, Copy, Hammer, KeyRound, Mail, Plug, RotateCcw, Wrench } from 'lucide-react';
import { requiredIntegrations } from '@agentkit/domain';
import { hostOf } from '@agentkit/domain';
import {
  accessReady, approved, built, currentBuild, isCustomSystem, log, previewed, recordBuild, runBuild, stageAt,
  type Connection, type Stage,
} from '@agentkit/domain';
import { withHelp } from '@agentkit/domain';
import { Deploy, Preview, Test, Verify, type Go, type Server } from './Solution';
import { advanceRelease, buildWork, deploy as deployApi, patchIncident, runTests, verifyRelease as verifyReleaseApi } from '../api/work';
import { Disclosure, Dock, Status, Toggle, useFlash } from './ui';
import { Headline, fmtDate, type PW } from '../screens/project/Project';
import { nameOf } from '@agentkit/domain';

/**
 * Tests, builds and releases run on the server (M38); pending edits are sent first. One action at a time: a second click
 * while one runs is ignored, so a double click doesn't build or deploy twice.
 */
const running = new Set<string>();
export function serverFor({ w, act, flush }: PW): Server {
  const id = w.id;
  const one = <T,>(run: () => Promise<T>): Promise<T> => {
    if (running.has(id)) return Promise.reject(new Error('busy'));
    running.add(id);
    return run().finally(() => running.delete(id));
  };
  return {
    tests: () => one(() => flush().then(() => act(() => runTests(id)))),
    build: () => one(() => flush().then(() => act(() => buildWork(id)))),
    deploy: env => one(() => flush().then(() => act(() => deployApi(id, env)))).then(r => r.noop ? undefined : r.version),
    advance: (version, fail) => one(() => act(() => advanceRelease(id, version, fail))),
    verify: version => one(() => flush().then(() => act(() => verifyReleaseApi(id, version)))),
    incident: (incidentId, body) => one(() => act(() => patchIncident(id, incidentId, body))),
  };
}

export function Deliver(x: PW) {
  const { go } = x;
  /** The shared stage components speak in delivery stages; this maps them onto Deliver's steps. */
  const goStage: Go = (s: Stage, query?: string) => {
    const focus = new URLSearchParams(query?.replace(/^\?/, '')).get('focus') ?? undefined;
    if (s === 'build') return focus === 'capabilities' ? go('discover', 'scope') : go('deliver', focus ? 'setup' : 'build');
    const at = stageAt(s);
    go(at.phase, at.step, focus ? { focus } : undefined);
  };
  const change = x.changeWork(x.w.id);
  const server = serverFor(x);
  const ready = approved(x.state, x.p);
  const gate = !ready ? <p className="notice gate"><CircleAlert size={15}/> {x.client.name} hasn’t approved the current proposal. You can prepare, build, test and deploy to Development or Staging; Production waits for approval. <a className="btn-link sm" href={x.href('sell', 'approval')}>Open approval</a></p> : null;
  if (x.step === 'setup') return <Setup {...x} gate={gate}/>;
  if (x.step === 'build') return <BuildStep {...x} gate={gate} server={server}/>;
  const head = (title: React.ReactNode, lede: React.ReactNode) => <Headline title={title} lede={lede}/>;
  if (!built(x.w) && ['test', 'review'].includes(x.step)) return <section className="p27-page narrow">{head('Build it first', 'Tests and review run against the built configuration.')}
    <Dock><button className="btn-primary lg" onClick={() => go('deliver', 'build')}>Open Build <ArrowRight size={18}/></button></Dock></section>;
  if (x.step === 'test') return <section className="p27-page deliver27">{head(<>Prove it works before {x.client.name} relies on it</>, 'Each acceptance criterion from the scope runs as a test. Critical failures block deployment.')}
    {gate}<Test w={x.w} t={x.t} client={x.client} change={change} go={goStage} server={server}/>
    <Disclosure title="What these tests cover">
      <p className="muted">The suite runs in this browser against sandbox connections and sample data: functional journeys, edge cases, integrations, permissions and the scope’s business rules.</p>
      <p className="fine">Load and swarm testing aren’t offered, so none is claimed here.</p>
    </Disclosure></section>;
  if (x.step === 'review') return <section className="p27-page deliver27">{head(<>Try the built solution as {x.client.name} will</>, 'This is the tested build in a test environment with sample data. Approving it unlocks deployment.')}
    {gate}<Preview w={x.w} t={x.t} client={x.client} change={change} go={goStage}/></section>;
  if (x.step === 'deploy') {
    const blocked = !ready ? <>Production needs {x.client.name}’s approval of the current proposal. Development and Staging stay open. <a className="btn-link sm" href={x.href('sell', 'approval')}>Open approval</a></>
      : !previewed(x.w) ? <>Review and approve the tested build first. <a className="btn-link sm" href={x.href('deliver', 'review')}>Open review</a></> : undefined;
    return <section className="p27-page deliver27">{head(<>Ship the approved version</>, 'Deployment follows the real sequence and stops cleanly at the step that fails.')}
      <Deploy w={x.w} t={x.t} change={change} go={goStage} server={server} focus={x.query.get('focus') ?? undefined} blocked={blocked}/>
      <p className="fine">Deployments are simulated and labelled until the production hosting connection is confirmed.</p></section>;
  }
  return <section className="p27-page deliver27">{head(<>Confirm what’s live behaves like what you tested</>, 'Independent checks run against the deployed version. They read; they never book, send or change anything.')}
    <Verify w={x.w} t={x.t} client={x.client} change={change} go={goStage} server={server} focus={x.query.get('focus') ?? undefined}/></section>;
}

/* ---------- C1 · Setup & access ---------- */

const connLabel: Record<Connection, string> = { none: 'Not set up', requested: 'Requested from the client', sandbox: 'Connected · sandbox', unavailable: 'They don’t have one' };

function Setup({ w, t, client, changeWork, go, gate }: PW & { gate: React.ReactNode }) {
  const change = changeWork(w.id);
  const [copied, setCopied] = useFlash(5000);
  const c = w.config;
  const needed = requiredIntegrations(t, c.capabilities);
  const requested = needed.filter(i => c.connections[i.id] === 'requested');
  const open = needed.filter(i => !['sandbox', 'unavailable'].includes(c.connections[i.id] ?? 'none')).length + (c.dataAccess ? 0 : 1) + (c.assistantName.trim() ? 0 : 1);
  const set = (id: string, state: Connection, text: string) => change(y => { y.config.connections[id] = state; log(y, text); });
  const request = needed.filter(i => c.connections[i.id] !== 'sandbox' && c.connections[i.id] !== 'unavailable');
  const message = `Hi, to set up ${c.assistantName || 'the assistant'} we need access to:\n${request.map(i => `- ${c.systems?.[i.id] && c.systems[i.id] !== 'none' ? c.systems[i.id] : i.name}: ${i.scope.toLowerCase()}`).join('\n')}\n\nPlease grant it through the system’s own sign-in when we send the authorization link. Never send passwords or keys by email.`;
  async function copy() { try { await navigator.clipboard.writeText(message); setCopied('Access request copied. Send it from your own email.'); } catch { setCopied('Copy failed. Select the text instead.'); } }
  return <section className="p27-page deliver27 setup27">
    <Headline title={<>Get the access it needs from {client.name}</>} lede={<>Only the access in the approved scope. {client.name} grants it through each system’s own sign-in; nobody shares a password.</>}/>
    {gate}
    <h2 className="p27-sub">Systems</h2>
    {!needed.length && <p className="muted">This configuration needs no external systems.</p>}
    <ul className="conn27">{needed.map(i => { const st = c.connections[i.id] ?? 'none'; const sys = c.systems?.[i.id]; const custom = isCustomSystem(i, sys); return <li key={i.id} className={st}>
      <Plug size={18} aria-hidden="true"/>
      <div className="grow"><strong>{sys && sys !== 'none' ? sys : i.name}{custom && <span className="tag pending">Custom connector</span>}</strong><small>{i.name} · access: {i.scope.toLowerCase()}</small>
        <Status tone={st === 'sandbox' ? 'ok' : st === 'requested' ? 'warn' : st === 'unavailable' ? 'bad' : 'idle'}>{connLabel[st]}</Status></div>
      <div className="row">
        {st === 'none' && <><button type="button" className="btn-ghost sm" onClick={() => set(i.id, 'requested', 'Requested ' + i.name + ' access from ' + client.name + '.')}><Mail size={13}/> Request from {client.name}</button>
          <button type="button" className="btn-ghost sm" onClick={() => set(i.id, 'sandbox', 'Connected ' + i.name + ' to a sandbox (simulated).')}><KeyRound size={13}/> Authorize (simulated)</button></>}
        {st === 'requested' && <button type="button" className="btn-ghost sm" onClick={() => set(i.id, 'sandbox', client.name + ' authorized ' + i.name + ' (simulated).')}><Check size={13}/> Mark as granted</button>}
        {st !== 'none' && <button type="button" className="btn-link sm" onClick={() => set(i.id, 'none', 'Reset ' + i.name + ' access.')}>Reset</button>}
        {st === 'none' && <button type="button" className="btn-link sm" onClick={() => set(i.id, 'unavailable', client.name + ' has no ' + i.name.toLowerCase() + '.')}>They don’t have one</button>}
      </div></li>; })}</ul>
    {request.length > 0 && <Disclosure title="Access request to send"><pre className="brief-md">{message}</pre><button type="button" className="btn-ghost sm" onClick={copy}><Copy size={13}/> Copy request</button>{copied && <p className="copied" role="status">{copied}</p>}</Disclosure>}
    <p className="fine">Authorization here is simulated. In a real deployment each system is connected through its OAuth sign-in or a secrets store, never through chat, email or documents.</p>
    <h2 className="p27-sub">Approval and contacts</h2>
    <Toggle checked={c.dataAccess} label={client.name + ' approved this data access'} detail={needed.length ? needed.map(i => i.scope.toLowerCase()).join('; ') : 'The solution’s use of their data'} onChange={v => change(y => { y.config.dataAccess = v; log(y, v ? 'Recorded the client’s approval for data access.' : 'Removed the data access approval.'); })}/>
    <div className="p27-fields two">
      <label className="ed2-field"><span>Assistant name</span><input value={c.assistantName} maxLength={60} onChange={e => change(y => { y.config.assistantName = e.target.value; })} placeholder={client.name + ' assistant'}/></label>
      <label className="ed2-field"><span>Escalation email <small>Who hears about errors and handoffs</small></span><input type="email" value={c.contact} maxLength={120} onChange={e => change(y => { y.config.contact = e.target.value; })} placeholder={'ops@' + (hostOf(client.website) || 'client.com')}/></label>
    </div>
    <Dock note={requested.length ? <span className="muted">Saved. Waiting on {client.name} for {requested.map(i => i.name.toLowerCase()).join(', ')}; it’s on Home until then.</span> : open ? <span className="muted">{open} item{open === 1 ? '' : 's'} open · the build shows what each blocks</span> : accessReady(t, w) && <span className="muted"><Check size={14}/> Ready</span>}>
      <button className="btn-primary lg" onClick={() => go('deliver', 'build')}>Start building <ArrowRight size={18}/></button>
    </Dock>
  </section>;
}

/* ---------- C2 · Build ---------- */

function BuildStep({ w, t, client, works, p, changeWork, go, gate, href, server }: PW & { gate: React.ReactNode; server: Server }) {
  const change = changeWork(w.id);
  const [ms, setMs] = useState<number>();
  const [round, setRound] = useState(0);
  const run = currentBuild(w);
  const last = w.build;
  const stale = last && !run;
  const plan = useMemo(() => runBuild(w, t, client), [w, t, client]);
  const blockers = plan.steps.filter(s => s.status !== 'done' && s.id !== 'assemble');
  const approvedIn = p.agreement?.proposal;
  function build() {
    const start = performance.now();
    server.build().then(() => { setMs(performance.now() - start); setRound(r => r + 1); }).catch(() => {});
  }
  const markCustom = (id: string, by: 'developer' | 'assistance') => change(y => {
    y.customBuilt = { ...y.customBuilt, [id]: by };
    if (by === 'assistance') y.estimate = withHelp(y.estimate, 'implementation', true);
    log(y, `Recorded the ${t.integrations.find(i => i.id === id)?.name ?? id} connector as built ${by === 'developer' ? 'by your developer' : 'with WeKan AI Studios implementation assistance'}.`);
  });
  const steps = run?.steps ?? [];
  const failed = steps.filter(s => s.status !== 'done' && s.id !== 'assemble');
  const custom = plan.steps.some(s => s.fix === 'custom');
  return <section className="p27-page deliver27 build27">
    <Headline title={<>Build {nameOf(w)} for {client.name}</>}
      lede={<>{approvedIn ? <>From the configuration {client.name} approved in proposal v{approvedIn}.</> : <>From the current configuration.</>} Building assembles and checks it; nothing is published.</>}/>
    {gate}
    {stale && <p className="notice"><CircleAlert size={15}/> The configuration changed after the last build on {fmtDate(last.at)}. Build again to use it.</p>}
    {!run && blockers.length > 0 && <div className="notice build28-need" role="note"><CircleAlert size={15}/><div>
      <strong>{blockers.length === 1 ? 'One thing' : blockers.length + ' things'} will stop this build</strong>
      <ul>{blockers.map(s => <li key={s.id}>{s.name}: {s.detail}{' '}
        {s.fix === 'setup' && <a className="btn-link sm" href={href('deliver', 'setup')}>Fix in Setup & access</a>}
        {s.fix === 'scope' && <a className="btn-link sm" href={href('discover', 'scope')}>Change the scope</a>}
        {s.fix === 'custom' && <span className="row">
          <button type="button" className="btn-ghost sm" onClick={() => markCustom(s.id.replace(/^conn-/, ''), 'developer')}>Our developer built it</button>
          <button type="button" className="btn-ghost sm" onClick={() => markCustom(s.id.replace(/^conn-/, ''), 'assistance')}>Studios implementation assistance</button></span>}</li>)}</ul></div></div>}
    {run ? <div key={round} className={'build-run ' + (run.ok ? 'ok' : 'bad')} aria-live="polite">
      <p className="run-bar-lite">{run.ok ? <><Check size={16}/> Built · every step passed</> : <><CircleAlert size={16}/> Stopped at {failed.length} step{failed.length === 1 ? '' : 's'}</>}
        {ms !== undefined && <small>Ran in {ms < 1 ? '<1' : Math.round(ms)} ms</small>}</p>
      <ol className="build-steps">{steps.map((s, i) => <li key={s.id} className={s.status} style={{ ['--i' as string]: i }}>
        <span className="node" aria-hidden="true">{s.status === 'done' ? <Check size={14}/> : s.status === 'failed' ? <CircleAlert size={14}/> : <CircleDashed size={14}/>}</span>
        <div className="grow"><strong>{s.name}</strong><small>{s.detail}</small>
          {run && s.status !== 'done' && s.fix === 'setup' && <a className="btn-link sm" href={href('deliver', 'setup')}><Wrench size={13}/> Fix in Setup & access</a>}
          {run && s.status !== 'done' && s.fix === 'scope' && <a className="btn-link sm" href={href('discover', 'scope')}><Wrench size={13}/> Change the scope</a>}
          {run && s.fix === 'custom' && <span className="row">{(() => { const id = s.id.replace(/^conn-/, ''); return <>
            <button type="button" className="btn-ghost sm" onClick={() => markCustom(id, 'developer')}>Our developer built it</button>
            <button type="button" className="btn-ghost sm" onClick={() => markCustom(id, 'assistance')}>Studios implementation assistance</button></>; })()}</span>}
        </div></li>)}</ol>
      {failed.some(s => s.fix === 'custom') && <p className="fine">Recording a custom connector as built is your statement, not a check. The tests exercise it against the sandbox before anything deploys.</p>}
    </div>
    : <div className="build-run plan">
      <p className="run-bar-lite"><CircleDashed size={16}/> {last ? 'Not built with the current configuration' : 'What the build prepares'}</p>
      <ol className="build-steps">{plan.steps.map(s => <li key={s.id} className="todo"><span className="node" aria-hidden="true"><CircleDashed size={14}/></span>
        <div className="grow"><strong>{s.name}</strong><small>{s.status === 'done' ? s.detail : s.id === 'assemble' ? 'Tools and resources, each with its declared access' : 'Checked when you build'}</small></div></li>)}</ol>
      {custom && <p className="fine">Includes a custom connector: a developer or Studios implementation assistance builds it against the system’s API.</p>}
    </div>}
    <Dock note={works.length > 1 && <span className="muted">{works.filter(built).length} of {works.length} solutions built</span>}>
      {run?.ok ? <><button className="btn-ghost lg" onClick={build}><RotateCcw size={16}/> Build again</button><button className="btn-primary lg" onClick={() => go('deliver', 'test')}>Run tests <ArrowRight size={18}/></button></>
        : <button className="btn-primary lg" onClick={build}>{last ? 'Build again' : 'Build solution'} <Hammer size={18}/></button>}
    </Dock>
  </section>;
}
