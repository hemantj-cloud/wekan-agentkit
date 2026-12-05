import { Link } from 'react-router-dom';
import { liveRelease, stageFor, stageLabel, stages, type Work } from '@agentkit/domain';

/** Seven-step progress dots for a solution. */
export function Progress7({ w }: { w: Work }) {
  const at = stages.indexOf(stageFor(w));
  const live = Boolean(liveRelease(w));
  return <span className="p7" role="img" aria-label={live ? 'Live' : stageLabel[stageFor(w)] + ', step ' + (at + 1) + ' of ' + stages.length}>
    {stages.map((s, i) => <i key={s} className={i < at || (live && i <= at) ? 'done' : i === at ? 'now' : ''}/>)}</span>;
}

export const solutionPath = (w: Work) => '/solutions/' + w.id + '/' + (stageFor(w) === 'earnings' ? 'economics' : stageFor(w));

export function NotFoundPage({ title, back, backLabel }: { title: string; back: string; backLabel: string }) {
  return <section className="page"><h1>{title}</h1><p className="lede">It may have been removed, or this link belongs to another workspace.</p><Link className="btn-primary" to={back}>{backLabel}</Link></section>;
}
