import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock3, CloudRain, ShieldCheck, Snowflake, Waves, Wind } from 'lucide-react';
import { Mode, Notice, Risk } from './Dispatch.jsx';
import { api, formatDate, miles, risks } from './model.js';

const riskLevels = Object.keys(risks);
const hours = Array.from({ length: 13 }, (_, index) => index * 4);
const emptyWeather = [null, null, null];
const valueText = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : '—';

function coverageAt(points, hour) {
  const tally = Object.fromEntries(riskLevels.map((level) => [level, 0]));
  for (const point of points) tally[point?.risks[hour] ?? 'Unknown'] += 1;
  return tally;
}

function ForecastChart({ points, hour, setHour, stamp }) {
  return <section className="panel outlook-chart">
    <div className="outlook-chart-heading">
      <div><h2>Risk across 48 hours</h2><p>Each column shows the share of route checkpoints by risk level.</p></div>
      <output htmlFor="outlook-hour"><Clock3 size={16} />{stamp}</output>
    </div>
    <div className="chart-bars" role="group" aria-label="Forecast every four hours">
      {hours.map((step) => {
        const tally = coverageAt(points, step);
        const title = riskLevels.filter((level) => tally[level]).map((level) => `${tally[level]} ${level}`).join(', ');
        return <button type="button" className="chart-hour" key={step} aria-pressed={hour === step}
          aria-label={`+${step} hours, ${title}`} title={title} onClick={() => setHour(step)}>
          <span className="chart-column" aria-hidden="true">
            {riskLevels.map((level) => tally[level] > 0 && <span key={level} style={{ flexGrow: tally[level], '--band': risks[level] }} />)}
          </span>
          <span className="chart-tick">{step === 0 ? '0h' : `+${step}`}</span>
        </button>;
      })}
    </div>
    <div className="outlook-scrubber">
      <label htmlFor="outlook-hour">Selected hour <strong>+{hour}h</strong></label>
      <input id="outlook-hour" type="range" min={0} max={48} step={1} value={hour} onChange={(event) => setHour(Number(event.target.value))} />
      <span>+48h</span>
    </div>
    <div className="outlook-legend">{riskLevels.map((level) => <Risk key={level} value={level} />)}</div>
  </section>;
}

