import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Download, Trash2 } from 'lucide-react';
import { illustrative, num, pct, published, usd, usdc, type BillingView, type LedgerView } from '@agentkit/domain';
import { useWorkspace } from '../../app/WorkspaceContext';
import { ApiError } from '../../api/client';
import { addExpense, deleteExpense, getBilling, getClientBilling, type ClientBillingDTO } from '../../api/billing';
import { Disclosure } from '../ui';
import { PRODUCT_NAME } from '../../brand';
import { NotFoundPage } from './parts';

type Basis = 'projected' | 'manual' | 'simulated' | 'actual';
const basisText: Record<Basis, string> = { projected: 'Projected', manual: 'Manual', simulated: 'Simulated', actual: 'Actual' };
const Basis = ({ b }: { b: Basis }) => <span className={'basis basis-' + b}>{basisText[b]}</span>;

function BasisLegend() {
  return <Disclosure title="How figures are labelled"><ul className="plain">
    <li><Basis b="projected"/> Your prices and the cost model for verified live solutions. Hosting and model rates are published prices checked {published.checked}; labour ({usd(illustrative.rate)}/hour) and assistance rates are illustrative.</li>
    <li><Basis b="manual"/> Expenses you recorded yourself.</li>
    <li><Basis b="simulated"/> Usage reported by a simulated deployment. None yet: simulated deployments receive no real traffic.</li>
    <li><Basis b="actual"/> Invoiced or metered figures. Empty until real invoicing exists: {PRODUCT_NAME} doesn’t issue invoices or take payments yet.</li>
  </ul></Disclosure>;
}

/** Fetches a billing view and refetches whenever the workspace changes. */
function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string) {
  const { data } = useWorkspace();
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<ApiError | Error>();
  useEffect(() => {
    const ctl = new AbortController();
    load(ctl.signal).then(v => { setValue(v); setError(undefined); }).catch(e => { if ((e as Error).name !== 'AbortError') setError(e as Error); });
    return () => ctl.abort();
  }, [key, data]); // eslint-disable-line react-hooks/exhaustive-deps
  return { value, setValue, error };
}

