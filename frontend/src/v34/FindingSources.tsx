import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import type { SiteFinding, SiteRead } from '@agentkit/domain';

export function originLabel(f: SiteFinding, added = false) {
  if (f.by === 'edited' || /^(Edited|Corrected) by you/.test(f.source)) return 'Edited by you';
  if (f.by === 'manual' || (f.source === 'Your notes' && !f.by)) return 'Added by you';
  if (added || f.by === 'excerpt') return f.source + (f.by === 'ai' ? ' · Summarised by AI' : ' · Excerpt');
  if (f.by === 'ai') return 'Summarised by AI';
  if (f.source === 'Prepared summary') return f.source;
  return 'Website · Rule-based';
}

export function commonOrigin(shown: SiteFinding[], added: SiteFinding[]) {
  const labels = new Set(shown.map(f => originLabel(f, added.includes(f))));
  return labels.size === 1 ? [...labels][0] : '';
}

export function SummaryStamp({ site, origin }: { site?: SiteRead; origin: string }) {
  const [open, setOpen] = useState(false);
  if (site?.prepared) return <span className="st-stamp">Sample business · illustrative, not a real company</span>;
  const rules = origin === 'Website · Rule-based' || (!origin && site?.summary === 'rules');
  const live = site?.status === 'read' && (!origin || rules || origin === 'Summarised by AI');
  const label = [live && 'Read live from website', rules ? 'Rule-based summary' : origin].filter(Boolean).join(' · ');
  if (!label) return null;
  return <>
    <span className="st-stamp">{label}{rules && <button type="button" className="icon-btn" aria-label="About the rule-based summary" aria-expanded={open}
      onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}><CircleHelp size={15}/></button>}</span>
    {open && rules && <span className="fine" role="status">We used keywords to select sentences from the website. An AI summary was unavailable.</span>}
  </>;
}

export function FindingEvidence({ finding: f }: { finding: SiteFinding }) {
  if (!f.quote && !f.url) return null;
  return <details className="fine"><summary>View source</summary>
    {f.url && /^https?:\/\//i.test(f.url) && <a href={f.url} target="_blank" rel="noreferrer">{f.source}</a>}
    {f.quote && <p>“{f.quote}”</p>}
  </details>;
}

export function RetrySummary({ site, retry, disabled }: { site?: SiteRead; retry: () => Promise<boolean>; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!site?.retryable || site.summary !== 'rules' || site.status !== 'read') return null;
  return <div>
    <button className="btn-ghost sm" type="button" disabled={busy || disabled} onClick={async () => {
      setBusy(true);
      setFailed(false);
      try { setFailed(!await retry()); } catch { setFailed(true); } finally { setBusy(false); }
    }}>{busy ? 'Retrying AI summary…' : 'Retry AI summary'}</button>
    {failed && <p className="fine" role="status">AI summary unavailable. Your findings are unchanged.</p>}
  </div>;
}
