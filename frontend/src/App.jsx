import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownUp, ArrowRight, CalendarDays, CircleAlert, CloudSun, Clock3, Flag, RotateCcw,
  Layers3, LoaderCircle, MapPin, Navigation, Radar, Route, ShieldCheck, Weight,
} from 'lucide-react';
import { RouteMap } from './RouteMap.jsx';
import { api, duration, formatDate, localDeparture, miles, risks, routeColors } from './model.js';

const initialForm = () => ({
  origin: 'Denver, CO', destination: 'Grand Junction, CO', departure: localDeparture(),
  load: '36000', interval: 25,
});

function Risk({ value }) {
  return <span className="risk-label" style={{ '--risk': risks[value] }}>
    <span />{value}
  </span>;
}

function Input({ icon: Icon, label, suffix, ...props }) {
  return <label className="field">
    <span>{label}</span>
    <span className="field-shell"><Icon size={16} aria-hidden="true" /><input required {...props} />
      {suffix && <span className="unit">{suffix}</span>}
    </span>
  </label>;
}

function Planner({ form, setForm, onPlan, busy }) {
  const update = (key) => (event) => setForm((previous) => ({ ...previous, [key]: event.target.value }));
  return <form className="panel planner" onSubmit={onPlan}>
    <div className="panel-title"><span className="section-icon"><Navigation size={18} /></span>
      <div><h2>Plan a trip</h2><p>Trip details and weather sampling</p></div>
    </div>
    <div className="locations">
      <Input icon={MapPin} label="Origin" placeholder="City, state or coordinates" maxLength={120} value={form.origin} onChange={update('origin')} />
      <button className="swap" type="button" title="Swap locations" aria-label="Swap origin and destination"
        onClick={() => setForm((old) => ({ ...old, origin: old.destination, destination: old.origin }))}><ArrowDownUp size={14} /></button>
      <Input icon={Flag} label="Destination" placeholder="City, state or coordinates" maxLength={120} value={form.destination} onChange={update('destination')} />
    </div>
    <Input icon={CalendarDays} label="Departure (local time)" type="datetime-local" value={form.departure} onChange={update('departure')} />
    <Input icon={Weight} label="Load weight" type="number" min="0" max="200000" step="any" suffix="lb" value={form.load} onChange={update('load')} />
    <fieldset className="intervals">
      <legend>Weather checkpoint spacing</legend>
      <div className="segmented">
        {[10, 25, 50].map((interval) => <label key={interval}>
          <input type="radio" name="spacing" checked={form.interval === interval}
            onChange={() => setForm((old) => ({ ...old, interval }))} />
          <span>{interval} mi</span>
        </label>)}
      </div>
    </fieldset>
    <button className="primary" disabled={busy} type="submit">
      {busy ? <LoaderCircle className="spinner" size={17} /> : <Route size={17} />}
      {busy ? 'Loading routes…' : 'Find routes'}{!busy && <ArrowRight className="button-arrow" size={16} />}
    </button>
  </form>;
}

