// Reads a workout exported from Zoned (zoned.run → a workout → Export → Calendar)
// and turns it into a planned activity, with the workout text (warm-up, intervals, tips).
//
// The file is a calendar file (.ics), written by Zoned's src/lib/export/ics.ts
// (open source, github.com/alarboulletmarin/zoned). One event looks like:
//   SUMMARY:[Zoned] Classic 30/30
//   DTSTART:20261214T063000Z          (the day and time picked in Zoned)
//   DURATION:PT45M
//   CATEGORIES:Running,Workout,vma_intervals
//   DESCRIPTION:VO2max session…\n\n=== WARMUP ===\n- Progressive jog\n…\n=== TIPS ===\n- …
// Long lines are folded (continued on the next line after a space or tab) and
// commas, semicolons and newlines are escaped (\, \; \n), as calendar files do.
// A file with several events (Zoned's whole-plan calendar) gives several plans.

import type { PlannedRun, PlanWorkout } from '../model/plan';
import type { RunType } from '../model/run';
import { dayKey } from '../analysis/weeks';

/** Zoned's workout categories and session types → our types. Others (mixed, trail…) get no type. */
const TYPE_FOR: Record<string, RunType> = {
  recovery: 'Easy',
  endurance: 'Easy',
  long_run: 'Long',
  tempo: 'Tempo',
  threshold: 'Tempo',
  race_pace: 'Tempo',
  race_specific: 'Tempo',
  vma_intervals: 'Intervals',
  vo2max: 'Intervals',
  speed: 'Intervals',
  hills: 'Intervals',
  fartlek: 'Intervals',
  swimming: 'Swim',
};

export class ZonedError extends Error {}

/** The events of a calendar file, each as a map of property name → { params, value }. */
function readEvents(text: string): Map<string, { params: string; value: string }>[] {
  // Unfold: a line starting with a space or tab continues the previous line.
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events: Map<string, { params: string; value: string }>[] = [];
  let current: Map<string, { params: string; value: string }> | undefined;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') current = new Map();
    else if (line === 'END:VEVENT' && current) {
      events.push(current);
      current = undefined;
    } else if (current) {
      // "NAME;PARAM=x:value" — the value starts after the first colon.
      const m = /^([A-Z-]+)([^:]*):(.*)$/.exec(line);
      if (m) current.set(m[1], { params: m[2], value: m[3] });
    }
  }
  return events;
}

/** Calendar text escapes: \n = new line, \, \; \\ = the character itself. */
const unescape = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

/** The local day of a DTSTART: "20261214T063000Z" (UTC time), "20261214T073000" (local) or "20261214" (all day). */
function eventDay(value: string): string | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value.trim());
  if (!m) return undefined;
  const [, y, mo, d, h = '0', mi = '0', se = '0', z] = m;
  const date = z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +se)) : new Date(+y, +mo - 1, +d, +h, +mi, +se);
  return dayKey(date);
}

/** Minutes from a DURATION like "PT45M", "PT1H5M" or "PT1H". */
function durationMinutes(value: string | undefined): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(value ?? '');
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0);
}

/** "WARMUP" → "Warm-up", "MAIN SET" → "Main set", "Retour au calme" stays. */
function partTitle(raw: string): string {
  const known: Record<string, string> = { warmup: 'Warm-up', 'warm-up': 'Warm-up', cooldown: 'Cool-down', 'cool-down': 'Cool-down' };
  const lower = raw.toLowerCase();
  if (known[lower]) return known[lower];
  return raw === raw.toUpperCase() ? lower.charAt(0).toUpperCase() + lower.slice(1) : raw;
}

/**
 * Splits Zoned's description into "about" paragraphs and parts.
 * Parts start at a line like "=== MAIN SET ===" or "--- Main set ---"; their lines start with "- " or "• ".
 * Plan bookkeeping lines (Week: W3, Day: Tuesday, Duration: 50 min, Key session) are left out.
 */
export function workoutFromDescription(text: string): PlanWorkout | undefined {
  const workout: PlanWorkout = { about: [], parts: [] };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const head = /^(?:={3}|-{3})\s*(.+?)\s*(?:={3}|-{3})$/.exec(line);
    if (head) workout.parts.push({ title: partTitle(head[1]), items: [] });
    else if (workout.parts.length) workout.parts[workout.parts.length - 1].items.push(line.replace(/^[-•]\s*/, ''));
    else if (!/^(Week|Day|Duration|Semaine|Jour|Durée)\s*:|^(Key session|Séance clé)$/i.test(line)) workout.about.push(line);
  }
  workout.parts = workout.parts.filter((p) => p.items.length);
  return workout.about.length || workout.parts.length ? workout : undefined;
}

/**
 * Turns the text of a Zoned calendar file into planned activities (usually one).
 * Days that already have a plan are fine: the session is added anyway.
 */
export function plansFromZoned(text: string, newId: () => string): PlannedRun[] {
  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new ZonedError('This is not a Zoned workout. In Zoned, open the workout, tap Export and choose Calendar, then pick that file here.');
  }
  const plans: PlannedRun[] = [];
  for (const ev of readEvents(text)) {
    const date = eventDay(ev.get('DTSTART')?.value ?? '');
    if (!date) continue;
    const categories = unescape(ev.get('CATEGORIES')?.value ?? '').split(',').map((c) => c.trim());
    if (categories.includes('Strength') || categories.includes('Cycling')) continue; // not a run or swim
    // The title: "[Zoned] Classic 30/30", or in a plan calendar "Classic 30/30 - 45min [Z5]".
    const summary = unescape(ev.get('SUMMARY')?.value ?? '');
    const name = summary.replace(/^\[Zoned\]\s*/, '').replace(/\s*\[[^\]]*\]$/, '').replace(/\s+-\s+\d+\s*min$/, '').trim();
    // The time: DURATION, or end − start, or "- 45min" in the title.
    let minutes = durationMinutes(ev.get('DURATION')?.value);
    const end = ev.get('DTEND')?.value, start = ev.get('DTSTART')?.value;
    if (!minutes && end && start && start.includes('T')) {
      const ms = (v: string) => Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(9, 11), +v.slice(11, 13));
      minutes = Math.round((ms(end) - ms(start)) / 60000);
    }
    if (!minutes) minutes = Number(/-\s*(\d+)\s*min/.exec(summary)?.[1] ?? 0);
    const type = categories.includes('Race')
      ? 'Event'
      : categories.includes('Swimming')
        ? 'Swim'
        : categories.map((c) => TYPE_FOR[c]).find(Boolean);
    plans.push({
      id: newId(),
      date,
      distance: 0,
      minutes: minutes > 0 ? minutes : 60, // planned by time; Zoned gives no distance (60 min if it gives no time either)
      name: name || undefined,
      type,
      workout: workoutFromDescription(unescape(ev.get('DESCRIPTION')?.value ?? '')),
    });
  }
  if (!plans.length) throw new ZonedError('No run or swim found in this file.');
  return plans.sort((a, b) => a.date.localeCompare(b.date));
}
