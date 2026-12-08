import { useState } from 'react';
import { ArrowRight, Archive, Check, CircleAlert, RefreshCw, UserRoundCog } from 'lucide-react';
import { defaultValue, enabledCapabilities, requiredIntegrations, ruleText, ruleValues, rulesFor } from '@agentkit/domain';
import { projectLedger } from '@agentkit/domain';
import {
  envLabel, envOf, envs, fingerprint, health, latestRelease, liveRelease, log, nextStep, stageAt, stageFor, verified,
  type Release, type Stage,
} from '@agentkit/domain';
import { num, pct, usd, usdc } from '@agentkit/domain';
import { surfaceNoun } from './Opportunity';
import { decisionLabel } from '@agentkit/domain';
import { Maintain, ToolInspector, type Go } from './Solution';
import { Disclosure, Dock, Status, useFlash } from './ui';
import { Headline, fmtDate, fmtWhen, now, type PW } from '../screens/project/Project';
import { nameOf } from '@agentkit/domain';
import { serverFor } from './Deliver';

const titles: Record<string, string> = {
  overview: 'How it’s running', analytics: 'What it’s doing for the client', versions: 'Deployments and versions', monitoring: 'Incidents and activity',
  configuration: 'What’s configured', access: 'Who can reach what', usage: 'Usage and billing', history: 'Everything that happened',
};

export function Live(x: PW & { live: boolean }) {
  const { w, t, client, step, go, edit, p } = x;
  const change = x.changeWork(w.id);
  const goStage: Go = (s: Stage, query?: string) => {
    const focus = new URLSearchParams(query?.replace(/^\?/, '')).get('focus') ?? undefined;
    if (s === 'build') return go('deliver', focus ? 'setup' : 'build');
    const at = stageAt(s);
    go(at.phase, at.step, focus ? { focus } : undefined);
  };
  const live = liveRelease(w);
  const update = () => {
    edit(s => {
      const wk = s.work.find(y => y.id === w.id);
      const pr = s.projects?.find(y => y.id === p.id);
      if (!wk || !pr || !live) return;
      if (!wk.updating) { wk.updating = { at: now(), from: live.version }; log(wk, `Started preparing an update to v${live.version}.`); }
      pr.updatedAt = now();
    });
    go('discover', 'scope');
  };
  const updateBtn = live && step !== 'history' && step !== 'access' && step !== 'usage'
    ? <button type="button" className="btn-ghost" onClick={update}><RefreshCw size={15}/> {w.updating ? 'Continue the update' : 'Update solution'}</button> : null;
  const h = health(w);
  const title = step === 'overview' && live ? (h.state === 'ok' ? `${client.name}’s ${surfaceNoun(t)} is running` : nextStep(w)) : titles[step] ?? titles.overview;
  const headline = <Headline title={title} lede={live ? <>{nameOf(w)} · Production v{live.version} since {fmtDate(live.finishedAt ?? live.startedAt)} · simulated deployment</> : `${nameOf(w)} isn’t live yet.`}>{updateBtn}</Headline>;
  if (!live && step !== 'history' && step !== 'access') {
    const at = stageAt(stageFor(w));
    return <section className="p27-page narrow">{headline}<p className="lede">Once a verified version runs in Production, its health, usage and history appear here.</p>
      <Dock><button className="btn-primary lg" onClick={() => go(at.phase, at.step)}>{nextStep(w)} <ArrowRight size={18}/></button></Dock></section>;
  }
  return <section className="p27-page live27">
    {headline}
    {step === 'overview' && <Maintain w={w} t={t} client={client} go={goStage} link={(path: string) => x.link(path)} server={serverFor(x)}/>}
    {step === 'analytics' && <Analytics {...x}/>}
    {step === 'versions' && <Versions {...x}/>}
    {step === 'monitoring' && <Monitoring {...x}/>}
    {step === 'configuration' && <Configuration {...x}/>}
    {step === 'access' && <Access {...x}/>}
    {step === 'usage' && <Usage {...x}/>}
    {step === 'history' && <History {...x}/>}
  </section>;
}