function ForecastMap({ plan, selected, onSelect }) {
  const [heat, setHeat] = useState(true);
  const [hour, setHour] = useState(0);
  const time = plan && formatDate(plan.forecastStart + hour * 3_600_000);
  const coverage = plan?.corridor.some(({ risks: hourly }) => hourly[hour] !== 'Unknown');
  return <section className="panel forecast-panel" aria-label="Route map and corridor forecast">
    <div className="map-heading">
      <div className="panel-title"><span className="section-icon"><Layers3 size={18} /></span>
        <div><h2>Weather corridor</h2><p>{plan ? `${plan.routes.length} routes · ${plan.interval} mi checkpoint spacing` : 'Routes and ETA weather'}</p></div>
      </div>
      <label className="heat-switch"><input type="checkbox" checked={heat} onChange={(event) => setHeat(event.target.checked)} />
        <span className="switch-track" /> <span>Weather heatmap</span>
      </label>
    </div>
    <RouteMap plan={plan} selected={selected} onSelect={onSelect} heat={heat} hour={hour} />
    <div className="forecast-tools">
      <div className="forecast-slider">
        <div className="slider-label">
          <label htmlFor="forecast-hour"><Clock3 size={15} /> Forecast timeline</label>
          <output htmlFor="forecast-hour">{time ? `${hour === 0 ? 'Now' : `+${hour}h`} · ${time}` : 'Awaiting trip'}</output>
        </div>
        <input type="range" id="forecast-hour" min="0" max="48" step="1" value={hour}
          disabled={!plan || !heat} onChange={(event) => setHour(Number(event.target.value))}
          aria-valuetext={time ? `Plus ${hour} hours, ${time}` : 'Awaiting trip'}
          style={{ '--progress': `${hour / 48 * 100}%` }} />
        <div className="range-ticks"><span>Now</span><span>+12h</span><span>+24h</span><span>+36h</span><span>+48h</span></div>
      </div>
      <div className="legend">
        <strong>Weather risk</strong>
        <div>{Object.keys(risks).map((value) => <Risk value={value} key={value} />)}</div>
      </div>
    </div>
    {heat && plan && !coverage && <div className="coverage-note">Forecast unavailable across this corridor at the selected hour.</div>}
  </section>;
}

function Results({ plan, selected, onSelect }) {
  if (!plan) return null;
  const route = plan.routes.find((item) => item.id === selected);
  const limited = plan.routes.length < 3;
  const incomplete = plan.routes.some((item) => item.mileage.Unknown > 0);
  return <section className="results" id="comparison" aria-labelledby="results-title">
    <div className="results-heading">
      <div><h2 id="results-title">Compare routes</h2>
        <p>{plan.origin.name} <ArrowRight size={13} /> {plan.destination.name}</p></div>
      <span className="route-count"><Route size={14} /> {plan.routes.length} {plan.routes.length === 1 ? 'option' : 'options'}</span>
    </div>
    {(limited || incomplete || !plan.recommended) && <div className="notice" role="status">
      <CircleAlert size={18} /><div>
        {!plan.recommended && <p>No route can be recommended with the available forecasts and risk rules.</p>}
        {limited && <p>The routing provider returned {plan.routes.length} distinct truck {plan.routes.length === 1 ? 'route' : 'routes'} for this trip.</p>}
        {incomplete && <p>Routes with missing ETA forecasts are ineligible for recommendation.</p>}
      </div>
    </div>}
    <div className="cards">
      {plan.routes.map((item) => {
        const active = selected === item.id;
        const recommended = plan.recommended === item.id;
        return <button type="button" className={`panel route-card ${active ? 'active' : ''}`} key={item.id}
          aria-pressed={active} onClick={() => onSelect(item.id)} style={{ '--route': routeColors[item.id - 1] }}>
          <span className="card-top">
            <span className="route-icon"><Route size={17} /></span>
            <span className="route-name"><strong>{item.label}</strong><small>Route {item.id}</small></span>
            {recommended && <span className="recommended"><ShieldCheck size={14} /> Recommended</span>}
          </span>
          <span className="card-metrics">
            <span><strong>{miles(item.distance)} mi</strong><small>Distance</small></span>
            <span><strong>{duration(item.duration)}</strong><small>Drive time</small></span>
            <span><Risk value={item.peak} /><small>Peak risk</small></span>
          </span>
          <span className="card-risk"><span>{miles(item.mileage.Severe)} mi severe</span><span>{miles(item.mileage.High)} mi high</span>
            {item.mileage['No Travel'] > 0 && <span>{miles(item.mileage['No Travel'])} mi no travel</span>}
            {item.mileage.Unknown > 0 && <span>{miles(item.mileage.Unknown)} mi unknown</span>}
          </span>
          <span className="risk-bar" role="img" aria-label={Object.entries(item.mileage)
            .filter(([, distance]) => distance > 0)
            .map(([risk, distance]) => `${miles(distance)} miles ${risk}`).join(', ')}>
            {Object.entries(item.mileage).map(([risk, distance]) => distance > 0 &&
              <span key={risk} style={{ flexGrow: distance, backgroundColor: risks[risk] }} />)}
          </span>
          <span className="card-eta"><Clock3 size={14} /> Arrive {formatDate(item.arrival)}</span>
        </button>;
      })}
    </div>
    {route && <details className="panel checkpoint-panel" id="checkpoints">
      <summary><span><MapPin size={17} /> Route {route.id} checkpoints</span><small>{route.checkpoints.length} checkpoints · every {plan.interval} mi</small></summary>
      <div className="table-scroll">
        <table><thead><tr><th scope="col">Mile</th><th scope="col">ETA</th><th scope="col">Wind (mph)</th>
          <th scope="col">Rain (in/hr)</th><th scope="col">Snow (in/hr)</th><th scope="col">Risk</th></tr></thead>
          <tbody>{route.checkpoints.map((stop) => <tr key={stop.mile}>
            <td>{miles(stop.mile)}</td><td>{formatDate(stop.eta)}</td><td>{stop.wind?.toFixed(1) ?? '—'}</td>
            <td>{stop.rain?.toFixed(2) ?? '—'}</td><td>{stop.snow?.toFixed(2) ?? '—'}</td><td><Risk value={stop.risk} /></td>
          </tr>)}</tbody></table>
      </div>
    </details>}
  </section>;
}

