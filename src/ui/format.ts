// Turning numbers and dates into text. Metric units throughout.

import type { Run } from '../model/run';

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

/**
 * Reads a typed time: "49:12" (min:sec), "1:02:03" (h:min:sec) or "45" (minutes).
 * Returns seconds, or undefined if it can't be read.
 */
export function parseDuration(text: string): number | undefined {
  const parts = text.trim().replace(/[.,]/g, ':').split(':');
  if (parts.some((p) => !/^\d+$/.test(p)) || parts.length > 3) return undefined;
  const n = parts.map(Number);
  if (n.length === 1) return n[0] > 0 ? n[0] * 60 : undefined;
  if (n.slice(1).some((x) => x > 59)) return undefined;
  const secs = n.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2];
  return secs > 0 ? secs : undefined;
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

/** Minutes as the user likes to read them (2026-12-19): 45 → "45 min", 60 → "1h", 90 → "1h 30". */
export const minutesText = (m: number) =>
  m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}` : `${m / 60}h`;

/** Planned minutes, split for a ticket stub: "45" + "min", "1" + "h", or "1h 30" with no unit under it. */
export const planMinutes = (m: number) =>
  m < 60 ? { num: String(m), unit: 'min' } : m % 60 ? { num: minutesText(m), unit: '' } : { num: String(m / 60), unit: 'h' };

/** Planned minutes as one text: "45 min", "1h", "1h 30". */
export const planMinutesText = minutesText;

/** What a plan asks for, split for a ticket stub: "8" + "km", or "45" + "min" / "1" + "h" when planned by time. */
export const planAmount = (p: { distance: number; minutes?: number }) =>
  p.minutes ? planMinutes(p.minutes) : { num: formatPlanKm(p.distance), unit: 'km' };

/** The same as one text: "8 km" or "45 min". */
export const planAmountText = (p: { distance: number; minutes?: number }) =>
  p.minutes ? minutesText(p.minutes) : `${formatPlanKm(p.distance)} km`;

/** A planned total: "13 km", "45 min" or "13 km + 45 min" (plans by time can't be added to km). */
export function formatPlanTotal(km: number, minutes: number): string {
  if (minutes && !km) return planMinutesText(minutes);
  return minutes ? `${formatPlanKm(km)} km + ${planMinutesText(minutes)}` : `${formatPlanKm(km)} km`;
}

/** A planned total with swims counted apart: "13 km · 2 swims", "2 swims", "13 km + 45 min". */
export function formatPlanTotalWithSwims(km: number, minutes: number, swims: number): string {
  const run = km || minutes ? formatPlanTotal(km, minutes) : '';
  return [run, swims ? swimCount(swims) : ''].filter(Boolean).join(' · ') || formatPlanTotal(0, 0);
}

/** "1 swim", "3 swims" */
export const swimCount = (n: number) => `${n} swim${n === 1 ? '' : 's'}`;

/**
 * The main number of a logged swim, split like a ticket stub: "60" + "min",
 * or "1500" + "m" when only the distance was logged.
 */
export function swimAmount(r: Run): { num: string; unit: string } {
  if (r.stats.duration) return { num: String(Math.round(r.stats.duration / 60)), unit: 'min' };
  return { num: String(Math.round(r.stats.distance)), unit: 'm' };
}

/** The rest of a swim's facts: "1500 m · 2:04/100 m" (only what was logged). */
export function swimFacts(r: Run, withMinutes = false): string {
  const { distance, duration: secs } = r.stats;
  const parts = [
    withMinutes && secs ? `${Math.round(secs / 60)} min` : '',
    distance > 0 && (secs || withMinutes) ? `${Math.round(distance)} m` : '',
    distance > 0 && secs ? `${pace((secs / distance) * 100)}/100 m` : '',
  ];
  return parts.filter(Boolean).join(' · ');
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
