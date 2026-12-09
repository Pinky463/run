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

/** Hours and minutes for longer totals: 6300 → "1:45", 2700 → "0:45" */
export function hoursMinutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** 329 (seconds per km) → "5:29" */
export function pace(secondsPerKm: number): string {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Planned distance: 6 → "6", 6.5 → "6.5" */
export const formatPlanKm = (n: number) => String(Math.round(n * 10) / 10);

/** What a plan asks for, split for a ticket stub: "8" + "km", or "45" + "min" when planned by time. */
export const planAmount = (p: { distance: number; minutes?: number }) =>
  p.minutes ? { num: String(p.minutes), unit: 'min' } : { num: formatPlanKm(p.distance), unit: 'km' };

/** The same as one text: "8 km" or "45 min". */
export const planAmountText = (p: { distance: number; minutes?: number }) => {
  const a = planAmount(p);
  return `${a.num} ${a.unit}`;
};

/** A planned total: "13 km", "45 min" or "13 km + 45 min" (plans by time can't be added to km). */
export function formatPlanTotal(km: number, minutes: number): string {
  if (minutes && !km) return `${minutes} min`;
  return minutes ? `${formatPlanKm(km)} km + ${minutes} min` : `${formatPlanKm(km)} km`;
}

/** "Sat 5 Dec" */
export const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "December 2026" */
export const monthTitle = (year: number, month: number) =>
  new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** "This week", "Next week", "Last week", or "15–21 Dec" (or "29 Dec – 4 Jan"). */
export function weekLabel(monday: Date, thisMonday: number | Date): string {
  const weeksAway = Math.round((monday.getTime() - new Date(thisMonday).getTime()) / (7 * 24 * 3600 * 1000));
  if (weeksAway === 0) return 'This week';
  if (weeksAway === 1) return 'Next week';
  if (weeksAway === -1) return 'Last week';
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' });
  return monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()}–${sunday.getDate()} ${month(sunday)}`
    : `${monday.getDate()} ${month(monday)} – ${sunday.getDate()} ${month(sunday)}`;
}