export function WeatherOutlook() {
  const [plan, setPlan] = useState(null);
  const [routeId, setRouteId] = useState(null);
  const [hour, setHour] = useState(0);
  const [onlyElevated, setOnlyElevated] = useState(false);
  const [error, setError] = useState('');
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(window.location.search);
    const trip = query.get('trip');
    const interval = query.get('interval') ?? '25';
    const load = query.get('load') ?? '36000';
    const url = trip ? `/api/trips/${encodeURIComponent(trip)}/` : `/api/demo/?${new URLSearchParams({ interval, load })}`;
    api(url).then((next) => {
      if (!active) return;
      const preferred = Number(query.get('route'));
      setRouteId(next.routes.find((route) => route.id === preferred)?.id ?? next.recommended ?? next.routes[0]?.id);
      setPlan(next);
    }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [request]);

  const byPoint = useMemo(() => new Map(plan?.corridor.map((item) => [item.point.join(','), item])), [plan]);
  const route = plan?.routes.find((item) => item.id === routeId);
  const points = route?.checkpoints.map((checkpoint) => byPoint.get(checkpoint.point.join(','))) ?? [];
  const sample = points.map((point) => point?.weather?.[hour] ?? emptyWeather);
  const count = coverageAt(points, hour);
  const peak = riskLevels.slice(0, -1).reverse().find((level) => count[level]) ?? 'Unknown';
  const highest = (column) => {
    const values = sample.map((row) => row[column]).filter(Number.isFinite);
    return values.length ? Math.max(...values) : null;
  };
  const stamp = plan ? formatDate(plan.forecastStart + hour * 3_600_000) : '';
  const rows = route?.checkpoints.map((checkpoint, index) => ({
    ...checkpoint, forecast: points[index]?.risks[hour] ?? 'Unknown', weather: sample[index],
  })).filter(({ forecast }) => !onlyElevated || !['Low', 'Moderate'].includes(forecast)) ?? [];

  return <>
    <header className="page-heading">
      <div><h1>Weather outlook</h1><p>See when wind, rain, and snow could affect checkpoints along a truck route.</p></div>
      <a className="secondary" href={plan?.id ? `/planner/?trip=${plan.id}` : '/planner/'}>Open route planner <ArrowRight size={17} /></a>
    </header>
    {error ? <Notice>{error} <button type="button" className="quiet-link" onClick={() => { setError(''); setRequest((value) => value + 1); }}>Try again</button></Notice>
      : !plan || !route ? <p className="page-loading" role="status">Loading the corridor forecast…</p> : <>
        <div className="corridor-context">
          <div><strong>{plan.origin.name} <ArrowRight size={14} /> {plan.destination.name}</strong>
            <span>Forecast starts {formatDate(plan.forecastStart)} · {plan.interval} mi spacing</span></div>
          <Mode mode={plan.mode} />
          <label>Route <select value={routeId} onChange={(event) => setRouteId(Number(event.target.value))}>
            {plan.routes.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>
        </div>
        <ForecastChart points={points} hour={hour} setHour={setHour} stamp={stamp} />
        <div className="outlook-metrics" aria-label="Weather at the selected time">
          <div><ShieldCheck size={21} /><span>Highest known risk</span><strong><Risk value={peak} /></strong></div>
          <div><Wind size={21} /><span>Highest wind</span><strong>{valueText(highest(0))} <small>mph</small></strong></div>
          <div><CloudRain size={21} /><span>Highest rain</span><strong>{valueText(highest(1), 2)} <small>in/hr</small></strong></div>
          <div><Snowflake size={21} /><span>Highest snowfall</span><strong>{valueText(highest(2), 2)} <small>in/hr</small></strong></div>
        </div>
        <section className="panel weather-breakdown">
          <div className="outlook-chart-heading">
            <div><h2>Checkpoint weather</h2><p>{points.length - count.Unknown} of {points.length} checkpoints classified for {stamp}.</p></div>
            <label className="elevated-filter"><input type="checkbox" checked={onlyElevated} onChange={(event) => setOnlyElevated(event.target.checked)} /> High risk or missing data</label>
          </div>
          {!points.some((point) => point?.weather) && <p className="weather-note">This saved trip contains risk levels. Hourly measurements are available in newly planned trips.</p>}
          {rows.length ? <div className="table-scroll"><table className="weather-table">
            <thead><tr><th scope="col">Checkpoint</th><th scope="col">Wind <span>mph</span></th><th scope="col">Rain <span>in/hr</span></th><th scope="col">Snow <span>in/hr</span></th><th scope="col">Risk</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.mile}><td>Mile {miles(row.mile)}</td>
              {row.weather.map((reading, index) => <td key={index}>{valueText(reading, index ? 2 : 1)}</td>)}
              <td><Risk value={row.forecast} /></td></tr>)}</tbody>
          </table></div> : <p className="weather-note">No High, Severe, No Travel, or unclassified checkpoints at this hour.</p>}
        </section>
      </>}
  </>;
}

const inputs = [
  { key: 'wind', label: 'Wind speed', unit: 'mph', max: 400 },
  { key: 'rain', label: 'Rain rate', unit: 'in/hr', max: 100 },
  { key: 'snow', label: 'Snow rate', unit: 'in/hr', max: 100 },
  { key: 'load', label: 'Cargo weight', unit: 'lb', max: 200000 },
];
const presets = [
  { label: 'Severe wind with heavy cargo', values: { wind: 46, rain: 0, snow: 0, load: 36000 } },
  { label: 'High wind with very heavy cargo', values: { wind: 36, rain: 0, snow: 0, load: 44000 } },
];
const initial = { wind: 32, rain: .18, snow: 0, load: 24000 };

function rangeText(values, index, wind) {
  if (index === 0) return `< ${values[0]}`;
  if (index === values.length) return `${wind ? '≥' : '>'} ${values.at(-1)}`;
  return !wind && index === values.length - 1
    ? `${values[index - 1]}–${values[index]}`
    : `${values[index - 1]} to < ${values[index]}`;
}

