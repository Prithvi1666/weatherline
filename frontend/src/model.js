export const risks = {
  Low: '#269878',
  Moderate: '#c18b27',
  High: '#e48048',
  Severe: '#dc626d',
  'No Travel': '#a066af',
  Unknown: '#87919f',
};

export const routeColors = ['#416ec6', '#148567', '#7955aa'];
const dt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export const formatDate = (date) => dt.format(new Date(date));
export const miles = (value) => number.format(value);
export function outlookLink(plan, route) {
  const filter = new URLSearchParams();
  if (plan.id) filter.set('trip', plan.id);
  else { filter.set('interval', plan.interval); filter.set('load', plan.load); }
  if (route != null) filter.set('route', route);
  return `/outlook/?${filter}`;
}
export function duration(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function localDeparture() {
  const date = new Date(Date.now() + 30 * 60 * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16);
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
