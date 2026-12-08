import { useId, useState, type ReactNode } from 'react';
import { AlertTriangle, Bot, ChevronDown, Cloud, Gauge, LayoutList, RotateCcw, TrendingUp } from 'lucide-react';
import { buildHours, defaultValue, enabledCapabilities, type Template } from '@agentkit/domain';
import { assistance, defaultEstimate, economics, helpOf, withHelp, illustrative, num, pct, published, scenarioTable, usd, usdc, type Builder, type Estimate, type ModelId, type Plan } from '@agentkit/domain';
import { Disclosure, NumberInput } from './ui';

type Source = 'published' | 'illustrative' | 'yours';
const sourceText: Record<Source, string> = { published: 'Published rate', illustrative: 'Illustrative', yours: 'Your figure' };
const Badge = ({ s }: { s: Source }) => <span className={'src src-' + s}>{sourceText[s]}</span>;

function Slider({ label, value, min, max, step, onChange, prefix, suffix, marker, markerLabel }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; prefix?: string; suffix?: string; marker?: number; markerLabel?: string }) {
  const id = useId();
  const span = Math.max(max - min, 1);
  return <div className="slider">
    <div className="slider-top"><label htmlFor={id}>{label}</label><NumberInput label={label} value={value} prefix={prefix} suffix={suffix} onChange={onChange}/></div>
    <div className="slider-track">
      <input id={id} type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={e => onChange(Number(e.target.value))}/>
      {marker !== undefined && marker >= min && marker <= max && <span className="marker" style={{ left: ((marker - min) / span) * 100 + '%' }} title={markerLabel}><i/>{markerLabel && <small>{markerLabel}</small>}</span>}
    </div>
  </div>;
}

