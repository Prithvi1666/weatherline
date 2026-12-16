import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock3, CloudRain, ShieldCheck, Snowflake, Waves, Wind } from 'lucide-react';
import { Mode, Notice, Risk } from './Dispatch.jsx';
import { api, canonicalValue, formatDate, measure, regionalValue, regions, risks, tripLink } from './model.js';

const riskLevels = Object.keys(risks);
const hours = Array.from({ length: 13 }, (_, index) => index * 4);
const emptyWeather = [null, null, null];
const weatherKinds = ['wind', 'rain', 'snow'];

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

export function WeatherOutlook({ region }) {
  const [plan, setPlan] = useState(null);
  const [routeId, setRouteId] = useState(null);
  const [hour, setHour] = useState(0);
  const [onlyElevated, setOnlyElevated] = useState(false);
  const [error, setError] = useState('');
  const [request, setRequest] = useState(0);
  const [liveExample, setLiveExample] = useState(false);
  const [pending, setPending] = useState(true);
  const country = regions[region];
  const displayRegion = plan?.region ?? region;
  const { units } = regions[displayRegion];

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(window.location.search);
    const trip = query.get('trip');
    const interval = query.get('interval') ?? country.interval;
    const load = query.get('load') ?? canonicalValue(country.load, 'load', region);
    const args = new URLSearchParams({ interval, load, region });
    if (liveExample) args.set('weather', 'live');
    const url = trip ? `/api/trips/${encodeURIComponent(trip)}/` : `/api/demo/?${args}`;
    api(url).then((next) => {
      if (!active) return;
      const preferred = Number(query.get('route'));
      setRouteId((id) => next.routes.find((route) => route.id === (id ?? preferred))?.id ?? next.recommended ?? next.routes[0]?.id);
      setPlan(next);
    }).catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [country, liveExample, region, request]);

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
  const stamp = plan ? formatDate(plan.forecastStart + hour * 3_600_000, displayRegion) : '';
  const rows = route?.checkpoints.map((checkpoint, index) => ({
    ...checkpoint, forecast: points[index]?.risks[hour] ?? 'Unknown', weather: sample[index],
  })).filter(({ forecast }) => !onlyElevated || !['Low', 'Moderate'].includes(forecast)) ?? [];

  return <>
    <header className="page-heading">
      <div><h1>Weather outlook</h1><p>See when wind, rain, and snow could affect checkpoints along a truck route.</p></div>
      <div className="heading-actions">
        {region === 'in' && plan?.mode === 'demo' && !plan.id && <button className="secondary" type="button" disabled={pending}
          onClick={() => { setError(''); setPending(true); setLiveExample(!liveExample); }}>
          {pending ? 'Updating forecast…' : liveExample ? 'Show simulated weather' : 'Load live weather'}
        </button>}
        <a className="secondary" href={plan?.id ? tripLink(plan.id, displayRegion) : '/planner/'}>Open route planner <ArrowRight size={17} /></a>
      </div>
    </header>
    {error && <Notice>{error} <button type="button" className="quiet-link" onClick={() => { setError(''); setPending(true); setRequest((value) => value + 1); }}>Try again</button></Notice>}
    {!plan || !route ? !error && <p className="page-loading" role="status">Loading the corridor forecast…</p> : <>
        <div className="corridor-context">
          <div><strong>{plan.origin.name} <ArrowRight size={14} /> {plan.destination.name}</strong>
            <span>Forecast starts {formatDate(plan.forecastStart, displayRegion)} · {plan.interval} {units.distance} spacing</span></div>
          <Mode mode={plan.mode} weatherSource={plan.weatherSource} />
          <label>Route <select value={routeId} onChange={(event) => setRouteId(Number(event.target.value))}>
            {plan.routes.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>
        </div>
        <ForecastChart points={points} hour={hour} setHour={setHour} stamp={stamp} />
        <div className="outlook-metrics" aria-label="Weather at the selected time">
          <div><ShieldCheck size={21} /><span>Highest known risk</span><strong><Risk value={peak} /></strong></div>
          <div><Wind size={21} /><span>Highest wind</span><strong>{measure(highest(0), 'wind', displayRegion)} <small>{units.wind}</small></strong></div>
          <div><CloudRain size={21} /><span>Highest rain</span><strong>{measure(highest(1), 'rain', displayRegion, 2)} <small>{units.rain}</small></strong></div>
          <div><Snowflake size={21} /><span>Highest snowfall</span><strong>{measure(highest(2), 'snow', displayRegion, 2)} <small>{units.snow}</small></strong></div>
        </div>
        <section className="panel weather-breakdown">
          <div className="outlook-chart-heading">
            <div><h2>Checkpoint weather</h2><p>{points.length - count.Unknown} of {points.length} checkpoints classified for {stamp}.</p></div>
            <label className="elevated-filter"><input type="checkbox" checked={onlyElevated} onChange={(event) => setOnlyElevated(event.target.checked)} /> High risk or missing data</label>
          </div>
          {!points.some((point) => point?.weather) && <p className="weather-note">This saved trip contains risk levels. Hourly measurements are available in newly planned trips.</p>}
          {rows.length ? <div className="table-scroll"><table className="weather-table">
            <thead><tr><th scope="col">Checkpoint</th><th scope="col">Wind <span>{units.wind}</span></th><th scope="col">Rain <span>{units.rain}</span></th><th scope="col">Snow <span>{units.snow}</span></th><th scope="col">Risk</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.mile}><td>{measure(row.mile, 'distance', displayRegion)} {units.distance}</td>
              {row.weather.map((reading, index) => <td key={index}>{measure(reading, weatherKinds[index], displayRegion, index ? 2 : 1)}</td>)}
              <td><Risk value={row.forecast} /></td></tr>)}</tbody>
          </table></div> : <p className="weather-note">No High, Severe, No Travel, or unclassified checkpoints at this hour.</p>}
        </section>
      </>}
  </>;
}

