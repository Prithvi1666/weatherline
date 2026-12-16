import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Crosshair, Globe2, Minus, Plus } from 'lucide-react';
import { mountBasemap } from './basemap.js';
import { duration, formatDate, regions, risks, routeColors, withUnits } from './model.js';

const intensity = { Low: .24, Moderate: .39, High: .56, Severe: .76, 'No Travel': 1 };

function popup(heading, lines) {
  const box = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = heading;
  box.append(title);
  for (const line of lines) {
    const row = document.createElement('div');
    row.textContent = line;
    box.append(row);
  }
  return box;
}

function checkpointPopup(checkpoint, route, region) {
  return popup(`Route ${route.id} · ${withUnits(checkpoint.mile, 'distance', region)}`, [
    formatDate(checkpoint.eta, region), checkpoint.risk,
    `Wind ${withUnits(checkpoint.wind, 'wind', region)}`,
    `Rain ${withUnits(checkpoint.rain, 'rain', region, 2)} · Snow ${withUnits(checkpoint.snow, 'snow', region, 2)}`,
  ]);
}

function mapPoint([lat, lon], anchor) {
  return [lat, anchor + ((lon - anchor + 540) % 360) - 180];
}

function endpoint(map, place, type) {
  const marker = L.marker([place.lat, place.lon], {
    icon: L.divIcon({ className: `endpoint ${type}`, html: type === 'origin' ? 'A' : 'B', iconSize: [24, 24] }),
    title: `${type === 'origin' ? 'Origin' : 'Destination'} · ${place.name}`,
    alt: place.name,
    zIndexOffset: 1000,
  }).addTo(map);
  const label = document.createElement('span');
  label.textContent = place.name.split(',')[0];
  marker.bindTooltip(label, { direction: 'top', offset: [0, -13], permanent: true, className: 'endpoint-label' });
  return marker;
}

