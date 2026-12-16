import { useCallback, useEffect, useState } from 'react';
import {
  Archive, ArrowDownUp, ArrowRight, BookmarkPlus, CalendarDays, CircleAlert, Clock3, Flag, RotateCcw,
  Layers3, LoaderCircle, MapPin, Navigation, Route, ShieldCheck, Waves, Weight,
} from 'lucide-react';
import { Mode, Notice, Risk } from './Dispatch.jsx';
import { RouteMap } from './RouteMap.jsx';
import { api, canonicalValue, departureInput, departureISO, duration, formatDate, measure,
  outlookLink, regionalValue, regions, risks, routeColors, tripLink, withUnits } from './model.js';

function initialForm(region) {
  const { origin, destination, load, interval } = regions[region];
  return { origin, destination, load: String(load), interval, departure: departureInput(Date.now() + 1_800_000, region) };
}

function Input({ icon: Icon, label, suffix, ...props }) {
  return <label className="field">
    <span>{label}</span>
    <span className="field-shell"><Icon size={16} aria-hidden="true" /><input required {...props} />
      {suffix && <span className="unit">{suffix}</span>}
    </span>
  </label>;
}

function Planner({ form, setForm, onPlan, busy, region }) {
  const update = (key) => (event) => setForm((previous) => ({ ...previous, [key]: event.target.value }));
  const { units, intervals } = regions[region];
  return <form className="panel planner" onSubmit={onPlan}>
    <div className="panel-title"><span className="section-icon"><Navigation size={18} /></span>
      <div><h2>Trip details</h2><p>Locations, departure, and cargo</p></div>
    </div>
    <div className="locations">
      <Input icon={MapPin} label="Origin" placeholder="City, state or coordinates" maxLength={120} value={form.origin} onChange={update('origin')} />
      <button className="swap" type="button" title="Swap locations" aria-label="Swap origin and destination"
        onClick={() => setForm((old) => ({ ...old, origin: old.destination, destination: old.origin }))}><ArrowDownUp size={14} /></button>
      <Input icon={Flag} label="Destination" placeholder="City, state or coordinates" maxLength={120} value={form.destination} onChange={update('destination')} />
    </div>
    <Input icon={CalendarDays} label={region === 'in' ? 'Departure (IST)' : 'Departure (local time)'} type="datetime-local" value={form.departure} onChange={update('departure')} />
    <Input icon={Weight} label="Load weight" type="number" min="0" max={regionalValue(200000, 'load', region)} step="any" suffix={units.load} value={form.load} onChange={update('load')} />
    <fieldset className="intervals">
      <legend>Weather checkpoint spacing</legend>
      <div className="segmented">
        {intervals.map((interval) => <label key={interval}>
          <input type="radio" name="spacing" checked={form.interval === interval}
            onChange={() => setForm((old) => ({ ...old, interval }))} />
          <span>{interval} {units.distance}</span>
        </label>)}
      </div>
    </fieldset>
    <button className="primary" disabled={busy} type="submit">
      {busy ? <LoaderCircle className="spinner" size={17} /> : <Route size={17} />}
      {busy ? 'Loading routes…' : 'Find routes'}{!busy && <ArrowRight className="button-arrow" size={16} />}
    </button>
  </form>;
}