const inputs = [
  { key: 'wind', label: 'Wind speed', max: 400 },
  { key: 'rain', label: 'Rain rate', max: 100 },
  { key: 'snow', label: 'Snow rate', max: 100 },
  { key: 'load', label: 'Cargo weight', max: 200000 },
];
const presets = [
  { label: 'Severe wind with heavy cargo', values: { wind: 46, rain: 0, snow: 0, load: 36000 } },
  { label: 'High wind with very heavy cargo', values: { wind: 36, rain: 0, snow: 0, load: 44000 } },
];
const initial = { wind: 32, rain: .18, snow: 0, load: 24000 };

function rangeText(limits, index, factor, region) {
  const wind = factor === 'wind';
  const values = limits.map((value) => measure(value, factor, region, 2));
  if (index === 0) return `< ${values[0]}`;
  if (index === values.length) return `${wind ? '≥' : '>'} ${values.at(-1)}`;
  return !wind && index === values.length - 1
    ? `${values[index - 1]}–${values[index]}`
    : `${values[index - 1]} to < ${values[index]}`;
}

function regionalInputs(values, region) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(regionalValue(value, key, region).toFixed(2))]));
}

export function RiskGuide({ region }) {
  const [rules, setRules] = useState(null);
  const [form, setForm] = useState(() => regionalInputs(initial, region));
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rulesError, setRulesError] = useState('');
  const { units } = regions[region];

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
      const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, canonicalValue(value, key, region)]));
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
            <thead><tr><th scope="col">Risk</th><th scope="col">Wind <span>{units.wind}</span></th><th scope="col">Rain <span>{units.rain}</span></th><th scope="col">Snow <span>{units.snow}</span></th></tr></thead>
            <tbody>{rules.levels.map((level, index) => <tr key={level}><th scope="row"><Risk value={level} /></th>
              {weatherKinds.map((factor) => <td key={factor}>{rangeText(rules.limits[factor], index, factor, region)}</td>)}</tr>)}</tbody>
          </table></div>
          <div className="load-rules"><h3>When weight changes the result</h3>
            {rules.loadRules.map(({ start, end, pounds, risk }) =>
              <p key={start}><strong>{measure(start, 'wind', region, 2)} to &lt; {measure(end, 'wind', region, 2)} {units.wind}</strong> with cargo over {measure(pounds, 'load', region, 2)} {units.load} <ArrowRight size={14} /> <Risk value={risk} /></p>)}
            {region === 'in' && <p className="subtle">Thresholds are shown as rounded metric conversions of the assessment rules.</p>}
          </div>
        </> : <p className="page-loading" role="status">Loading the scoring rules…</p>}
      </section>
      <form className="panel scenario" onSubmit={(event) => { event.preventDefault(); assess(form); }}>
        <div className="outlook-chart-heading"><div><h2>Test a checkpoint</h2><p>Try a reading or load an example.</p></div><ShieldCheck size={23} /></div>
        <div className="scenario-fields">{inputs.map(({ key, label, max }) => <label key={key}>{label}
          <span className="field-shell"><input required type="number" min={0} max={regionalValue(max, key, region)} step="any" disabled={busy}
            value={form[key]} onChange={(event) => { setForm({ ...form, [key]: event.target.value }); setResult(null); setError(''); }} /><span className="unit">{units[key]}</span></span>
        </label>)}</div>
        <button className="action" type="submit" disabled={busy}>{busy ? 'Evaluating…' : 'Evaluate risk'} <ArrowRight size={16} /></button>
        <div className="scenario-presets" aria-label="Example readings">{presets.map(({ label, values }) =>
          <button className="quiet-link" type="button" key={label} disabled={busy}
            onClick={() => { const next = regionalInputs(values, region); setForm(next); assess(next); }}>{label}</button>)}</div>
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