const csvCell = (v: string) => /^[=+\-@]/.test(v) ? "'" + v : /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
function download(name: string, rows: string[][]) {
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Billing() {
  const { value: v, error } = useLoad<BillingView>(getBilling, 'all');
  if (error) return <section className="page"><p className="banner" role="alert">{error.message}</p></section>;
  if (!v) return <section className="page" aria-busy="true"><p className="muted">Loading billing…</p></section>;
  const { totals: x, clients } = v;
  const exportCsv = () => download('billing-by-client.csv', [['client', 'live_solutions', 'monthly_revenue_projected', 'monthly_cost', 'monthly_profit', 'monthly_margin_pct', 'one_time_revenue_projected', 'one_time_cost', 'manual_expenses_included'],
    ...clients.map(c => [c.name, String(c.solutions.length), c.monthlyRevenue.toFixed(2), c.monthlyCost.toFixed(2), c.monthlyProfit.toFixed(2), c.monthlyMargin === null ? '' : c.monthlyMargin.toFixed(1), c.setupRevenue.toFixed(2), c.oneTimeCost.toFixed(2), c.manual ? 'yes' : 'no'])]);
  const max = Math.max(...clients.map(c => c.monthlyRevenue), 1);
  return <section className="page billing">
    <div className="page-head"><div><h1>Billing</h1><p className="lede">Profitability per client. Only solutions that are live and verified count here.</p></div>
      {clients.length > 0 && <div className="actions"><button className="btn-ghost sm" onClick={exportCsv}><Download size={15}/> Export CSV</button></div>}</div>
    <div className="bill-hero">
      <div className="bh-main"><small>Gross profit, first 12 months <Basis b="projected"/></small><strong className={x.yearProfit < 0 ? 'neg' : ''}>{usd(x.yearProfit)}</strong><span>{x.yearRevenue ? pct(x.yearProfit / x.yearRevenue * 100) + ' margin' : 'No live revenue yet'} · {x.billableClients} billable client{x.billableClients === 1 ? '' : 's'}</span></div>
      <dl className="bh-grid">
        <div><dt>Recurring revenue</dt><dd>{usd(x.mrr)}<small>/month</small></dd></div>
        <div><dt>Operating costs</dt><dd>{usdc(x.opex)}<small>/month{x.hasManual ? ' · incl. manual' : ''}</small></dd></div>
        <div><dt>Monthly profit</dt><dd className={x.monthlyProfit < 0 ? 'neg' : ''}>{usd(x.monthlyProfit)}<small>{pct(x.mrr ? x.monthlyProfit / x.mrr * 100 : null)}</small></dd></div>
        <div><dt>One-time revenue</dt><dd>{usd(x.setup)}</dd></div>
        <div><dt>One-time costs</dt><dd>{usd(x.once)}</dd></div>
        <div><dt>One-time profit</dt><dd className={x.setupProfit < 0 ? 'neg' : ''}>{usd(x.setupProfit)}<small>{pct(x.setup ? x.setupProfit / x.setup * 100 : null)}</small></dd></div>
      </dl>
    </div>
    {!clients.length && <div className="empty"><p>No billable clients yet. Solutions count once they’re tested, deployed and verified.</p><Link className="btn-primary" to="/clients">Go to clients</Link></div>}
    {clients.length > 0 && <ul className="profit-rows">{clients.map(c => <li key={c.clientId}><Link to={'/billing/' + c.clientId}>
      <span className="grow"><strong>{c.name}</strong><small>{c.solutions.join(', ')}</small></span>
      <span className="pr-bar" aria-hidden="true"><i className="cost" style={{ width: Math.min(c.monthlyCost, c.monthlyRevenue || c.monthlyCost) / max * 100 + '%' }}/><i className="profit" style={{ width: Math.max(0, c.monthlyProfit) / max * 100 + '%' }}/></span>
      <span className="pr-num"><strong className={c.monthlyProfit < 0 ? 'neg' : ''}>{usd(c.monthlyProfit)}</strong><small>/mo · {pct(c.monthlyMargin)}</small></span>
      <ArrowRight size={16} aria-hidden="true"/></Link></li>)}</ul>}
    {v.pipeline.length > 0 && <Disclosure title={'Pipeline, not counted (' + v.pipeline.length + ')'}><ul className="plain">{v.pipeline.map(p => <li key={p.workId}><Link to={'/solutions/' + p.workId}>{p.clientName} · {p.name}</Link>: {usd(p.setupPrice)} setup + {usd(p.monthlyPrice)}/month estimated. {p.why}.</li>)}</ul></Disclosure>}
    <BasisLegend/>
  </section>;
}

export function ClientBilling() {
  const { clientId = '' } = useParams();
  const { accept } = useWorkspace();
  const { value: v, setValue, error } = useLoad<ClientBillingDTO>(signal => getClientBilling(clientId, signal), clientId);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<'one-time' | 'monthly'>('one-time');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage title="Client not found" back="/billing" backLabel="Billing"/>;
  if (error) return <section className="page"><p className="banner" role="alert">{error.message}</p></section>;
  if (!v) return <section className="page" aria-busy="true"><p className="muted">Loading billing…</p></section>;
  const { client, ledger: l } = v;
  const update = (ledger: LedgerView) => setValue({ client, ledger });
  async function add(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const n = Number(amount.replace(/[$,\s]/g, ''));
    if (!label.trim()) return setFormError('Describe the expense.');
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) return setFormError('Enter an amount above zero.');
    setBusy(true);
    try { const r = await addExpense({ clientId: client.id, label: label.trim(), amount: n, kind }); accept(r); update(r.ledger); setLabel(''); setAmount(''); setFormError(''); }
    catch (err) { setFormError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { const r = await deleteExpense(id); accept(r); update(r.ledger); } catch (err) { setFormError((err as Error).message); }
  }
  return <section className="page billing client-billing">
    <Link className="back" to="/billing"><ArrowLeft size={14}/> Billing</Link>
    <div className="page-head"><div><h1>{client.name}</h1><p className="lede">{l.solutions.length ? l.solutions.length + ' live, verified solution' + (l.solutions.length === 1 ? '' : 's') : 'Not billable yet: nothing is live and verified for this client.'}</p></div><Link className="btn-link sm" to={'/clients/' + client.id}>Open client</Link></div>
    <div className="ledger">
      <div className="ledger-col"><h2>Every month</h2><dl>
        <div><dt>Revenue <Basis b="projected"/></dt><dd>{usd(l.monthlyRevenue)}</dd></div>
        <div><dt>Hosting and AI <Basis b="projected"/></dt><dd>−{usdc(l.hostingAi)}</dd></div>
        <div><dt>Maintenance and fees <Basis b="projected"/></dt><dd>−{usdc(l.maintenance)}</dd></div>
        {l.manualMonthly > 0 && <div><dt>Recorded expenses <Basis b="manual"/></dt><dd>−{usdc(l.manualMonthly)}</dd></div>}
        <div className="total"><dt>Profit</dt><dd className={l.monthlyProfit < 0 ? 'neg' : 'pos'}>{usdc(l.monthlyProfit)} <small>{pct(l.monthlyMargin)}</small></dd></div>
      </dl></div>
      <div className="ledger-col"><h2>One-time</h2><dl>
        <div><dt>Setup revenue <Basis b="projected"/></dt><dd>{usd(l.setupRevenue)}</dd></div>
        <div><dt>Your delivery time <Basis b="projected"/></dt><dd>−{usd(l.delivery)}</dd></div>
        <div><dt>Implementation and assistance <Basis b="projected"/></dt><dd>−{usd(l.assistanceCost)}</dd></div>
        {l.manualOnce > 0 && <div><dt>Recorded expenses <Basis b="manual"/></dt><dd>−{usd(l.manualOnce)}</dd></div>}
        <div className="total"><dt>Profit</dt><dd className={l.setupProfit < 0 ? 'neg' : 'pos'}>{usd(l.setupProfit)} <small>{pct(l.setupMargin)}</small></dd></div>
      </dl></div>
    </div>
    {l.solutions.length > 0 && <><h2 className="section-title">By solution</h2><div className="table-scroll"><table className="bill-table"><thead><tr><th scope="col">Solution</th><th scope="col" className="r">Price</th><th scope="col" className="r">Hosting + AI</th><th scope="col" className="r">Monthly profit</th></tr></thead>
      <tbody>{l.solutions.map(x => <tr key={x.workId}><th scope="row"><Link to={'/solutions/' + x.workId + '/maintain'}>{x.name}</Link><small>Live v{x.version} · {num(x.volume)} {x.unit} estimated</small></th>
        <td className="r">{usd(x.monthlyPrice)}</td><td className="r">{usdc(x.hostingAi)}</td><td className={'r' + (x.monthlyProfit < 0 ? ' neg' : '')}>{usdc(x.monthlyProfit)}</td></tr>)}</tbody></table></div></>}
    <h2 className="section-title">Usage and billing history</h2>
    {l.history.length ? <div className="table-scroll"><table className="bill-table"><thead><tr><th scope="col">Period</th><th scope="col">Usage</th><th scope="col" className="r">Cost at this usage</th><th scope="col" className="r">Profit at this usage</th><th scope="col">Basis</th></tr></thead>
      <tbody>{l.history.map((h, i) => <tr key={i}><th scope="row">{h.period}<small>{h.name}</small></th><td>{num(h.units)} {h.unit}<small>{Math.round(h.units / Math.max(1, h.estimate) * 100)}% of estimate · {h.availability.toFixed(2)}% available</small></td>
        <td className="r">{usdc(h.cost)}</td><td className={'r' + (h.profit < 0 ? ' neg' : '')}>{usdc(h.profit)}</td><td><Basis b="simulated"/></td></tr>)}</tbody></table></div>
      : <p className="muted">No usage recorded yet. <Basis b="actual"/> Invoices: none. {PRODUCT_NAME} doesn’t issue invoices yet.</p>}
    <h2 className="section-title">Recorded expenses</h2>
    {l.expenses.length > 0 && <ul className="expense-list">{l.expenses.map(e => <li key={e.id}><span className="grow"><strong>{e.label}</strong><small>{e.kind === 'monthly' ? 'Monthly' : 'One-time'} · {new Date(e.at).toLocaleDateString()}</small></span><Basis b="manual"/><span>{usdc(e.amount)}</span>
      <button className="icon-btn" aria-label={'Remove ' + e.label} onClick={() => remove(e.id)}><Trash2 size={14}/></button></li>)}</ul>}
    <form className="expense-form" onSubmit={add} noValidate>
      <label className="mini-field"><span>Expense</span><input value={label} maxLength={80} onChange={e => { setLabel(e.target.value); setFormError(''); }} placeholder="Client workshop travel"/></label>
      <label className="mini-field"><span>Amount</span><input value={amount} inputMode="decimal" onChange={e => { setAmount(e.target.value); setFormError(''); }} placeholder="$0"/></label>
      <div className="segmented" role="radiogroup" aria-label="Expense type">{(['one-time', 'monthly'] as const).map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{k === 'monthly' ? 'Monthly' : 'One-time'}</button>)}</div>
      <button className="btn-primary" disabled={busy} aria-busy={busy}>Add expense</button>
      {formError && <p className="field-error" role="alert">{formError}</p>}
    </form>
    <BasisLegend/>
  </section>;
}
