import { Link } from 'react-router-dom';

export function NotFoundPage({ title, back, backLabel }: { title: string; back: string; backLabel: string }) {
  return <section className="page"><h1>{title}</h1><p className="lede">It may have been removed, or this link belongs to another workspace.</p><Link className="btn-primary" to={back}>{backLabel}</Link></section>;
}
