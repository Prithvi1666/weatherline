import { useEffect, useState } from 'react';
import { Archive, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, CircleAlert, CloudSun, MapPin, Route, Search, ShieldCheck, Trash2, Waves } from 'lucide-react';
import { api, duration, formatDate, regions, risks, tripLink, withUnits } from './model.js';

export function Risk({ value }) {
  return <span className="risk-label" style={{ '--risk': risks[value] }}>
    <span />{value}
  </span>;
}

export function Mode({ mode, weatherSource }) {
  const liveExample = mode === 'demo' && weatherSource === 'live';
  return <span className={`mode ${liveExample ? 'live' : mode}`}><span />{liveExample ? 'Example routes · live weather' : mode === 'demo' ? 'Simulated example' : 'Live forecast'}</span>;
}

export function Notice({ children }) {
  return <div className="notice error" role="alert"><CircleAlert size={19} /><div>{children}</div></div>;
}

export function Overview({ region }) {
  const [archive, setArchive] = useState(null);
  const country = regions[region];

  useEffect(() => {
    let active = true;
    api(`/api/trips/?region=${region}`).then((data) => { if (active) setArchive(data); }).catch(() => {});
    return () => { active = false; };
  }, [region]);

  const latest = archive?.trips[0];
  return <>
    <section className="welcome">
      <div className="welcome-content">
        <h1>Weather tracking<br />for the road ahead.</h1>
        <p>Track wind, rain, and snowfall along a truck route. Compare what you’ll encounter at each checkpoint before choosing where to drive.</p>
        <div className="welcome-actions">
          <a className="action" href="/planner/">Plan a truck route <ArrowRight size={17} /></a>
          <a className="quiet-link" href="/risk-guide/">How risk is scored <ArrowUpRight size={15} /></a>
        </div>
      </div>
      <div className="welcome-preview">
        <img src={country.image} alt={country.imageAlt} fetchPriority="high" />
        <div className="welcome-preview-details">
          <span className="section-icon"><Waves size={20} /></span>
          <div><h2>48-hour weather outlook</h2><p><MapPin size={13} /> {country.corridor}</p></div>
          <a className="icon-button" href="/outlook/" aria-label="Explore the weather outlook"><ArrowUpRight size={20} /></a>
        </div>
      </div>
    </section>
    <div className="home-grid">
      <section className="latest">
        <div className="section-heading"><h2>{latest ? 'Latest saved trip' : 'Try an example trip'}</h2>
          <a className="quiet-link" href="/trips/">Trip archive <ArrowUpRight size={15} /></a>
        </div>
        <div className="journey">
          <span className="journey-track" aria-hidden="true"><i /><i /></span>
          <div><strong>{latest?.origin ?? country.origin}</strong><small>Origin</small></div>
          <div><strong>{latest?.destination ?? country.destination}</strong><small>Destination</small></div>
        </div>
        <div className="latest-footer">
          {latest ? <><span>{latest.routeCount} routes · {formatDate(latest.departure, region)}</span>
            <a className="quiet-link" href={tripLink(latest.id, region)}>Review trip <ArrowRight size={16} /></a></> :
            <><span>Three routes with simulated weather</span><a className="quiet-link" href="/planner/">Explore example <ArrowRight size={16} /></a></>}
        </div>
      </section>
      <section className="principles">
        <div className="section-heading"><h2>What goes into a recommendation</h2></div>
        <div><CloudSun size={20} /><p><strong>Weather at your ETA</strong><span>Checkpoints use the forecast for when the truck is expected to arrive.</span></p></div>
        <div><ShieldCheck size={20} /><p><strong>Risk that accounts for your load</strong><span>Wind thresholds change with cargo weight. Forecast gaps and No Travel conditions rule out a recommendation.</span></p></div>
        <div><Route size={20} /><p><strong>Risk first, time next</strong><span>Severe miles, High miles, and average risk take priority over drive time.</span></p></div>
      </section>
    </div>
  </>;
}

