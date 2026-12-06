// Calendar helpers. All of these use the phone's local time, so a run at
// 00:30 on Sunday counts for Sunday, not for Saturday in UTC.

/** "2026-12-05" for a moment in local time. */
export function dayKey(ms: number | Date): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday 00:00 (local time) of the week containing `ms`. */
export function startOfWeek(ms: number | Date): Date {
  const d = new Date(ms);
  const mondayOffset = (d.getDay() + 6) % 7; // Monday = 0 … Sunday = 6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset);
}

/** The days to show for a month, in whole weeks from Monday to Sunday (so it may include days of the months around it). */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const lead = (first.getDay() + 6) % 7;
  const trail = 6 - ((last.getDay() + 6) % 7);
  const days: Date[] = [];
  for (let i = -lead; i < last.getDate() + trail; i++) days.push(new Date(year, month, 1 + i));
  return days;
}

/** The 7 days (Monday–Sunday) of the week containing `ms`. */
export function weekDays(ms: number | Date): Date[] {
  const monday = startOfWeek(ms);
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

/** Kilometres per week for the last `count` weeks (oldest first), the current week included. */
export function weeklyKm(runs: { date: number; distance: number }[], now: number, count = 8): { start: Date; km: number }[] {
  const thisWeek = startOfWeek(now);
  const weeks = Array.from({ length: count }, (_, i) => {
    const start = new Date(thisWeek.getFullYear(), thisWeek.getMonth(), thisWeek.getDate() - 7 * (count - 1 - i));
    return { start, km: 0 };
  });
  for (const r of runs) {
    const start = startOfWeek(r.date).getTime();
    const week = weeks.find((w) => w.start.getTime() === start);
    if (week) week.km += r.distance / 1000;
  }
  return weeks;
}
