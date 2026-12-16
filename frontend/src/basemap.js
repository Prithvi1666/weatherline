import L from 'leaflet';

const STYLE = 'https://tiles.openfreemap.org/styles/positron';

async function localGeography(view, isActive) {
  const [{ feature, mesh }, { default: world }, { default: usa }] = await Promise.all([
    import('topojson-client'),
    import('world-atlas/countries-110m.json'),
    import('us-atlas/states-10m.json'),
  ]);
  if (!isActive()) return;
  L.geoJSON(feature(world, world.objects.land), {
    pane: 'local-basemap', interactive: false,
    style: { color: '#a6bcb1', weight: 1, fillColor: '#e6eee8', fillOpacity: .9 },
  }).addTo(view);
  L.geoJSON(mesh(usa, usa.objects.states, (a, b) => a !== b), {
    pane: 'local-basemap', interactive: false,
    style: { color: '#90aa9d', weight: 1, dashArray: '3 4', opacity: .75 },
  }).addTo(view);
}

export function mountBasemap(view, setStatus) {
  let active = true;
  let vector;
  let ready = false;
  let fallbackLoaded = false;
  let timer;
  const pane = view.createPane('local-basemap');
  pane.style.zIndex = '180';
  pane.style.pointerEvents = 'none';

  function fallback(force = false) {
    if (!active || (ready && !force) || fallbackLoaded) return;
    fallbackLoaded = true;
    clearTimeout(timer);
    if (vector) view.removeLayer(vector);
    setStatus('fallback');
    localGeography(view, () => active).catch(() => {
      // The route and risk overlays can still render on the map grid.
    });
  }

  async function start() {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) {
      fallback();
      return;
    }
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    try {
      const { maplibreGL } = await import('@maplibre/maplibre-gl-leaflet');
      if (!active || fallbackLoaded) return;
      vector = maplibreGL({ style: STYLE, interactive: false });
      const removeVector = vector.onRemove;
      vector.onRemove = function (map) {
        // Leaflet can register the layer before MapLibre finishes creating its WebGL context.
        if (this.getMaplibreMap()) removeVector.call(this, map);
        else this.getContainer()?.remove();
      };
      vector.addTo(view);
      const gl = vector.getMaplibreMap();
      gl.getCanvas().style.opacity = '0';
      gl.once('load', () => {
        if (!active || fallbackLoaded) return;
        ready = true;
        clearTimeout(timer);
        gl.getCanvas().style.opacity = '1';
        setStatus('ready');
      });
      gl.on('error', (event) => {
        if ([401, 403].includes(event.error?.status)) fallback(true);
      });
    } catch {
      fallback();
    }
  }

  timer = setTimeout(fallback, 10000);
  start();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