function Analytics({ w, t }: PW) {
  const months = w.usage ?? [];
  const value = t.value.sentence({ ...defaultValue(t), ...w.estimate.value });
  if (!months.length) return <p className="muted">No usage recorded yet. Simulated deployments receive no real traffic.</p>;
  const total = months.reduce((s, m) => s + m.units, 0);
  const errors = months.reduce((s, m) => s + m.errors, 0);
  return <>
    <p className="ops-value">Estimated value for the client: {value}</p>
    <div className="ops-grid four">
      <div><small>{t.usage.unit.charAt(0).toUpperCase() + t.usage.unit.slice(1)} to date</small><strong>{num(total)}</strong><span>over {months.length} month{months.length === 1 ? '' : 's'}</span></div>
      <div><small>Monthly estimate</small><strong>{num(w.estimate.volume)}</strong><span>from the scope</span></div>
      <div><small>Error rate</small><strong>{total ? (errors / total * 100).toFixed(2) + '%' : '—'}</strong><span>{num(errors)} errors</span></div>
      <div><small>Availability</small><strong>{months.at(-1)!.availability.toFixed(2)}%</strong><span>latest month</span></div>
    </div>
    <table className="bill-table" tabIndex={0} aria-label="Usage by month"><thead><tr><th scope="col">Month</th><th scope="col" className="r">{t.usage.unit}</th><th scope="col" className="r">vs estimate</th><th scope="col" className="r">Errors</th></tr></thead>
      <tbody>{[...months].reverse().map(m => <tr key={m.period}><th scope="row">{m.period}</th><td className="r">{num(m.units)}</td><td className="r">{pct(m.units / Math.max(1, w.estimate.volume) * 100)}</td><td className="r">{num(m.errors)}</td></tr>)}</tbody></table>
    <p className="fine">Recorded usage.</p>
  </>;
}

const releaseLabel = (r: Release) => r.status === 'superseded' ? 'Replaced' : r.status === 'live' ? (verified(r) ? 'Live · verified' : 'Live') : r.status === 'failed' ? 'Failed' : 'Deploying';
const releaseTone = (r: Release): 'ok' | 'warn' | 'bad' | 'idle' => r.status === 'live' ? (verified(r) ? 'ok' : 'warn') : r.status === 'failed' ? 'bad' : r.status === 'superseded' ? 'idle' : 'warn';

function Versions({ w, t }: PW) {
  const fp = fingerprint(w);
  return <>
    <div className="env-cards">{envs.map(e => { const r = liveRelease(w, e); return <div key={e}><small>{envLabel[e]}</small><strong>{r ? 'v' + r.version : 'Nothing deployed'}</strong>
      {r && <span>{verified(r) ? <Status tone="ok">Verified</Status> : <Status tone="warn">Not verified</Status>} {r.fingerprint === fp ? 'matches your draft' : 'differs from your draft'}</span>}</div>; })}</div>
    <table className="bill-table" tabIndex={0} aria-label="Versions"><thead><tr><th scope="col">Version</th><th scope="col">Environment</th><th scope="col">Status</th><th scope="col" className="r">Capabilities</th><th scope="col" className="r">Date</th></tr></thead>
      <tbody>{[...w.releases].reverse().map(r => <tr key={r.version}><th scope="row">v{r.version}</th><td>{envLabel[envOf(r)]}</td><td><Status tone={releaseTone(r)}>{releaseLabel(r)}</Status></td>
        <td className="r">{enabledCapabilities(t, r.config.capabilities).length}</td><td className="r">{fmtDate(r.finishedAt ?? r.startedAt)}</td></tr>)}</tbody></table>
    <p className="fine">Every version keeps the exact configuration it shipped with. Updating prepares a new version while the live one keeps serving; to roll back, update to the earlier configuration and deploy it.</p>
  </>;
}