function Module({ icon, title, summary, source, children, open: initial }: { icon: ReactNode; title: string; summary: ReactNode; source?: Source; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(Boolean(initial));
  const id = useId();
  return <div className={'module' + (open ? ' open' : '')}>
    <button type="button" className="module-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <span className="m-icon" aria-hidden="true">{icon}</span>
      <span className="m-title">{title}{source && <Badge s={source}/>}</span>
      <span className="m-sum">{summary}</span>
      <ChevronDown size={18} className="m-chev" aria-hidden="true"/>
    </button>
    {open && <div className="module-body" id={id}>{children}</div>}
  </div>;
}

/** One cost or price line: what it is, how it's worked out, and the amount. */
function Line({ label, how, amount, source, children, tone }: { label: ReactNode; how?: ReactNode; amount: ReactNode; source?: Source; children?: ReactNode; tone?: 'total' }) {
  return <div className={'e-line' + (tone ? ' ' + tone : '')}>
    <div className="e-label"><span>{label}{source && <Badge s={source}/>}</span>{how && <small>{how}</small>}</div>
    {children && <div className="e-edit">{children}</div>}
    <strong className="e-amount">{amount}</strong>
  </div>;
}

const Signed = ({ n, cents }: { n: number; cents?: boolean }) => <span className={n > 0 ? 'pos' : n < 0 ? 'neg' : ''}>{n < 0 ? '−' : ''}{cents ? usdc(Math.abs(n)) : usd(Math.abs(n))}</span>;

type Props = {
  t: Template; caps: string[]; estimate: Estimate; change?: (e: Estimate) => void; clientName: string; recommended?: Builder; full?: boolean;
  onCaps?: (ids: string[]) => void;
};

/** Three questions: what it costs, what to charge, what's left. Every figure is computed from the inputs; nothing is stored as a result. */
export function Earnings({ t, caps, estimate, change, clientName, recommended, full, onCaps }: Props) {
  const r = economics(t, caps, estimate);
  const editable = Boolean(change);
  const set = (patch: Partial<Estimate>) => change?.({ ...estimate, ...patch });
  const base = { ...defaultEstimate(t, estimate.builder), ...(estimate.help ? { help: estimate.help } : {}) };
  const unit = t.usage.unit.replace(/s$/, '').split(' ').at(-1);
  const value = { ...defaultValue(t), ...estimate.value };
  const enabled = enabledCapabilities(t, caps);
  const warnings: string[] = [];
  if (r.setupPrice === 0 && r.monthlyPrice === 0) warnings.push('With no price set there’s no revenue, so margin can’t be calculated.');
  if (r.monthlyProfit < 0) warnings.push(`At this price you lose ${usd(-r.monthlyProfit)} a month. Charge at least ${usd(Math.ceil(r.monthlyCost))} a month to break even.`);
  if (r.setupProfit < 0) warnings.push(`The setup price is ${usd(-r.setupProfit)} below what it costs you to deliver.`);
  if (r.hosting.refused > 0) warnings.push(`The Free plan includes ${num(published.plans.free.included)} requests. About ${num(r.hosting.refused)} would be refused each month; Pro avoids this.`);
  if (r.hosting.exceedsPublished) warnings.push('Usage is beyond the Pro limit, which needs custom pricing. Treat this estimate as incomplete.');
  const reset = () => change?.({ ...base, value: estimate.value });
  const changed = JSON.stringify({ ...estimate, value: undefined }) !== JSON.stringify({ ...base, value: undefined });
  const maxVolume = Math.max(t.usage.volume * 5, estimate.volume);
  const volStep = Math.max(1, Math.round(t.usage.volume / 100));
  const level = estimate.volume === Math.round(t.usage.volume * 0.5) ? 'low' : estimate.volume === t.usage.volume ? 'expected' : estimate.volume === t.usage.volume * 2 ? 'high' : '';
  const help = helpOf(estimate);
  const toggleHelp = (key: Exclude<Builder, 'team'>) => change?.(withHelp(estimate, key, !help[key]));
  const rateSource: Source = estimate.rate === illustrative.rate ? 'illustrative' : 'yours';
  const priced = estimate.setupPrice !== undefined || estimate.monthlyPrice !== undefined;

  return <div className="calculator econ">
    <div className="econ-simple" aria-live="polite">
      <section className="es-col" aria-labelledby="q-cost">
        <h2 id="q-cost">You spend</h2>
        <p className="es-fig"><strong>{usd(r.oneTimeCost)}</strong><span>to deliver</span></p>
        <p className="es-fig"><strong>{usdc(r.monthlyCost)}</strong><span>a month to run</span></p>
      </section>
      <section className="es-col" aria-labelledby="q-charge">
        <h2 id="q-charge">You charge {clientName}</h2>
        <label className="es-price"><span>Setup</span>{editable ? <NumberInput label="Setup price" prefix="$" value={Math.round(r.setupPrice)} onChange={n => set({ setupPrice: n })}/> : <strong>{usd(r.setupPrice)}</strong>}</label>
        <label className="es-price"><span>Monthly</span>{editable ? <NumberInput label="Monthly price" prefix="$" value={Math.round(r.monthlyPrice)} onChange={n => set({ monthlyPrice: n })}/> : <strong>{usd(r.monthlyPrice)}</strong>}</label>
        {editable && priced ? <button type="button" className="btn-link sm" onClick={() => set({ setupPrice: undefined, monthlyPrice: undefined })}>Use suggested prices</button>
          : <p className="hint">Suggested for a {illustrative.setupMargin}% setup and {illustrative.monthlyMargin}% monthly margin.</p>}
      </section>
      <section className="es-col keep" aria-labelledby="q-retain">
        <h2 id="q-retain">You keep</h2>
        <p className="es-fig hero"><strong className={r.yearOne > 0 ? 'pos' : r.yearOne < 0 ? 'neg' : ''}><Signed n={r.yearOne}/></strong><span>in the first year</span></p>
        <p className="es-split"><span><Signed n={r.monthlyProfit} cents/> a month · {pct(r.monthlyMargin)}</span><span><Signed n={r.setupProfit}/> from setup · {pct(r.setupMargin)}</span></p>
      </section>
    </div>
    <p className="fine">Estimated, before tax. Hosting and AI use WeKan AI Studios rates, illustrative until Studios publishes its prices (checked {published.checked}); labour and usage are illustrative too.</p>

    {warnings.map(w => <p key={w} className="warning" role="alert"><AlertTriangle size={15}/>{w}</p>)}
    {editable && <div className="calc-tools">
      <span className="spacer"/>
      {changed && <button type="button" className="btn-link sm" onClick={reset}><RotateCcw size={14}/> Reset to starting values</button>}
    </div>}

    <Disclosure title="How the costs add up" className="advanced">
      <div className="e-stack">
        <div className="e-group">
          <h3>One-time</h3>
          <Line label="Your team’s build" source={rateSource} how={<>{Math.round(r.agencyHours)} h × {usd(estimate.rate)}/h{r.agencyHours < r.hours ? ` (of ${r.hours} h)` : ''}{r.customHours ? ` · includes ${r.customHours} h for custom connectors (estimate)` : ''}</>} amount={usd(r.labour)}>
            {editable && <NumberInput label="Your cost per hour" prefix="$" suffix="/h" value={estimate.rate} onChange={n => set({ rate: n })}/>}
          </Line>
          <div className="assist" role="group" aria-label="Optional assistance">
            {(['consultation', 'implementation'] as const).map(key => { const on = help[key]; const fees = economics(t, caps, withHelp(estimate, key, true)); const fee = key === 'consultation' ? fees.consultFee : fees.implFee; return <button key={key} type="button" role="switch" aria-checked={on} disabled={!editable} className={'assist-opt' + (on ? ' on' : '')} onClick={() => toggleHelp(key)}>
              <span className="knob" aria-hidden="true"/>
              <span className="a-text"><strong>{assistance[key].name}{recommended === key && <em className="tag">Suggested for you</em>}</strong><small>{assistance[key].detail}</small></span>
              <span className="a-fee">+{usd(fee)}<small>illustrative</small></span>
            </button>; })}
            <p className="hint">Either or both. Implementation Assistance replaces most of your team’s build hours; Developer Consultation guides your own team on the rest.</p>
          </div>
          <Line label="Other one-time costs" amount={usd(r.extras)}>{editable && <NumberInput label="Other one-time costs" prefix="$" value={estimate.oneTimeExtras} onChange={n => set({ oneTimeExtras: n })}/>}</Line>
          <Line tone="total" label="Total to deliver" amount={usd(r.oneTimeCost)}/>
        </div>
        <div className="e-group">
          <h3>Every month</h3>
          <Line label="Hosting" source="illustrative" how={<>Studios {published.plans[estimate.plan].label} plan · {num(r.requests)} requests</>} amount={usdc(r.hosting.cost)}/>
          <Line label="AI usage" source="illustrative" how={<>{num(r.volume)} {t.usage.unit} at {published.models[estimate.model].label} rates · usage is illustrative</>} amount={usdc(r.model)}/>
          <Line label="Maintenance" source={rateSource} how={<>{estimate.maintenanceHours} h × {usd(estimate.rate)}/h</>} amount={usd(r.maintenance)}>
            {editable && <NumberInput label="Maintenance hours a month" suffix="h" value={estimate.maintenanceHours} onChange={n => set({ maintenanceHours: n })}/>}
          </Line>
          <Line label="Other monthly costs" amount={usd(r.monthlyExtras)}>{editable && <NumberInput label="Other monthly costs" prefix="$" value={estimate.monthlyExtras} onChange={n => set({ monthlyExtras: n })}/>}</Line>
          <Line tone="total" label="Total each month" amount={usdc(r.monthlyCost)}/>
        </div>
      </div>
    </Disclosure>

    <Disclosure title="Usage, services and scenarios" className="advanced" open={full}>
      <div className="modules">
        {onCaps && <Module icon={<LayoutList size={17}/>} title="Solution" summary={<>{enabled.length} capabilities · {buildHours(t, caps)} h build</>}>
          <ul className="cap-toggles">{t.capabilities.map(c => { const on = enabled.some(e => e.id === c.id); return <li key={c.id}>
            <button type="button" role="switch" aria-checked={on} disabled={c.core} className={'cap-switch' + (on ? ' on' : '')} onClick={() => onCaps(on ? caps.filter(x => x !== c.id) : [...caps, c.id])}><span className="knob" aria-hidden="true"/>{c.name}</button>
            <small>{c.core ? 'Always included' : c.hours + ' h build' + (c.calls ? ' · ' + c.calls + ' tool call' + (c.calls > 1 ? 's' : '') + ' per ' + unit : '')}</small></li>; })}</ul>
        </Module>}

        <Module icon={<Gauge size={17}/>} title="Monthly usage" source={estimate.volume === base.volume ? 'illustrative' : 'yours'} summary={<>{num(r.volume)} {t.usage.unit} · {num(r.requests)} requests</>} open={full}>
          {editable && <div className="segmented" role="radiogroup" aria-label="Usage level">
            {([['low', 0.5, 'Low'], ['expected', 1, 'Expected'], ['high', 2, 'High']] as const).map(([key, f, label]) =>
              <button key={key} type="button" role="radio" aria-checked={level === key} onClick={() => set({ volume: Math.round(t.usage.volume * f) })}>{label}</button>)}
          </div>}
          {editable ? <Slider label={'Monthly ' + t.usage.unit} value={estimate.volume} min={0} max={maxVolume} step={volStep} onChange={n => set({ volume: Math.round(n) })} marker={t.usage.volume} markerLabel="typical"/> : <p>{num(estimate.volume)} {t.usage.unit}</p>}
          <p className="hint">Each {unit} makes {r.calls} platform request{r.calls === 1 ? '' : 's'} with this configuration.</p>
        </Module>

        <Module icon={<Bot size={17}/>} title="AI consumption" source="illustrative" summary={<>{usdc(r.model)}/mo · {published.models[estimate.model].label}</>}>
          <div className="grid-fields">
            <label className="mini-field"><span>Model</span><select disabled={!editable} value={estimate.model} onChange={e => set({ model: e.target.value as ModelId })}>{(Object.keys(published.models) as ModelId[]).map(m => <option key={m} value={m}>{published.models[m].label} · ${published.models[m].input} in / ${published.models[m].output} out per 1M tokens</option>)}</select></label>
            <label className="mini-field"><span>Input tokens per {unit} <Badge s={estimate.inputTokens === base.inputTokens ? 'illustrative' : 'yours'}/></span><NumberInput value={estimate.inputTokens} onChange={n => set({ inputTokens: Math.round(n) })}/></label>
            <label className="mini-field"><span>Output tokens per {unit} <Badge s={estimate.outputTokens === base.outputTokens ? 'illustrative' : 'yours'}/></span><NumberInput value={estimate.outputTokens} onChange={n => set({ outputTokens: Math.round(n) })}/></label>
          </div>
          <p className="hint">{num(r.volume)} × ({num(estimate.inputTokens)} × ${published.models[estimate.model].input} + {num(estimate.outputTokens)} × ${published.models[estimate.model].output}) ÷ 1M = {usdc(r.model)}. Studios token rates, illustrative, checked {published.checked}; token counts are assumptions.</p>
        </Module>

        <Module icon={<Cloud size={17}/>} title="Hosting" source="illustrative" summary={<>{usdc(r.hosting.cost)}/mo · {published.plans[estimate.plan].label}</>}>
          <div className="segmented" role="radiogroup" aria-label="Hosting plan">{(Object.keys(published.plans) as Plan[]).map(p => <button key={p} type="button" role="radio" disabled={!editable} aria-checked={estimate.plan === p} onClick={() => set({ plan: p })}>{published.plans[p].label} · {usd(published.plans[p].base)}/mo</button>)}</div>
          <p className="hint">{published.plans[estimate.plan].label} includes {num(published.plans[estimate.plan].included)} requests{published.plans[estimate.plan].overagePer10k !== null ? `, then $${published.plans[estimate.plan].overagePer10k} per 10,000` : ' and refuses the rest'}. This configuration uses {num(r.requests)}{r.hosting.overage > 0 ? ` (+${usdc(r.hosting.overage)} overage)` : ''}. Studios per-app plan, illustrative rate checked {published.checked}.</p>
        </Module>

        {help.consultation && <Module icon={<LayoutList size={17}/>} title={assistance.consultation.name} source="illustrative" summary={<>{usd(r.consultFee)}</>} open={full}>
          {editable && <div className="grid-fields"><label className="mini-field"><span>Consultation hours</span><NumberInput value={estimate.consultHours} onChange={n => set({ consultHours: n })} suffix="h"/></label><label className="mini-field"><span>Rate <Badge s={estimate.consultRate === illustrative.consultRate ? 'illustrative' : 'yours'}/></span><NumberInput prefix="$" value={estimate.consultRate} onChange={n => set({ consultRate: n })}/></label></div>}
          <p className="hint">{estimate.consultHours} h × {usd(estimate.consultRate)} = {usd(r.consultFee)}. Assistance rates are illustrative; no official rates are published.</p>
        </Module>}
        {help.implementation && <Module icon={<LayoutList size={17}/>} title={assistance.implementation.name} source="illustrative" summary={<>{usd(r.implFee)}</>} open={full}>
          {editable && <div className="grid-fields"><Slider label="Share of build delivered" value={estimate.implShare} min={0} max={100} step={5} suffix="%" onChange={n => set({ implShare: n })}/><label className="mini-field"><span>Rate <Badge s={estimate.implRate === illustrative.implRate ? 'illustrative' : 'yours'}/></span><NumberInput prefix="$" value={estimate.implRate} onChange={n => set({ implRate: n })}/></label></div>}
          <p className="hint">{Math.round(r.hours * estimate.implShare / 100)} h × {usd(estimate.implRate)} = {usd(r.implFee)}. Assistance rates are illustrative; no official rates are published.</p>
        </Module>}

        <Module icon={<TrendingUp size={17}/>} title={'Value to ' + clientName} source={t.value.inputs.every(i => value[i.key] === i.value) ? 'illustrative' : 'yours'} summary={<>{t.value.sentence(value)}</>}>
          <p>{t.value.sentence(value)}, worth about {usd(r.clientValue)} a month on these assumptions. Confirm them with {clientName}; they are not a guaranteed return.</p>
          {editable && <div className="grid-fields">{t.value.inputs.map(i => <label key={i.key} className="mini-field"><span>{i.label}</span>
            <NumberInput value={value[i.key] ?? i.value} prefix={i.unit === '$' ? '$' : undefined} suffix={i.unit === '%' ? '%' : undefined} onChange={n => set({ value: { ...estimate.value, [i.key]: n } })}/></label>)}</div>}
        </Module>
      </div>

      <h3 className="scen-title">Low, expected and high usage</h3>
      <table className="bill-table" tabIndex={0} aria-label="Profit at different usage levels"><thead><tr><th scope="col">Usage</th><th scope="col" className="r">{t.usage.unit[0].toUpperCase() + t.usage.unit.slice(1)}</th><th scope="col" className="r">Your monthly cost</th><th scope="col" className="r">Monthly profit</th><th scope="col" className="r">Margin</th></tr></thead>
        <tbody>{scenarioTable(t, caps, estimate).map(s => <tr key={s.id}><th scope="row">{s.label}</th><td className="r">{num(s.result.volume)}</td><td className="r">{usdc(s.result.monthlyCost)}</td><td className={'r' + (s.result.monthlyProfit < 0 ? ' neg' : '')}>{usdc(s.result.monthlyProfit)}</td><td className="r">{pct(s.result.monthlyMargin)}</td></tr>)}</tbody></table>
      <p className="hint">Scenarios keep your monthly price fixed and change usage only.</p>
    </Disclosure>
  </div>;
}