export function App() {
  const [form, setForm] = useState(initialForm);
  const [plan, setPlan] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const selectRoute = useCallback((id) => setSelected(id), []);

  const showPlan = useCallback((next) => {
    setPlan(next);
    setSelected(next.recommended ?? next.routes[0]?.id);
  }, []);

  const loadDemo = useCallback(async (interval, load) => {
    setBusy(true);
    setError('');
    try {
      const next = await api(`/api/demo/?interval=${interval}&load=${load}`);
      showPlan(next);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }, [showPlan]);

  useEffect(() => { loadDemo(25, 36000); }, [loadDemo]);

  async function planTrip(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const next = await api('/api/plan/', {
        ...form, load: Number(form.load), departure: new Date(form.departure).toISOString(),
      });
      showPlan(next);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function exampleTrip() {
    const example = { ...initialForm(), interval: form.interval };
    setForm(example);
    loadDemo(example.interval, example.load);
  }

  return <>
    <header className="topbar"><div className="site-width topbar-inner">
      <a className="brand" href="#planner" aria-label="Weatherline home"><span><CloudSun size={20} /></span>Weatherline</a>
      <nav aria-label="Dashboard" className="header-nav">
        <a href="#planner"><Radar size={15} /> Planner</a>
        {plan && <a href="#comparison"><Route size={15} /> Compare routes</a>}
      </nav>
      <button className="example-button" type="button" disabled={busy} onClick={exampleTrip}>
        <RotateCcw size={15} /> <span>Load example</span>
      </button>
    </div></header>
    <main id="planner" className="site-width">
      <div className="intro">
        <div><h1>Weather-aware routing</h1><p>Compare truck routes by drive time and the weather ahead.</p></div>
        {plan && <div className={`mode ${plan.mode}`} title={plan.mode === 'demo' ? 'Illustrative route geometry and simulated weather' : 'Routing and forecasts from live providers'}>
          <span />{plan.mode === 'demo' ? 'Example trip · simulated weather' : 'Live forecast'}
        </div>}
      </div>
      {error && <div role="alert" className="notice error"><CircleAlert size={18} /> <span>{error}</span></div>}
      <div className="workspace" aria-busy={busy}>
        <Planner form={form} setForm={setForm} onPlan={planTrip} busy={busy} />
        <ForecastMap plan={plan} selected={selected} onSelect={selectRoute} />
      </div>
      <Results plan={plan} selected={selected} onSelect={selectRoute} />
      <footer><span>Planning aid. Check official weather alerts and road restrictions before departure.</span>
        <span>Weather and search by <a href="https://open-meteo.com/">Open-Meteo</a> / <a href="https://www.geonames.org/">GeoNames</a> · Routes by <a href="https://valhalla.github.io/valhalla/">Valhalla</a></span></footer>
    </main>
  </>;
}