export function TripArchive({ region }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ data: null, error: '' });
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ q: query, mode, page: String(page), region });
    api(`/api/trips/?${params}`)
      .then((data) => { if (active) setState({ data, error: '' }); })
      .catch((error) => { if (active) setState({ data: null, error: error.message }); });
    return () => { active = false; };
  }, [query, mode, page, refresh, region]);

  function load(next) {
    setState({ data: null, error: '' });
    setRemoving(null);
    next();
  }

  function applySearch(event) {
    event.preventDefault();
    load(() => { setQuery(search.trim()); setPage(1); setRefresh((value) => value + 1); });
  }

  async function removeTrip() {
    setDeleting(true);
    try {
      await api(`/api/trips/${removing.id}/`, undefined, 'DELETE');
      setFeedback('Trip removed from the archive.');
      load(() => setRefresh((value) => value + 1));
    } catch (error) {
      setFeedback(error.message);
    } finally {
      setDeleting(false);
    }
  }

  const { data, error } = state;
  return <>
    <header className="page-heading">
      <div><h1>Trip archive</h1><p>Reopen your saved routes and forecasts for {regions[region].label}.</p></div>
      <a className="action" href="/planner/">Plan a trip <ArrowRight size={17} /></a>
    </header>
    <section className="archive" aria-label="Saved trips">
      <div className="archive-tools">
        <div className="archive-heading"><Archive size={21} /><h2>Saved trips</h2>{data && <span>{data.total}</span>}</div>
        <form className="archive-search" onSubmit={applySearch}>
          <label><Search size={16} /><input aria-label="Search by city" placeholder="Search by city" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <button className="secondary" type="submit">Search</button>
        </form>
        <label className="archive-filter"><span>Trip type</span>
          <select value={mode} onChange={(event) => load(() => { setMode(event.target.value); setPage(1); })}>
            <option value="all">All trips</option><option value="live">Live forecasts</option><option value="demo">Examples</option>
          </select>
        </label>
      </div>
      <div className="archive-feedback" role="status">{feedback}</div>
      {removing && <div className="delete-confirm">
        <p>Remove the saved trip from <strong>{removing.origin}</strong> to <strong>{removing.destination}</strong>?</p>
        <button className="secondary" type="button" disabled={deleting} onClick={() => setRemoving(null)}>Cancel</button>
        <button className="danger" type="button" disabled={deleting} onClick={removeTrip}>{deleting ? 'Removing…' : 'Remove trip'}</button>
      </div>}
      {error ? <Notice>{error} <button className="quiet-link" type="button" onClick={() => load(() => setRefresh((value) => value + 1))}>Try again</button></Notice>
        : !data ? <p className="page-loading" role="status">Loading saved trips…</p>
        : data.trips.length === 0 ? <div className="archive-empty">
          <Archive size={32} strokeWidth={1.45} />
          <h3>{data.total ? 'No matching trips' : 'No saved trips yet'}</h3>
          <p>{data.total ? 'Try a different city or trip type.' : 'Live plans save here automatically. You can also save the example from the planner.'}</p>
          {!data.total && <a className="quiet-link" href="/planner/">Open route planner <ArrowRight size={16} /></a>}
        </div> : <>
          <div className="table-scroll">
            <table className="archive-table">
              <thead><tr><th scope="col">Trip</th><th scope="col" className="date-column">Departure</th>
                <th scope="col" className="recommendation-column">Recommendation</th><th scope="col">Forecast</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{data.trips.map((trip) => <tr key={trip.id}>
                <td><a className="trip-link" href={tripLink(trip.id, region)}>
                  <strong>{trip.origin}</strong><span><ArrowRight size={14} />{trip.destination}</span></a></td>
                <td className="date-column">{formatDate(trip.departure, region)}</td>
                <td className="recommendation-column">{trip.recommendation ? <>
                  <strong>{trip.recommendation.label}</strong><small>{withUnits(trip.recommendation.distance, 'distance', region)} · {duration(trip.recommendation.duration)}</small>
                </> : <span className="subtle">No recommendation</span>}</td>
                <td><Mode mode={trip.mode} /></td>
                <td><button className="icon-button" type="button" aria-label={`Remove trip from ${trip.origin} to ${trip.destination}`}
                  onClick={() => { setFeedback(''); setRemoving(trip); }}><Trash2 size={17} /></button></td>
              </tr>)}</tbody>
            </table>
          </div>
          {data.pages > 1 && <nav className="archive-pagination" aria-label="Trip pages">
            <button className="icon-button" type="button" aria-label="Previous page" disabled={data.page <= 1} onClick={() => load(() => setPage(data.page - 1))}><ChevronLeft size={19} /></button>
            <span>Page {data.page} of {data.pages}</span>
            <button className="icon-button" type="button" aria-label="Next page" disabled={data.page >= data.pages} onClick={() => load(() => setPage(data.page + 1))}><ChevronRight size={19} /></button>
          </nav>}
        </>}
    </section>
    <p className="archive-note">Your archive is tied to this browser. Each saved plan keeps the original forecast.</p>
  </>;
}
