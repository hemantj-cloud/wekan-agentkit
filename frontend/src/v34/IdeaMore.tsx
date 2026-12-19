import { Check, Plug } from 'lucide-react';
import { enabledCapabilities, framingFor, requiredIntegrations, templateById, type Template } from '@agentkit/domain';
import type { MoreContent } from './Landing';

const money = (n: number) => '$' + n.toLocaleString('en-US');

/**
 * “More on this idea”, once unlocked: the illustrative value (an estimate, never a claimed saving, D27), the scope, the
 * technical setup and the other ideas. Everything comes from the template.
 */
export function ideaMore({ t, caps, clientName, others, pick }: { t: Template; caps: string[]; clientName: string; others: string[]; pick?: (id: string) => void }): MoreContent {
  const inputs = Object.fromEntries(t.value.inputs.map(i => [i.key, i.value]));
  const tools = enabledCapabilities(t, caps).filter(c => c.calls > 0);
  return {
    worth: <>
      <p className="lp-worth"><strong>About {t.value.sentence(inputs)}</strong> <span className="chip-estimate">Estimate</span></p>
      <ul className="lp-inputs">{t.value.inputs.map(i => <li key={i.key}><span>{i.label}</span><b>{i.unit === '$' ? money(i.value) : i.value.toLocaleString('en-US') + (i.unit === '%' ? '%' : '')}</b></li>)}</ul>
      <p className="fine">Illustrative inputs for a business like this, not {clientName}’s figures. You set theirs when you price it.</p>
    </>,
    scope: <>
      <ul className="lp-checks">{enabledCapabilities(t, caps).map(c => <li key={c.id}><Check size={15} aria-hidden="true"/><span><strong>{c.name}</strong> {c.detail}</span></li>)}</ul>
      {requiredIntegrations(t, caps).length > 0 && <p className="fine">{clientName} provides access to {requiredIntegrations(t, caps).map(i => i.name).join(', ')}.</p>}
    </>,
    technical: <>
      <p>{t.howItRuns}</p>
      {tools.length > 0 && <ul className="lp-checks">{tools.map(c => <li key={c.id}><Plug size={15} aria-hidden="true"/><span><code>{c.tool}</code> {c.name}</span></li>)}</ul>}
    </>,
    ideas: <ul className="lp-others">{others.map(id => { const o = templateById(id)!; const name = framingFor(o, []).name; return <li key={id}>
      <span className="swatch" style={{ background: o.hue }} aria-hidden="true"/><span><strong>{name}</strong><small>{o.tagline}</small></span>
      {pick && <button type="button" className="btn-link sm" onClick={() => pick(id)}>Show this idea</button>}</li>; })}</ul>,
  };
}