function ForecastMap({ plan, selected, onSelect, region }) {
  const [heat, setHeat] = useState(true);
  const [hour, setHour] = useState(0);
  const time = plan && formatDate(plan.forecastStart + hour * 3_600_000, region);
  const coverage = plan?.corridor.some(({ risks: hourly }) => hourly[hour] !== 'Unknown');
  return <section className="panel forecast-panel" aria-label="Route map and corridor forecast">
    <div className="map-heading">
      <div className="panel-title"><span className="section-icon"><Layers3 size={18} /></span>
        <div><h2>Weather corridor</h2><p>{regions[region].label}{plan ? ` · ${plan.routes.length} ${plan.routes.length === 1 ? 'route' : 'routes'} · ${plan.interval} ${regions[region].units.distance} spacing` : ''}</p></div>
      </div>
      <label className="heat-switch"><input type="checkbox" checked={heat} onChange={(event) => setHeat(event.target.checked)} />
        <span className="switch-track" /> <span>Weather heatmap</span>
      </label>
    </div>
    <RouteMap plan={plan} selected={selected} onSelect={onSelect} heat={heat} hour={hour} region={region} />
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

function Results({ plan, selected, onSelect, region }) {
  if (!plan) return null;
  const { units } = regions[region];
  const distanceText = (value) => withUnits(value, 'distance', region);
  const route = plan.routes.find((item) => item.id === selected);
  const fastest = plan.routes.reduce((best, option) => option.duration < best.duration ? option : best);
  const recommendedRoute = plan.routes.find((item) => item.id === plan.recommended);
  const limited = plan.routes.length < 3;
  const incomplete = plan.routes.some((item) => item.mileage.Unknown > 0);
  return <section className="results" id="comparison" aria-labelledby="results-title">
    <div className="results-heading">
      <div><h2 id="results-title">Compare routes</h2>
        <p>{plan.origin.name} <ArrowRight size={13} /> {plan.destination.name}</p></div>
      <span className="route-count"><Route size={14} /> {plan.routes.length} {plan.routes.length === 1 ? 'option' : 'options'}</span>
    </div>
    {recommendedRoute && <div className="decision">
      <ShieldCheck size={23} strokeWidth={1.65} />
      <div><strong>{recommendedRoute.label} is the recommended route</strong>
        <p>{distanceText(recommendedRoute.mileage.Severe)} Severe · {distanceText(recommendedRoute.mileage.High)} High
          {recommendedRoute.id !== fastest.id && ` · ${duration(recommendedRoute.duration - fastest.duration)} longer than the fastest route`}</p>
      </div>
    </div>}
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
            <span><strong>{distanceText(item.distance)}</strong><small>Distance</small></span>
            <span><strong>{duration(item.duration)}</strong><small>Drive time</small></span>
            <span><Risk value={item.peak} /><small>Peak risk</small></span>
          </span>
          <span className="card-risk"><span>{distanceText(item.mileage.Severe)} severe</span><span>{distanceText(item.mileage.High)} high</span>
            {item.mileage['No Travel'] > 0 && <span>{distanceText(item.mileage['No Travel'])} no travel</span>}
            {item.mileage.Unknown > 0 && <span>{distanceText(item.mileage.Unknown)} unknown</span>}
          </span>
          <span className="risk-bar" role="img" aria-label={Object.entries(item.mileage)
            .filter(([, distance]) => distance > 0)
            .map(([risk, distance]) => `${distanceText(distance)} ${risk}`).join(', ')}>
            {Object.entries(item.mileage).map(([risk, distance]) => distance > 0 &&
              <span key={risk} style={{ flexGrow: distance, backgroundColor: risks[risk] }} />)}
          </span>
          <span className="card-eta"><Clock3 size={14} /> Arrive {formatDate(item.arrival, region)}</span>
        </button>;
      })}
    </div>
    {route && <details className="panel checkpoint-panel" id="checkpoints">
      <summary><span><MapPin size={17} /> Route {route.id} checkpoints</span><small>{route.checkpoints.length} checkpoints · every {plan.interval} {units.distance}</small></summary>
      <div className="table-scroll">
        <table><thead><tr><th scope="col">Distance ({units.distance})</th><th scope="col">ETA</th><th scope="col">Wind ({units.wind})</th>
          <th scope="col">Rain ({units.rain})</th><th scope="col">Snow ({units.snow})</th><th scope="col">Risk</th></tr></thead>
          <tbody>{route.checkpoints.map((stop) => <tr key={stop.mile}>
            <td>{measure(stop.mile, 'distance', region)}</td><td>{formatDate(stop.eta, region)}</td><td>{measure(stop.wind, 'wind', region)}</td>
            <td>{measure(stop.rain, 'rain', region, 2)}</td><td>{measure(stop.snow, 'snow', region, 2)}</td><td><Risk value={stop.risk} /></td>
          </tr>)}</tbody></table>
      </div>
    </details>}
  </section>;
}

