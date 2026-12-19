import { Link } from 'react-router-dom';
import { ArrowRight, CircleAlert, Clock, PauseCircle } from 'lucide-react';
import { useWorkspace } from '../../app/WorkspaceContext';
import { PhaseDots, ProjectRowItem, projectRows } from './Projects';

/**
 * v34 Home: projects in the order they need attention. Shared proposals waiting for the client's decision show under
 * "Waiting on clients" with their follow-up date; nothing is recorded from here (M37).
 */
export function Home() {
  const { data } = useWorkspace();
  const { state } = data!;
  const rows = projectRows(state);
  if (!rows.length) return <section className="page empty-home">
    <p className="eyebrow">{state.name}</p>
    <h1>Start your first project</h1>
    <p className="lede">Tell us about a client. You’ll scope, price, propose and deliver an AI solution for them, one step at a time.</p>
    <div className="actions"><Link className="btn-primary lg" to="/projects/new">New project <ArrowRight size={18}/></Link></div>
  </section>;
  const alerts = rows.filter(x => x.alert || x.blocked);
  const held = rows.filter(x => x.hold);
  const waiting = rows.filter(x => x.waiting && !x.hold && !x.alert && !x.blocked);
  const next = rows.filter(x => !x.running && !x.alert && !x.blocked && !x.waiting);
  const running = rows.filter(x => x.running);
  const top = alerts[0] ?? next[0];
  const list = (xs: typeof rows) => <ul className="rows">{xs.map(x => <ProjectRowItem key={x.p.id} x={x}/>)}</ul>;
  return <section className="page home">
    <div className="page-head"><div><h1>{top ? 'What’s next' : waiting.length ? 'Waiting on clients' : running.length ? 'Everything is running' : 'Nothing needs you right now'}</h1></div></div>
    {top && <Link className="next-card" to={'/projects/' + top.p.id + '/' + top.n.phase + '/' + top.n.step}>
      <span className="swatch" style={{ background: top.hue }} aria-hidden="true"/>
      <span className="grow"><small>{top.client} · {top.p.name || 'New project'}</small><strong>{top.n.label}</strong><PhaseDots stage={top.stage}/></span>
      <span className="btn-primary">Continue <ArrowRight size={16}/></span></Link>}
    {alerts.filter(x => x !== top).length > 0 && <><h2 className="section-title"><CircleAlert size={15} aria-hidden="true"/> Needs attention</h2>{list(alerts.filter(x => x !== top))}</>}
    {waiting.length > 0 && <><h2 className="section-title"><Clock size={15} aria-hidden="true"/> Waiting on clients</h2>{list(waiting)}</>}
    {next.filter(x => x !== top).length > 0 && <><h2 className="section-title">In progress</h2>{list(next.filter(x => x !== top))}</>}
    {running.length > 0 && <><h2 className="section-title">Live</h2>{list(running)}</>}
    {held.length > 0 && <><h2 className="section-title"><PauseCircle size={15} aria-hidden="true"/> On hold</h2>{list(held)}</>}
  </section>;
}
