import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { defaultCapabilities, kindLabel, templateById, type Kind } from '@agentkit/domain';
import { Demo } from '../v34/Demo';
import { PRODUCT_NAME } from '../brand';

/** Client-facing interactive demo. Never shows cost, profit, margin, rates or hours. Query values are sanitised. */
export function SharePage() {
  const { templateId } = useParams();
  const [query] = useSearchParams();
  const t = templateById(templateId);
  useEffect(() => { document.title = t ? t.name + ' · interactive demo' : PRODUCT_NAME; return () => { document.title = PRODUCT_NAME; }; }, [t]);
  if (!t) return <main className="page narrow share-page" id="main" tabIndex={-1}><h1>This demo link isn’t valid</h1><p className="lede">Ask whoever sent it for a new link.</p></main>;
  const kinds = Object.keys(kindLabel) as Kind[];
  const kind = kinds.includes(query.get('k') as Kind) ? query.get('k') as Kind : 'general';
  const name = (query.get('n') ?? '').slice(0, 80).trim() || 'Your business';
  const by = (query.get('by') ?? '').slice(0, 80).trim();
  const host = (query.get('h') ?? '').slice(0, 120).replace(/[^\w.-]/g, '');
  const requested = (query.get('c') ?? '').split(',');
  const caps = query.get('c') !== null ? t.capabilities.filter(c => c.core || requested.includes(c.id)).map(c => c.id) : defaultCapabilities(t);
  return <main className="share-page" id="main" tabIndex={-1} style={{ ['--hue' as string]: t.hue }}>
    <div className="share-head"><p className="eyebrow">Interactive demo for {name}{by ? ' · from ' + by : ''}</p><h1>{t.name}</h1><p className="lede">{t.outcome}</p></div>
    <p className="fine">A demonstration with fictional sample data. Records, approvals and messages are simulated; nothing reaches a real system.</p>
    <Demo t={t} client={{ name, host, kind }} caps={caps} assistantName={name + ' assistant'} approval={query.get('a') !== '0'}/>
  </main>;
}