function tripForm(plan, region) {
  return { origin: plan.origin.name, destination: plan.destination.name, departure: departureInput(plan.departure, region),
    load: String(Number(regionalValue(plan.load, 'load', region).toFixed(2))), interval: plan.interval };
}

export default function PlannerPage({ region }) {
  const [form, setForm] = useState(() => initialForm(region));
  const [plan, setPlan] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState('');
  const planRegion = plan ? plan.region ?? 'us' : region;
  const selectRoute = useCallback((id) => setSelected(id), []);

  const showPlan = useCallback((next) => {
    setPlan(next);
    setSelected(next.recommended ?? next.routes[0]?.id);
  }, []);

  const loadDemo = useCallback(async (interval, load) => {
    setBusy(true);
    setError('');
    setNotification('');
    try {
      const query = new URLSearchParams({ region, interval, load: canonicalValue(load, 'load', region) });
      const next = await api(`/api/demo/?${query}`);
      showPlan(next);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }, [region, showPlan]);

  useEffect(() => {
    const saved = new URLSearchParams(window.location.search).get('trip');
    if (!saved) {
      loadDemo(regions[region].interval, regions[region].load);
      return undefined;
    }
    let active = true;
    api(`/api/trips/${encodeURIComponent(saved)}/`)
      .then((next) => { if (active) { showPlan(next); setForm(tripForm(next, next.region ?? 'us')); } })
      .catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [loadDemo, region, showPlan]);

  async function planTrip(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotification('');
    try {
      const next = await api('/api/plan/', {
        ...form, region: planRegion, load: canonicalValue(form.load, 'load', planRegion),
        departure: departureISO(form.departure, planRegion),
      });
      showPlan(next);
      window.history.replaceState(null, '', tripLink(next.id, planRegion));
      setNotification('Live trip saved to your archive.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function exampleTrip() {
    const example = { ...initialForm(region), interval: form.interval };
    setForm(example);
    window.history.replaceState(null, '', `/planner/?region=${region}`);
    loadDemo(example.interval, example.load);
  }

  async function saveExample() {
    setSaving(true);
    setError('');
    try {
      const next = await api('/api/trips/', { demoToken: plan.demoToken });
      setPlan(next);
      window.history.replaceState(null, '', tripLink(next.id, next.region ?? region));
      setNotification('Example saved to your archive.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <header className="page-heading">
      <div><h1>Route planner</h1><p>Compare the road ahead by weather exposure and drive time.</p></div>
      <div className="heading-actions">
        <button className="secondary" type="button" disabled={busy || saving} onClick={exampleTrip}>
          <RotateCcw size={16} /> Load example
        </button>
        {plan?.id ? <a className="secondary" href="/trips/"><Archive size={16} /> Trip archive</a> :
          plan && <button className="action" type="button" disabled={busy || saving} onClick={saveExample}>
            <BookmarkPlus size={17} />{saving ? 'Saving…' : 'Save example'}
          </button>}
      </div>
    </header>
    {error && <Notice>{error}</Notice>}
    {plan && <div className="trip-context">
      <Mode mode={plan.mode} />
      <span>{plan.id ? `Saved ${formatDate(plan.createdAt, planRegion)}` : regions[planRegion].corridor}</span>
      {plan.id && <span>Depart {formatDate(plan.departure, planRegion)}</span>}
      <a className="quiet-link context-link" href={outlookLink(plan, selected)}><Waves size={16} /> Open weather outlook</a>
    </div>}
    <div className="workspace" aria-busy={busy || saving}>
      <Planner form={form} setForm={setForm} onPlan={planTrip} busy={busy || saving} region={planRegion} />
      <ForecastMap plan={plan} selected={selected} onSelect={selectRoute} region={planRegion} />
    </div>
    <Results plan={plan} selected={selected} onSelect={selectRoute} region={planRegion} />
    <p className="sr-only" role="status">{notification}</p>
  </>;
}
