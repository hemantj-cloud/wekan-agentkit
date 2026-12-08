import { Link } from 'react-router-dom';
import { ArrowRight, LayoutGrid, Plus } from 'lucide-react';
import { workNextStep, templateById, type Work } from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { Progress7, solutionPath } from './parts';
import { homeLists } from './homeLists';

export function Home() {
  const { data } = useWorkspace();
  const { state, matches } = data!;
  const name = (id: string) => state.clients.find(c => c.id === id)?.name ?? 'Client';
  if (!state.clients.length) return <section className="page empty-home">
    <p className="eyebrow">{state.name}</p>
    <h1>Find your first opportunity</h1>
    <p className="lede">Add a client and we’ll read their homepage, suggest what you could sell them, and show you a working demo.</p>
    <div className="actions"><Link className="btn-primary lg" to="/clients/new">Add a client <ArrowRight size={18}/></Link><Link className="btn-ghost lg" to="/templates">Browse the 7 templates</Link></div>
  </section>;
  const { actions, running, untapped } = homeLists(state, matches);
  const [top, ...rest] = actions;
  const topT = top && templateById(top.templateId)!;
  const row = (w: Work) => { const t = templateById(w.templateId)!; return <li key={w.id}>
    <Link to={solutionPath(w)}><span className="swatch" style={{ background: t.hue }} aria-hidden="true"/><span className="grow"><strong>{name(w.clientId)}</strong><small>{t.name}</small></span><Progress7 w={w}/><span className="muted">{workNextStep(w)}</span><ArrowRight size={16} aria-hidden="true"/></Link></li>; };
  return <section className="page home">
    <h1>{top ? 'What’s next' : 'Everything is running'}</h1>
    {top && topT && <Link className="next-card" to={solutionPath(top)}>
      <span className="swatch" style={{ background: topT.hue }} aria-hidden="true"/>
      <span className="grow"><small>{name(top.clientId)} · {topT.name}</small><strong>{workNextStep(top)}</strong><Progress7 w={top}/></span>
      <span className="btn-primary">Continue <ArrowRight size={16}/></span></Link>}
    <div className="start-new"><Link className="btn-ghost" to="/clients/new"><Plus size={16}/> New client</Link><Link className="btn-ghost" to="/templates"><LayoutGrid size={16}/> Start from a template</Link></div>
    {rest.length > 0 && <><h2 className="section-title">In progress</h2><ul className="rows">{rest.map(row)}</ul></>}
    {running.length > 0 && <><h2 className="section-title">Live</h2><ul className="rows">{running.map(row)}</ul></>}
    {untapped.length > 0 && <><h2 className="section-title">New opportunities</h2><ul className="rows">{untapped.map(({ c, t, reason }) => <li key={c.id}>
      <Link to={'/clients/' + c.id}><span className="swatch" style={{ background: t.hue }} aria-hidden="true"/><span className="grow"><strong>{c.name}</strong><small>{t.name}</small></span><span className="muted">{reason}</span><ArrowRight size={16} aria-hidden="true"/></Link></li>)}</ul></>}
  </section>;
}
