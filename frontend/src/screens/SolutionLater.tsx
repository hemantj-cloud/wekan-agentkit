import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CircleAlert, CircleDashed, ExternalLink, Link2, Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  currentTests, demoClientForV18, deploySteps, deployable, economics, enabledCapabilities, envLabel, envOf, envs, fingerprint, health, latestRelease,
  liveRelease, needsAppReview, workNextStep, num, pct, previewed, requiredIntegrations, usdc, verified,
  type Env, type Release, type Stage, type Work,
} from '@agentkit/domain';
import { Demo, shareLink } from './Demo';
import { surfaceNoun } from './Opportunity';
import { Disclosure, Dock, Flash, Segmented, Status, useFlash } from './ui';
import { StageHead, type StageProps } from './Solution';
import { advanceRelease, deploy, patchIncident, patchWork, verifyRelease } from '../api/work';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------------- Preview ---------------- */

function Preview({ w, t, client, action, go }: StageProps) {
  const [copied, setCopied] = useState('');
  const marking = useRef(false);
  const ready = deployable(w);
  const mark = () => {
    if (previewed(w) || marking.current) return;
    marking.current = true;
    action(() => patchWork(w.id, { previewed: true })).catch(() => undefined).finally(() => { marking.current = false; });
  };
  async function copy() {
    const url = shareLink(t, demoClientForV18(client), w.config.capabilities, w.config.approval);
    try { await navigator.clipboard.writeText(url); setCopied('Demo link copied. It opens the simulated demo, with no economics.'); }
    catch { setCopied('Copy this link: ' + url); }
  }
  return <section className="preview-stage">
    <StageHead stage="preview"><span className="env-tag draft">Pre-deployment preview · draft · simulated</span></StageHead>
    <div className="preview-frame"><Demo t={t} client={demoClientForV18(client)} caps={w.config.capabilities} assistantName={w.config.assistantName} approval={w.config.approval} variant="immersive" onInteract={mark}/></div>
    <Dock note={!ready && <span className="warning"><CircleAlert size={15}/> {currentTests(w) ? 'Some checks are failing.' : 'Run the tests for this configuration first.'}</span>}>
      <button className="btn-ghost lg" onClick={copy}><Link2 size={16}/> Share with {client.name}</button>
      {ready ? <button className="btn-primary lg" onClick={() => { mark(); go('deploy'); }}>Deploy solution <ArrowRight size={18}/></button>
        : <button className="btn-primary lg" onClick={() => go('test')}>Open tests</button>}
    </Dock>
    {copied && <p className="copied" role="status">{copied}</p>}
  </section>;
}

/* ---------------- Deploy ---------------- */

const envInfo: Record<Env, { who: string; data: string }> = {
  development: { who: 'Only you', data: 'Sample data and sandbox connections' },
  staging: { who: 'You and the client’s reviewers', data: 'Sandbox connections, client-approved test accounts' },
  production: { who: 'The client’s customers or staff', data: 'Live connections, after the client approves access' },
};