function Monitoring({ w, t, changeWork }: PW) {
  const incidents = [...(w.incidents ?? [])].reverse();
  const h = health(w);
  return <>
    <p className="appr-status"><Status tone={h.state === 'ok' ? 'ok' : 'warn'}>{h.label}</Status><span className="muted">{nextStep(w)}</span></p>
    <h2 className="p27-sub">Incidents</h2>
    {incidents.length ? <ul className="versions">{incidents.map(i => <li key={i.id}><Status tone={i.resolved ? 'ok' : 'bad'}>{i.resolved ? 'Resolved' : 'Open'}</Status><span>{i.title}</span><span>{fmtDate(i.opened)}{i.resolved ? ' → ' + fmtDate(i.resolved) : ''}</span></li>)}</ul>
      : <p className="muted">No incidents.</p>}
    {incidents.some(i => !i.resolved) && <p className="notice"><CircleAlert size={15}/> Resolve it on Overview: reconnect, then run a health check.</p>}
    <h2 className="p27-sub">Activity</h2>
    <ul className="log">{[...(w.log ?? [])].reverse().slice(0, 40).map((l, i) => <li key={i}><time>{fmtWhen(l.at)}</time>{l.text}</li>)}</ul>
  </>;
}

function Configuration({ w, t }: PW) {
  const r = liveRelease(w)!;
  const c = r.config;
  const rules = rulesFor(t, c.capabilities);
  const v = ruleValues(t, c.capabilities, c.rules);
  return <>
    <dl className="facts">
      <div><dt>Assistant</dt><dd>{c.assistantName}</dd></div>
      <div><dt>Escalation</dt><dd>{c.contact || 'Not set'}</dd></div>
      <div><dt>Confirmation</dt><dd>{c.approval ? 'A person confirms consequential actions' : 'Actions run unconfirmed'}</dd></div>
      {rules.map(x => <div key={x.id}><dt>{x.label}</dt><dd>{ruleText(x, v[x.id])}</dd></div>)}
    </dl>
    <ToolInspector t={t} w={{ ...w, config: c }}/>
    <p className="fine">This is the live v{r.version} configuration. To change it, use Update solution: the change goes through scope, approval if the price changes, build, tests and deployment.</p>
  </>;
}

function Access({ state, p, w, t, client, editP, link }: PW) {
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [flash, setFlash] = useFlash(5000);
  const c = (liveRelease(w) ?? latestRelease(w))?.config ?? w.config;
  const team = state.settings?.team ?? [];
  return <>
    <h2 className="p27-sub">{client.name}’s systems</h2>
    <ul className="conn27">{requiredIntegrations(t, c.capabilities).map(i => <li key={i.id} className={c.connections[i.id] ?? 'none'}><div className="grow"><strong>{c.systems?.[i.id] && c.systems[i.id] !== 'none' ? c.systems[i.id] : i.name}</strong><small>{i.scope}</small></div>
      <Status tone={c.connections[i.id] === 'sandbox' ? 'ok' : 'idle'}>{c.connections[i.id] === 'sandbox' ? 'Sandbox · simulated' : 'Not connected'}</Status></li>)}</ul>
    <p className="fine">{c.dataAccess ? `${client.name}’s approval of this access is recorded.` : `${client.name} hasn’t approved data access.`} Revoke access in the provider’s own console; nothing here holds credentials.</p>
    <h2 className="p27-sub">Your team</h2>
    {team.length ? <ul className="versions">{team.map(m => <li key={m.id}><span>{m.name}</span><span className="muted">{m.email}</span><Status tone="idle">{m.role}</Status></li>)}</ul>
      : <p className="muted">Only you. <a className="btn-link sm" href={link('settings/team')}>Invite your team</a></p>}
    <Disclosure title={p.handover ? `Handed over to ${p.handover.to}` : 'Hand over ownership'}>
      {p.handover ? <p className="muted">Recorded {fmtDate(p.handover.at)}{p.handover.note ? ': ' + p.handover.note : ''}. <button type="button" className="btn-link sm" onClick={() => editP(x => { delete x.handover; })}>Clear</button></p>
        : <form className="p27-fields" onSubmit={e => { e.preventDefault(); if (!to.trim()) return; editP(x => { x.handover = { to: to.trim(), at: now(), note: note.trim() || undefined }; }); setFlash('Handover recorded. Nothing was sent.'); setTo(''); setNote(''); }}>
          <label className="ed2-field"><span>To</span><input value={to} maxLength={120} onChange={e => setTo(e.target.value)} placeholder={`${client.name}’s IT team, or a teammate`}/></label>
          <label className="ed2-field"><span>Note <small>Optional</small></span><input value={note} maxLength={200} onChange={e => setNote(e.target.value)}/></label>
          <button className="btn-ghost sm" disabled={!to.trim()}><UserRoundCog size={14}/> Record handover</button></form>}
    </Disclosure>
    <Disclosure title="Archive this project">
      <p className="muted">Archiving hides it from active lists. Nothing is deleted and live versions are untouched; restore it any time.</p>
      <button type="button" className="btn-ghost sm" disabled={Boolean(p.archived)} onClick={() => { editP(x => { x.archived = now(); }); setFlash('Archived. Restore it from the project page.'); }}><Archive size={14}/> {p.archived ? 'Archived' : 'Archive project'}</button>
    </Disclosure>
    {flash && <p className="copied" role="status"><Check size={14}/> {flash}</p>}
  </>;
}

