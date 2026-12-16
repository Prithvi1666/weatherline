export const risks = {
  Low: '#269878',
  Moderate: '#c18b27',
  High: '#e48048',
  Severe: '#dc626d',
  'No Travel': '#a066af',
  Unknown: '#87919f',
};

export const routeColors = ['#416ec6', '#148567', '#7955aa'];
export const regions = {
  us: {
    label: 'United States', origin: 'Denver, CO', destination: 'Grand Junction, CO', interval: 25, intervals: [10, 25, 50],
    load: 36000, corridor: 'Colorado example corridor', image: '/images/field-route.webp',
    imageAlt: 'A truck on a mountain road beneath a weather front', bounds: [[24.4, -125], [49.5, -66.8]],
    units: { distance: 'mi', wind: 'mph', rain: 'in/hr', snow: 'in/hr', load: 'lb' },
  },
  in: {
    label: 'India', origin: 'Mumbai, Maharashtra', destination: 'Pune, Maharashtra', interval: 40, intervals: [15, 40, 80],
    load: 16000, corridor: 'Maharashtra example corridor', image: '/images/india-corridor.webp',
    imageAlt: 'An Indian freight truck on a wet highway in the Western Ghats', bounds: [[6.4, 68.1], [37.2, 97.5]],
    units: { distance: 'km', wind: 'km/h', rain: 'mm/hr', snow: 'mm/hr', load: 'kg' },
  },
};
const dates = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
const dt = new Intl.DateTimeFormat(undefined, dates);
const ist = new Intl.DateTimeFormat('en-IN', { ...dates, timeZone: 'Asia/Kolkata' });
const factors = { distance: 1.609344, wind: 1.609344, rain: 25.4, snow: 25.4, load: 0.45359237 };

export function formatDate(date, region = 'us') {
  return region === 'in' ? `${ist.format(new Date(date))} IST` : dt.format(new Date(date));
}

export function regionalValue(value, kind, region) {
  return region === 'in' ? value * factors[kind] : value;
}

export function canonicalValue(value, kind, region) {
  return region === 'in' ? Number(value) / factors[kind] : Number(value);
}

export function measure(value, kind, region, digits = 1) {
  return Number.isFinite(value) ? regionalValue(value, kind, region).toLocaleString(region === 'in' ? 'en-IN' : undefined, {
    maximumFractionDigits: digits,
  }) : '—';
}

export function withUnits(value, kind, region, digits) {
  return Number.isFinite(value) ? `${measure(value, kind, region, digits)} ${regions[region].units[kind]}` : '—';
}

export function tripLink(id, region) {
  return `/planner/?${new URLSearchParams({ trip: id, region })}`;
}

export function outlookLink(plan, route) {
  const filter = new URLSearchParams({ region: plan.region ?? 'us' });
  if (plan.id) filter.set('trip', plan.id);
  else { filter.set('interval', plan.interval); filter.set('load', plan.load); }
  if (route != null) filter.set('route', route);
  return `/outlook/?${filter}`;
}
export function duration(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function departureInput(instant, region) {
  const date = new Date(instant);
  const offset = region === 'in' ? 330 : -date.getTimezoneOffset();
  return new Date(date.getTime() + offset * 60_000).toISOString().slice(0, 16);
}

export function departureISO(value, region) {
  return new Date(region === 'in' ? `${value}+05:30` : value).toISOString();
}

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const csrf = document.cookie.split('; ').find((value) => value.startsWith('csrftoken='))?.split('=')[1];
  const response = await fetch(path, method !== 'GET' ? {
    method,
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRFToken': csrf } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  } : undefined);
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error || 'The planner could not connect. Try again in a moment.');
  }
  return result;
}