function Deploy({ w, t, action, go, focus }: StageProps) {
  const [env, setEnv] = useState<Env>(envs.includes(focus as Env) ? focus as Env : 'production');
  const [failAt, setFailAt] = useState(-1);
  const [active, setActive] = useState<number>();
  const [error, setError] = useState('');
  const fp = fingerprint(w);
  const latest = latestRelease(w, env);
  const release = latest?.fingerprint === fp ? latest : undefined;
  const live = liveRelease(w, env);
  const interrupted = release?.status === 'deploying' && active === undefined;
  const ref = useRef(w);
  ref.current = w;
  // The server owns the sequence; this only paces it, one step per request.
  useEffect(() => {
    if (active === undefined) return;
    const current = ref.current.releases.find(r => r.version === active);
    if (!current || current.status !== 'deploying') { setActive(undefined); return; }
    const id = window.setTimeout(() => {
      const fail = failAt === current.step;
      if (fail) setFailAt(-1);
      action(() => advanceRelease(w.id, current.version, fail)).catch(e => { setError((e as Error).message); setActive(undefined); });
    }, 850);
    return () => clearTimeout(id);
  }, [active, w.releases]); // eslint-disable-line react-hooks/exhaustive-deps
  async function start() {
    if (active !== undefined) return;
    setError('');
    try {
      const r = await action(() => deploy(w.id, env));
      if (!r.noop && r.version !== undefined) setActive(r.version);
    } catch (e) { setError((e as Error).message); }
  }
  const caps = enabledCapabilities(t, w.config.capabilities);
  const liveCaps = live ? new Set(enabledCapabilities(t, live.config.capabilities).map(c => c.id)) : undefined;
  const added = liveCaps ? caps.filter(c => !liveCaps.has(c.id)) : [];
  const removed = live ? enabledCapabilities(t, live.config.capabilities).filter(c => !caps.some(x => x.id === c.id)) : [];
  if (!deployable(w) && !(release && release.status !== 'superseded')) return <section><StageHead stage="deploy"/>
    <p className="warning" role="status"><CircleAlert size={15}/> {currentTests(w) ? 'Some checks are failing.' : 'Run the tests for this configuration first.'} Deployment stays locked until every blocking check passes.</p>
    <Dock><button className="btn-primary lg" onClick={() => go('test')}>Open tests</button></Dock></section>;
  const busy = active !== undefined;
  const nextVersion = release?.version ?? Math.max(0, ...w.releases.map(x => x.version)) + 1;
  const progress = !release || release.status === 'superseded' ? 0 : release.status === 'live' ? deploySteps.length : release.step;
  const stepState = (i: number) => !release || release.status === 'superseded' ? 'wait' : release.status === 'live' || i < release.step ? 'done' : release.status === 'failed' && i === release.failedStep ? 'fail' : release.status === 'deploying' && i === release.step ? (busy ? 'run' : 'paused') : 'wait';
  return <section className="deploy">
    <StageHead stage="deploy"><span className="env-tag draft">Simulated deployment · nothing is published</span></StageHead>
    <div className="env-pick" aria-disabled={busy}>
      <Segmented label="Environment" value={env} onChange={v => { if (!busy) setEnv(v); }} options={envs.map(e => ({ value: e, label: envLabel[e] + (liveRelease(w, e) ? ' · v' + liveRelease(w, e)!.version : '') }))}/>
      <p className="env-line">{envInfo[env].who} · {envInfo[env].data}</p>
    </div>
    {error && <p className="warning" role="alert"><CircleAlert size={15}/> {error}</p>}
    <div className={'pipeline' + (release?.status === 'live' ? ' is-live' : release?.status === 'failed' ? ' is-failed' : '')} aria-live="polite">
      <div className="pipe-track" aria-hidden="true"><i style={{ width: progress / deploySteps.length * 100 + '%' }}/></div>
      <ol>{deploySteps.map((s, i) => { const st = stepState(i); return <li key={s} className={st}>
        <span className="node" aria-hidden="true">{st === 'done' ? <Check size={16}/> : st === 'fail' ? <CircleAlert size={16}/> : st === 'run' ? <Loader2 size={16} className="spin"/> : i + 1}</span>
        <span className="label">{s}</span>{st === 'fail' && <small>Simulated failure. Nothing else is affected.</small>}</li>; })}</ol>
      {release?.status === 'live' && <div className="pipe-done"><span className="burst" aria-hidden="true"><Check size={26}/></span><strong>Version {release.version} is live on {envLabel[env]} in simulation</strong><small>Passed its health check.</small></div>}
    </div>
    <Dock note={interrupted && <span className="warning"><CircleAlert size={15}/> Interrupted at “{deploySteps[release!.step]}”.</span>}>
      {release?.status === 'live' ? <button className="btn-primary lg" onClick={() => go('verify', '?focus=' + env)}>Verify deployment <ArrowRight size={18}/></button>
        : release?.status === 'failed' ? <button className="btn-primary lg" onClick={start}><RotateCcw size={16}/> Retry from “{deploySteps[release.failedStep ?? 0]}”</button>
        : interrupted ? <button className="btn-primary lg" onClick={start}>Resume deployment</button>
        : <button className="btn-primary lg" disabled={busy} aria-busy={busy} onClick={start}>Deploy to {envLabel[env]} {busy ? <Loader2 size={18} className="spin"/> : <ArrowRight size={18}/>}</button>}
    </Dock>
    <div className="quiet-stack">
      <Disclosure title={'Release details · version ' + nextVersion}><dl className="facts">
        <div><dt>Surface</dt><dd>{t.surfaceLabel}</dd></div>
        <div><dt>Capabilities</dt><dd>{caps.map(c => c.name).join(', ')}</dd></div>
        <div><dt>Connections</dt><dd>{requiredIntegrations(t, w.config.capabilities).map(i => i.name + ' (sandbox)').join(', ') || 'None'}</dd></div>
        <div><dt>Currently running</dt><dd>{live ? 'Version ' + live.version + ' since ' + fmtDate(live.finishedAt ?? live.startedAt) : 'Nothing yet'}</dd></div>
        {live && <div><dt>Changes from v{live.version}</dt><dd>{added.length || removed.length ? [...added.map(c => '+ ' + c.name), ...removed.map(c => '− ' + c.name)].join(', ') : 'Settings only'}</dd></div>}
      </dl>
        <p className="fine">Deployments are simulated on the server: they follow the real sequence, failure handling and versioning, but nothing is published and no hosting is provisioned.{needsAppReview(t, w.config.capabilities) ? ' After a real deployment, the ChatGPT app is submitted for review before shoppers can find it.' : ''}</p></Disclosure>
      {w.releases.length > 0 && <Disclosure title={'Release history (' + w.releases.length + ')'}><ul className="plain">{[...w.releases].reverse().map(x => <li key={x.version}>v{x.version} · {envLabel[envOf(x)]} · {x.status === 'superseded' ? 'replaced' : x.status}{verified(x) ? ' · verified' : ''} · {fmtDate(x.finishedAt ?? x.startedAt)}</li>)}</ul></Disclosure>}
      {!busy && release?.status !== 'live' && <Disclosure title="Practice: what a failure looks like"><label className="mini-field"><span>Fail at step</span><select value={failAt} onChange={e => setFailAt(Number(e.target.value))}><option value={-1}>Don’t fail</option>{deploySteps.map((s, i) => <option key={s} value={i}>{s}</option>)}</select></label><p className="muted">A practice failure, labelled as such in the log. Retrying reuses the same version, so a failure never creates a duplicate deployment.</p></Disclosure>}
    </div>
  </section>;
}