function Usage({ state, p, link }: PW) {
  const l = projectLedger(state, p.id);
  const a = l.actual;
  return <>
    <div className="ops-grid four">
      <div><small>Billed monthly</small><strong>{usd(a.monthlyRevenue)}</strong><span>verified live releases only</span></div>
      <div><small>Monthly cost</small><strong>{usdc(a.monthlyCost)}</strong><span>hosting, AI and maintenance</span></div>
      <div><small>Monthly profit</small><strong className={a.monthlyProfit < 0 ? 'neg' : ''}>{usd(a.monthlyProfit)}</strong><span>{a.monthlyMargin === null ? '—' : pct(a.monthlyMargin) + ' margin'}</span></div>
      <div><small>Projected monthly</small><strong>{usd(l.projected.monthly)}</strong><span>all solutions, once live</span></div>
    </div>
    <p className="fine">Only verified Production releases count as billed. Invoices aren’t issued from this prototype. <a className="btn-link sm" href={link('billing')}>Open billing</a></p>
  </>;
}

function History({ p, works }: PW) {
  type Item = { at: string; text: string; kind: string };
  const items: Item[] = [
    { at: p.createdAt, text: 'Project created', kind: 'Project' },
    ...(p.clientConfirmed ? [{ at: p.clientConfirmed, text: 'Client details confirmed', kind: 'Discovery' }] : []),
    ...(p.problemConfirmed ? [{ at: p.problemConfirmed, text: 'Client understanding confirmed', kind: 'Discovery' }] : []),
    ...(p.solutionsConfirmed ? [{ at: p.solutionsConfirmed, text: 'Solutions confirmed', kind: 'Discovery' }] : []),
    ...(p.designed ? [{ at: p.designed.at, text: 'Scope confirmed', kind: 'Discovery' }] : []),
    ...(p.changes ?? []).map(c => ({ at: c.at, text: c.text + (c.undone ? ' (undone)' : ''), kind: 'Scope' })),
    ...(p.proposals ?? []).flatMap(v => [{ at: v.at, text: `Proposal v${v.version} generated · ${usd(v.setup)} + ${usd(v.monthly)}/mo`, kind: 'Proposal' },
      ...(v.sharedAt ? [{ at: v.sharedAt, text: `Proposal v${v.version} marked as shared`, kind: 'Proposal' }] : []),
      ...(v.decision && v.decision.status !== 'awaiting' ? [{ at: v.decision.at, text: `v${v.version}: ${decisionLabel[v.decision.status]}${v.decision.note ? ' · “' + v.decision.note + '”' : ''}`, kind: 'Proposal' }] : [])]),
    ...works.flatMap(w => (w.log ?? []).map(l => ({ at: l.at, text: (works.length > 1 ? nameOf(w) + ': ' : '') + l.text, kind: 'Implementation' }))),
    ...(p.handover ? [{ at: p.handover.at, text: 'Handed over to ' + p.handover.to, kind: 'Access' }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return <ul className="log history">{items.map((i, n) => <li key={n}><time>{fmtWhen(i.at)}</time><span className="tag">{i.kind}</span>{i.text}</li>)}</ul>;
}
