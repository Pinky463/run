// Turning numbers and dates into text. Metric units throughout.

/** Makes text from a file safe to put into HTML (a run name could contain "<script>"). */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** 8423 → "8.42" */
export const km = (metres: number) => (metres / 1000).toFixed(2);

/** 2770 → "46:10", 4202 → "1:10:02" */
export function duration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** 329 (seconds per km) → "5:29" */
export function pace(secondsPerKm: number): string {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Planned distance: 6 → "6", 6.5 → "6.5" */
export const formatPlanKm = (n: number) => String(Math.round(n * 10) / 10);

/** "Sat 5 Dec" */
export const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "December 2026" */
export const monthTitle = (year: number, month: number) =>
  new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
