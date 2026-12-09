import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { defaultCapabilities, defaultEstimate, demoClientFor, economics, exampleDemoClient, num, pct, published, templateById, templates, usd, usdc } from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { createProject } from '../../api/projects';
import { Demo } from '../../v34/Demo';
import { WalkthroughVideo } from '../Video';
import { Disclosure } from '../ui';
import { NotFoundPage } from './parts';

export function Templates() {
  return <section className="page">
    <div className="page-head"><div><h1>Templates</h1></div></div>
    <ul className="template-grid video-grid">{templates.map(t => <li key={t.id} style={{ ['--hue' as string]: t.hue }}>
      <WalkthroughVideo t={t}/>
      <div className="tpl-body">
        <h2>{t.name}</h2>
        <p>{t.tagline}</p>
        <div className="tpl-actions"><Link className="btn-ghost" to={'/projects/new?template=' + t.id}>Start building <ArrowRight size={16}/></Link><Link className="btn-link" to={'/templates/' + t.id}>Explore template</Link></div>
      </div>
    </li>)}</ul>
  </section>;
}

export function TemplateDetail() {
  const { templateId } = useParams();
  const [query, setQuery] = useSearchParams();
  const { data, accept } = useWorkspace();
  const navigate = useNavigate();
  const { state } = data!;
  const t = templateById(templateId);
  const [error, setError] = useState('');
  const starting = useRef(false);
  if (!t) return <NotFoundPage title="Template not found" back="/templates" backLabel="All templates"/>;
  const clientId = query.get('client') ?? '';
  const client = state.clients.find(c => c.id === clientId);
  const extension = t.capabilities.find(c => c.id === query.get('with') && !c.core);
  const caps = extension ? [...defaultCapabilities(t), extension.id] : defaultCapabilities(t);
  const r = economics(t, caps, defaultEstimate(t));
  const existing = client && state.work.find(w => w.clientId === client.id && w.templateId === t.id);
  // Without a client, the demo uses the domain's neutral placeholder, labelled as simulated.
  const placeholder = { ...exampleDemoClient(t.id), ...(extension?.suggest ? { kind: extension.suggest[0] } : {}) };
  async function startFor() {
    if (!client || starting.current) return;
    starting.current = true;
    try { const res = await createProject({ clientId: client.id, templateId: t!.id }); accept(res); navigate(res.redirect!); }
    catch (e) { starting.current = false; setError((e as Error).message); }
  }
  const pick = (id: string) => { const q = new URLSearchParams(query); if (id) q.set('client', id); else q.delete('client'); setQuery(q, { replace: true }); };
  return <section className="page template-page" style={{ ['--hue' as string]: t.hue }}>
    <Link className="back" to="/templates">← Templates</Link>
    <div className="page-head"><div><p className="eyebrow"><span className="swatch" style={{ background: t.hue }}/>{t.surfaceLabel}</p><h1>{t.name}</h1><p className="lede">{t.outcome}</p></div></div>
    <div className="use-bar">
      {state.clients.length > 0 && <label className="mini-field inline"><span>Show it for</span><select value={client ? client.id : ''} onChange={e => pick(e.target.value)}><option value="">Example business · simulated</option>{state.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <span className="spacer"/>
      {client ? existing?.projectId ? <Link className="btn-primary" to={'/projects/' + existing.projectId}>Open {client.name}’s project <ArrowRight size={16}/></Link>
        : <button className="btn-primary" onClick={startFor}>Start building for {client.name} <ArrowRight size={16}/></button>
        : <Link className="btn-primary" to={'/projects/new?template=' + t.id}>Start building <ArrowRight size={16}/></Link>}
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    {!client && <p className="fine">Showing an example business. Everything in the demo is simulated with sample data.</p>}
    <Demo key={client?.id ?? 'example'} t={t} client={client ? demoClientFor(client) : placeholder} caps={caps} assistantName={client ? client.name + ' assistant' : 'Assistant'} approval site={client?.site} share="" canvas/>
    <WalkthroughVideo t={t} caps={caps}/>
    <div className="facts-grid">
      <div><h3>Who buys it</h3><p>{t.buyer}</p></div>
      <div><h3>The problem</h3><p>{t.problem}</p></div>
      <div><h3>Starting economics</h3><p><strong>{usd(r.setupPrice)}</strong> setup · <strong>{usd(r.monthlyPrice)}</strong>/month<br/><span className="muted">{pct(r.monthlyMargin)} monthly margin · worth ≈ {usd(r.clientValue)}/month to the client (estimate)</span></p></div>
    </div>
    <Disclosure title={'Capabilities (' + t.capabilities.length + ')'} open><ul className="caps">{t.capabilities.map(c => <li key={c.id} className={c.core || c.on ? 'on' : 'off'}><span aria-hidden="true">{c.core || c.on ? '✓' : '+'}</span><div><strong>{c.name}{c.core || c.on ? '' : ' · optional'}</strong><small>{c.detail}{c.consequential ? ' Waits for confirmation.' : ''}</small></div></li>)}</ul></Disclosure>
    <Disclosure title={'Integrations (' + t.integrations.length + ')'}><ul className="plain">{t.integrations.map(i => <li key={i.id}><strong>{i.name}</strong> · {i.examples}. Access: {i.scope.toLowerCase()}.</li>)}</ul><p className="fine">Nothing is connected yet. Connectors are built during implementation against each provider’s documented API.</p></Disclosure>
    <Disclosure title="Prerequisites and limitations"><ul className="plain">{t.prerequisites.map(x => <li key={x}>{x}</li>)}{t.limitations.map(x => <li key={x} className="limit">{x}</li>)}</ul></Disclosure>
    <Disclosure title="How it’s built, tested and run"><ol className="plain">{t.build.map(x => <li key={x}>{x}</li>)}</ol><p className="muted">{t.howItRuns}</p><p><strong>Before deployment:</strong> every enabled capability passes a sandbox test, the client approves data access, and failures reach a named person.</p><p><strong>Maintenance:</strong> {t.maintenance.join('; ')}.</p></Disclosure>
    <Disclosure title="Usage and cost assumptions"><p>Per {t.usage.unit.replace(/s$/, '')}: about {num(t.usage.inputTokens)} input and {num(t.usage.outputTokens)} output tokens and {t.usage.calls} tool calls. Starting volume {num(t.usage.volume)} {t.usage.unit} a month. Projected operating cost {usdc(r.monthlyCost)} a month.</p><p className="fine">Model and hosting rates are published prices checked {published.checked}. Labour rates are illustrative and editable.</p></Disclosure>
  </section>;
}