/* ---------------- Verify ---------------- */

const verifyChecks = ['Health check', 'Matches the tested configuration', 'Customer journey on the deployed version', 'Connections', 'Escalation route'];

function Verify({ w, t, client, action, go, focus }: StageProps) {
  const wanted = envs.includes(focus as Env) ? focus as Env : undefined;
  const lives = envs.map(e => liveRelease(w, e)).filter((r): r is Release => Boolean(r)).sort((a, b) => b.version - a.version);
  const [env, setEnv] = useState<Env | undefined>(wanted && liveRelease(w, wanted) ? wanted : lives[0] && envOf(lives[0]));
  const [busy, setBusy] = useState(false);
  const release = env ? liveRelease(w, env) : undefined;
  if (!release) return <section><StageHead stage="verify"/><p className="lede">Nothing is deployed yet. Deploy a tested version, then confirm it here.</p><Dock><button className="btn-primary lg" onClick={() => go('deploy')}>Go to deployment</button></Dock></section>;
  const v = release.verification;
  const ok = verified(release);
  const url = shareLink(t, demoClientForV18(client), release.config.capabilities, release.config.approval);
  const run = async () => { if (busy) return; setBusy(true); try { await action(() => verifyRelease(w.id, release.version)); } catch { /* shown by the route */ } finally { setBusy(false); } };
  return <section className="verify">
    <StageHead stage="verify">{lives.length > 1 && <Segmented label="Deployed environment" value={env!} onChange={setEnv} options={lives.map(r => ({ value: envOf(r), label: envLabel[envOf(r)] }))}/>}</StageHead>
    <div className="verify-grid">
      <div className="deployed-frame">
        <div className="deployed-bar"><span className="live-dot" aria-hidden="true"/><strong>Deployed · {envLabel[envOf(release)]} · v{release.version} · simulated</strong><span className="spacer"/>
          <a className="btn-link sm" href={url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> Open demo link</a></div>
        <Demo t={t} client={demoClientForV18(client)} caps={release.config.capabilities} assistantName={release.config.assistantName} approval={release.config.approval} site={client.site}/>
        <p className="fine">Runs the deployed configuration, not your draft. The link opens the public simulated demo; a real deployment has its own URL.</p>
      </div>
      <div className="checks">
        <h3>Verification</h3>
        <ul className="check-list">{(v?.results ?? verifyChecks.map(name => ({ name, passed: false, actual: '' }))).map(r => <li key={r.name} className={!v ? 'wait' : r.passed ? 'pass' : 'fail'}><span aria-hidden="true">{!v ? <CircleDashed size={14}/> : r.passed ? <Check size={14}/> : <CircleAlert size={14}/>}</span><div><strong>{r.name}</strong>{r.actual && <small>{r.actual}</small>}</div></li>)}</ul>
        {v && <p className={ok ? 'success' : 'warning'} role="status">{ok ? <><Check size={15}/> All checks passed · {new Date(v.at).toLocaleString()}</> : <><CircleAlert size={15}/> Some checks failed. Fix them in Build, then test and deploy again.</>}</p>}
      </div>
    </div>
    <Dock>
      {!v || !ok ? <button className="btn-primary lg" disabled={busy} aria-busy={busy} onClick={run}>{v ? 'Verify again' : 'Run verification'} {busy ? <Loader2 size={18} className="spin"/> : <ShieldCheck size={18}/>}</button>
        : envOf(release) === 'production' ? <button className="btn-primary lg" onClick={() => go('maintain')}>Start monitoring <ArrowRight size={18}/></button>
        : <button className="btn-primary lg" onClick={() => go('deploy', '?focus=production')}>Promote to Production <ArrowRight size={18}/></button>}
    </Dock>
  </section>;
}

/* ---------------- Maintain ---------------- */

function Spark({ w }: { w: Work }) {
  const months = (w.usage ?? []).slice(-6);
  const max = Math.max(w.estimate.volume, ...months.map(m => m.units), 1);
  return <div className="spark" role="img" aria-label={'Usage by month against the estimate: ' + months.map(m => m.period + ' ' + num(m.units)).join(', ')}>
    <b style={{ bottom: w.estimate.volume / max * 100 + '%' }} aria-hidden="true"/>
    {months.map((m, i) => <i key={m.period} style={{ height: Math.max(4, m.units / max * 100) + '%', ['--i' as string]: i }} className={m.units > w.estimate.volume * 1.25 ? 'over' : ''}/>)}
  </div>;
}

function Maintain({ w, t, client, action, go }: StageProps) {
  const [flash, setFlash] = useFlash();
  const [checking, setChecking] = useState('');
  const live = liveRelease(w);
  if (!live) return <section><StageHead stage="maintain"/><p className="lede">Once the solution is live on Production, its health, usage and costs appear here.</p><Dock><button className="btn-primary lg" onClick={() => go('deploy')}>Go to deployment</button></Dock></section>;
  const h = health(w);
  const period = w.usage?.at(-1);
  const projected = economics(t, live.config.capabilities, { ...w.estimate, model: live.model });
  const recorded = period ? economics(t, live.config.capabilities, { ...w.estimate, model: live.model }, period.units) : undefined;
  const open = (w.incidents ?? []).filter(i => !i.resolved);
  const ratio = period ? period.units / Math.max(1, w.estimate.volume) : 0;
  async function incident(id: string, body: { reconnected?: true; resolved?: true }) {
    if (checking) return;
    setChecking(id);
    try { await action(() => patchIncident(w.id, id, body)); if (body.resolved) setFlash('Health check passed. Incident resolved.'); }
    catch { /* shown by the route */ } finally { setChecking(''); }
  }
  const actions: ReactNode[] = [
    !verified(live) && <p key="v" className="notice">Version {live.version} hasn’t been verified. <button className="btn-link sm" onClick={() => go('verify', '?focus=production')}>Verify it</button></p>,
    fingerprint(w) !== live.fingerprint && <p key="d" className="notice">Your draft differs from live version {live.version}. <button className="btn-link sm" onClick={() => go('test')}>Test and deploy the changes</button></p>,
    h.state === 'usage' && recorded && <p key="u" className="notice">Usage is {ratio.toFixed(1)}× the estimate. At this volume your monthly profit is {usdc(recorded.monthlyProfit)} ({pct(recorded.monthlyMargin)}). <Link className="btn-link sm" to={'/solutions/' + w.id + '/economics'}>Review pricing</Link></p>,
  ].filter(Boolean);
  return <section className="maintain">
    <div className={'health health-' + h.state}><Status tone={h.state === 'ok' ? 'ok' : 'warn'}>{h.label}</Status><h2>{h.state === 'ok' ? client.name + '’s ' + surfaceNoun(t) + ' is running' : workNextStep(w)}</h2>
      <p className="muted">Production v{live.version} since {fmtDate(live.finishedAt ?? live.startedAt)} · simulated deployment</p></div>
    <Flash message={flash}/>
    {open.map(i => <div key={i.id} className="incident" role="alert"><strong><CircleAlert size={16}/> {i.title}</strong><p>{i.detail}</p>
      <ol className="steps"><li className={i.reconnected ? 'done' : ''}>Reconnect {t.integrations.find(x => x.id === i.integration)?.name ?? 'the connection'} {i.reconnected ? <Check size={14}/> : <button className="btn-ghost sm" disabled={checking === i.id} onClick={() => incident(i.id, { reconnected: true })}>Reconnect (sandbox · simulated)</button>}</li>
        <li>Run a health check {i.reconnected && <button className="btn-primary sm" disabled={checking === i.id} onClick={() => incident(i.id, { resolved: true })}>{checking === i.id ? 'Checking…' : 'Run health check'}</button>}</li></ol></div>)}
    {actions}
    <div className="ops-grid four">
      <div><small>Usage this period</small><strong>{period ? num(period.units) : '—'}</strong><span>{period ? `${t.usage.unit} · ${Math.round(ratio * 100)}% of estimate` : 'No usage recorded yet'}</span>
        {period && <Spark w={w}/>}</div>
      <div><small>Availability</small><strong>{period ? period.availability.toFixed(2) + '%' : '—'}</strong><span>{period ? 'Target 99.9%' : 'Nothing measured yet'}</span></div>
      <div><small>Errors</small><strong>{period ? num(period.errors) : '—'}</strong><span>{period ? (period.units ? (period.errors / period.units * 100).toFixed(2) + '% of ' + t.usage.unit : '') : 'No traffic yet'}</span></div>
      <div><small>Operating cost</small><strong>{usdc(recorded?.monthlyCost ?? projected.monthlyCost)}</strong><span>{recorded ? 'at recorded usage' : 'projected per month (estimate)'}</span></div>
    </div>
    <p className="fine">{period ? 'Usage recorded for this solution.' : 'No usage recorded yet. Simulated deployments receive no real traffic, so usage stays empty until a real deployment reports it.'} <Link className="btn-link sm" to="/billing">Open billing</Link></p>
    <Disclosure title="Activity log"><ul className="log">{[...(w.log ?? [])].reverse().map((l, i) => <li key={i}><time>{new Date(l.at).toLocaleString()}</time>{l.text}</li>)}</ul></Disclosure>
    <Disclosure title="Maintenance routine"><ul className="plain">{t.maintenance.map(m => <li key={m}>{m}</li>)}</ul></Disclosure>
  </section>;
}

/** Preview, Deploy, Verify and Maintain. */
export const laterStages: Partial<Record<Stage, (p: StageProps) => ReactNode>> = {
  preview: p => <Preview {...p}/>,
  deploy: p => <Deploy {...p}/>,
  verify: p => <Verify {...p}/>,
  maintain: p => <Maintain {...p}/>,
};
