import { lazy, Suspense, useEffect } from 'react';
import { Archive, CloudSun, LayoutDashboard, Route, ShieldCheck, Waves } from 'lucide-react';
import { Overview, TripArchive } from './Dispatch.jsx';
import { RiskGuide, WeatherOutlook } from './Weather.jsx';

const Planner = lazy(() => import('./Planner.jsx'));
const pages = [
  { path: '/', label: 'Overview', icon: LayoutDashboard, page: Overview },
  { path: '/planner/', label: 'Planner', icon: Route, page: Planner },
  { path: '/outlook/', label: 'Weather outlook', short: 'Weather', icon: Waves, page: WeatherOutlook },
  { path: '/trips/', label: 'Trip archive', short: 'Archive', icon: Archive, page: TripArchive },
  { path: '/risk-guide/', label: 'Risk guide', short: 'Risk rules', icon: ShieldCheck, page: RiskGuide },
];

export function App() {
  const path = window.location.pathname;
  const page = pages.find((item) => item.path === path) ?? pages[0];
  const Page = page.page;

  useEffect(() => { document.title = `${page.label} · Weatherline`; }, [page.label]);

  return <div className="app-shell">
    <a className="skip-link" href="#content">Skip to content</a>
    <aside className="rail">
      <a className="brand" href="/" aria-label="Weatherline overview">
        <span className="brand-icon"><CloudSun size={22} strokeWidth={1.7} /></span>Weatherline
      </a>
      <nav aria-label="Main navigation">
        {pages.map(({ path: href, label, short, icon: Icon }) => <a key={href} href={href} aria-label={label} aria-current={page.path === href ? 'page' : undefined}>
          <Icon size={17} strokeWidth={1.65} aria-hidden="true" /><span className="nav-label">{label}</span>
          <span className="nav-short" aria-hidden="true">{short ?? label}</span>
        </a>)}
      </nav>
    </aside>
    <div className="page-body">
      <main id="content" className="site-width">
        <Suspense fallback={<p className="page-loading" role="status">Opening {page.label.toLowerCase()}…</p>}><Page /></Suspense>
      </main>
      <footer className="site-width site-footer">
        <span>Planning aid. Check official weather alerts and road restrictions before departure.</span>
        <span><a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://www.geonames.org/">GeoNames</a> · <a href="https://valhalla.github.io/valhalla/">Valhalla</a></span>
      </footer>
    </div>
  </div>;
}
