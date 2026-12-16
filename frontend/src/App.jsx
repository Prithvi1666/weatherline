import { lazy, Suspense, useEffect } from 'react';
import { Archive, CloudSun, LayoutDashboard, Route } from 'lucide-react';
import { Overview, TripArchive } from './Dispatch.jsx';

const Planner = lazy(() => import('./Planner.jsx'));
const pages = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/planner/', label: 'Planner', icon: Route },
  { path: '/trips/', label: 'Trip archive', icon: Archive },
];

export function App() {
  const path = window.location.pathname;
  const page = pages.find((item) => item.path === path) ?? pages[0];

  useEffect(() => { document.title = `${page.label} · Weatherline`; }, [page.label]);

  return <div className="app-shell">
    <a className="skip-link" href="#content">Skip to content</a>
    <aside className="rail">
      <a className="brand" href="/" aria-label="Weatherline overview">
        <span className="brand-icon"><CloudSun size={22} strokeWidth={1.7} /></span>Weatherline
      </a>
      <nav aria-label="Main navigation">
        {pages.map(({ path: href, label, icon: Icon }) => <a key={href} href={href} aria-current={page.path === href ? 'page' : undefined}>
          <Icon size={17} strokeWidth={1.65} aria-hidden="true" /><span>{label}</span>
        </a>)}
      </nav>
    </aside>
    <div className="page-body">
      <main id="content" className="site-width">
        {page.path === '/planner/' ? <Suspense fallback={<p className="page-loading" role="status">Opening the route planner…</p>}><Planner /></Suspense>
          : page.path === '/trips/' ? <TripArchive /> : <Overview />}
      </main>
      <footer className="site-width site-footer">
        <span>Planning aid. Check official weather alerts and road restrictions before departure.</span>
        <span><a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://www.geonames.org/">GeoNames</a> · <a href="https://valhalla.github.io/valhalla/">Valhalla</a></span>
      </footer>
    </div>
  </div>;
}