export function RiskGuide() {
  const [rules, setRules] = useState(null);
  const [form, setForm] = useState(initial);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rulesError, setRulesError] = useState('');

  useEffect(() => {
    let active = true;
    api('/api/risk/').then((data) => { if (active) setRules(data); })
      .catch((failure) => { if (active) setRulesError(failure.message); });
    return () => { active = false; };
  }, []);

  async function assess(values) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(value)]));
      setResult(await api('/api/risk/', body));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <header className="page-heading"><div><h1>Risk guide</h1>
      <p>See how wind, precipitation, and cargo weight change a checkpoint’s risk.</p></div>
      <a className="secondary" href="/outlook/">Weather outlook <ArrowRight size={17} /></a>
    </header>
    <div className="guide-grid">
      <section className="panel rules-panel">
        <div className="outlook-chart-heading"><div><h2>Weather thresholds</h2><p>The most severe of the three readings determines the checkpoint risk.</p></div></div>
        {rulesError ? <Notice>{rulesError}</Notice> : rules ? <>
          <div className="table-scroll"><table className="rules-table">
            <thead><tr><th scope="col">Risk</th><th scope="col">Wind <span>mph</span></th><th scope="col">Rain <span>in/hr</span></th><th scope="col">Snow <span>in/hr</span></th></tr></thead>
            <tbody>{rules.levels.map((level, index) => <tr key={level}><th scope="row"><Risk value={level} /></th>
              {['wind', 'rain', 'snow'].map((factor) => <td key={factor}>{rangeText(rules.limits[factor], index, factor === 'wind')}</td>)}</tr>)}</tbody>
          </table></div>
          <div className="load-rules"><h3>When weight changes the result</h3>
            {rules.loadRules.map(({ start, end, pounds, risk }) =>
              <p key={start}><strong>{start} to &lt; {end} mph</strong> with cargo over {miles(pounds)} lb <ArrowRight size={14} /> <Risk value={risk} /></p>)}
          </div>
        </> : <p className="page-loading" role="status">Loading the scoring rules…</p>}
      </section>
      <form className="panel scenario" onSubmit={(event) => { event.preventDefault(); assess(form); }}>
        <div className="outlook-chart-heading"><div><h2>Test a checkpoint</h2><p>Try a reading or load an example.</p></div><ShieldCheck size={23} /></div>
        <div className="scenario-fields">{inputs.map(({ key, label, unit, max }) => <label key={key}>{label}
          <span className="field-shell"><input required type="number" min={0} max={max} step="any" disabled={busy}
            value={form[key]} onChange={(event) => { setForm({ ...form, [key]: event.target.value }); setResult(null); setError(''); }} /><span className="unit">{unit}</span></span>
        </label>)}</div>
        <button className="action" type="submit" disabled={busy}>{busy ? 'Evaluating…' : 'Evaluate risk'} <ArrowRight size={16} /></button>
        <div className="scenario-presets" aria-label="Example readings">{presets.map(({ label, values }) =>
          <button className="quiet-link" type="button" key={label} disabled={busy}
            onClick={() => { setForm(values); assess(values); }}>{label}</button>)}</div>
        {error && <Notice>{error}</Notice>}
        {result && <div className="scenario-result" aria-live="polite">
          <div><strong>Checkpoint result</strong><Risk value={result.risk} /></div>
          {result.windOnly !== result.unloadedWind &&
            <p>Cargo raised the wind rating from <strong>{result.unloadedWind}</strong> to <strong>{result.windOnly}</strong>.</p>}
          <dl><div><dt>Wind</dt><dd>{result.windOnly}</dd></div><div><dt>Rain</dt><dd>{result.rainOnly}</dd></div><div><dt>Snow</dt><dd>{result.snowOnly}</dd></div></dl>
        </div>}
      </form>
    </div>
    <section className="ranking">
      <div><h2>How routes are ranked</h2><p>Routes with No Travel conditions or unclassified miles are excluded.</p></div>
      <ol><li>Fewest Severe miles</li><li>Fewest High miles</li><li>Lowest average risk</li><li>Shortest drive time</li></ol>
    </section>
  </>;
}