export function RouteMap({ plan, selected, onSelect, heat, hour, region }) {
  const element = useRef(null);
  const map = useRef(null);
  const bounds = useRef(null);
  const lines = useRef([]);
  const checkpoints = useRef([]);
  const heatmap = useRef(null);
  const [basemap, setBasemap] = useState('loading');
  const [countryOverview, setCountryOverview] = useState(region === 'in');
  const country = regions[region];

  function fit() {
    if (bounds.current?.isValid()) map.current?.fitBounds(bounds.current, { padding: [43, 42], maxZoom: 12, animate: false });
  }

  function fitCountry() {
    map.current?.fitBounds(country.bounds, { padding: [12, 12], animate: false });
  }

  useEffect(() => {
    const view = L.map(element.current, {
      zoomControl: false, zoomAnimation: false, scrollWheelZoom: false, preferCanvas: true,
      zoomSnap: .5, minZoom: 2, maxZoom: 19,
    }).fitBounds(country.bounds, { padding: [12, 12], animate: false });
    view.createPane('forecast').style.zIndex = '350';
    view.getPane('forecast').style.pointerEvents = 'none';
    const stopBasemap = mountBasemap(view, setBasemap);
    const observer = new ResizeObserver(() => view.invalidateSize({ pan: false }));
    observer.observe(element.current);
    map.current = view;
    const updateScale = () => setCountryOverview(region === 'in' && view.getZoom() < 6);
    view.on('zoomend', updateScale);
    updateScale();
    return () => {
      observer.disconnect();
      view.off('zoomend', updateScale);
      stopBasemap();
      view.remove();
      map.current = null;
    };
  }, [country, region]);

  useEffect(() => {
    if (!plan) return;
    const view = map.current;
    const layer = L.layerGroup().addTo(view);
    const plot = (point) => mapPoint(point, plan.origin.lon);
    bounds.current = L.latLngBounds(plan.routes.flatMap((route) => route.geometry.map(plot)));
    lines.current = plan.routes.map((route) => L.polyline(route.geometry.map(plot), {
      color: routeColors[route.id - 1], weight: 5, opacity: .9, lineCap: 'round', lineJoin: 'round',
    }).addTo(layer).bindPopup(() => popup(`Route ${route.id} · ${route.label}`, [
      `${withUnits(route.distance, 'distance', region)} · ${duration(route.duration)} · ${route.peak} peak risk`,
      `Arrive ${formatDate(route.arrival, region)}`,
    ])).on('click', () => onSelect(route.id)));
    checkpoints.current = plan.routes.map((route) => L.layerGroup(route.checkpoints.map((checkpoint) => {
      const marker = L.circleMarker(plot(checkpoint.point), {
        radius: 4, color: '#f4fff9', weight: 1.6, fillColor: risks[checkpoint.risk], fillOpacity: 1,
      });
      return marker.bindPopup(() => checkpointPopup(checkpoint, route, region)).on('click', () => onSelect(route.id));
    })).addTo(layer));
    const [, destinationLon] = plot([plan.destination.lat, plan.destination.lon]);
    const ends = [endpoint(view, plan.origin, 'origin'),
      endpoint(view, { ...plan.destination, lon: destinationLon }, 'destination')];
    if (region !== 'in' || plan.id || plan.mode === 'live') fit();
    return () => {
      layer.remove();
      ends.forEach((marker) => marker.remove());
      bounds.current = null;
    };
  }, [plan, onSelect, region]);

  useEffect(() => {
    lines.current.forEach((line, index) => line.setStyle({
      weight: index + 1 === selected ? 6 : 4,
      opacity: index + 1 === selected ? 1 : .72,
    }));
    lines.current[selected - 1]?.bringToFront();
    checkpoints.current[selected - 1]?.eachLayer((marker) => marker.bringToFront());
  }, [plan, selected]);

  useEffect(() => {
    if (!heat || !plan) return;
    const layer = L.heatLayer([], {
      pane: 'forecast', radius: 32, blur: 25, minOpacity: .13, maxZoom: 9, max: 1,
      gradient: { .2: '#31af98', .4: '#e7b24f', .57: '#fb8b48', .77: '#e65274', 1: '#ab57b7' },
    });
    const removeHeat = layer.onRemove;
    layer.onRemove = function (view) {
      // Leaflet.heat may have queued a redraw against the old map when the region changes.
      L.Util.cancelAnimFrame(this._frame);
      this._frame = null;
      removeHeat.call(this, view);
    };
    layer.addTo(map.current);
    heatmap.current = layer;
    return () => {
      layer.remove();
      heatmap.current = null;
    };
  }, [plan, heat]);

  useEffect(() => {
    heatmap.current?.setLatLngs(plan.corridor.flatMap(({ point, risks: hourly }) => {
      const strength = intensity[hourly[hour]];
      return strength ? [[...mapPoint(point, plan.origin.lon), strength]] : [];
    }));
  }, [plan, heat, hour]);

  return <div className={`map-frame ${region === 'in' ? 'india-map' : ''} ${countryOverview ? 'country-scale' : ''}`}>
    <div className="map-canvas" ref={element} aria-label={`${country.label} map showing truck routes and weather checkpoints`} />
    {basemap === 'fallback' && <span role="status" className="map-state">Street map unavailable · Route overlays active</span>}
    {countryOverview && plan && <button type="button" className="secondary country-fit" onClick={fit}><Crosshair size={15} /> Fit trip routes</button>}
    <div className="map-controls">
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => map.current.zoomIn()}><Plus size={17} /></button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => map.current.zoomOut()}><Minus size={17} /></button>
      <button type="button" aria-label="Fit routes on map" title="Fit routes on map" onClick={fit}><Crosshair size={16} /></button>
      <button type="button" aria-label={`Show ${country.label} map`} title={`Show ${country.label} map`} onClick={fitCountry}><Globe2 size={16} /></button>
    </div>
  </div>;
}
