// Connecting planned runs and real runs. A run "belongs" to a plan when it
// happened on the same (local) day. This is worked out when needed, so
// deleting a run or a plan never leaves a broken link behind.

import type { PlannedRun } from '../model/plan';
import { isSwim, type Run } from '../model/run';
import { dayKey, startOfWeek } from './weeks';

/** When a run happened: its start time, or the import time for files without times. */
export const runDay = (run: Run) => dayKey(run.startTime ?? run.importedAt);

/**
 * The plan for a day: a plan that isn't skipped if there is one, otherwise any.
 * Runs and swims are separate: `swim` = true looks for a planned swim, otherwise a planned run.
 */
export function planForDay(plans: PlannedRun[], day: string, swim = false): PlannedRun | undefined {
  const sameDay = plans.filter((p) => p.date === day && isSwim(p) === swim);
  return sameDay.find((p) => !p.skipped) ?? sameDay[0];
}

/** Runs (and logged swims) on a day, in the order given. */
export const runsOnDay = (runs: Run[], day: string) => runs.filter((r) => runDay(r) === day);

/** Only the runs, without logged swims (for km totals, the chart and the bests). */
export const onlyRuns = (runs: Run[]) => runs.filter((r) => !isSwim(r));

/** Only the logged swims. */
export const onlySwims = (runs: Run[]) => runs.filter(isSwim);

/** Whether a plan was done: a run on its day for a planned run, a logged swim for a planned swim. */
export const isPlanDone = (runs: Run[], p: PlannedRun) => runsOnDay(runs, p.date).some((r) => isSwim(r) === isSwim(p));

/**
 * Gives a freshly imported run what was planned for that day (skipped plans don't count):
 * - the plan's type, unless the run already has a type;
 * - the plan's name, if the plan has one (2026-12-10). It wins over a name in the file,
 *   because the user typed it for this run; renaming the run afterwards is kept as usual.
 * Returns the same object when nothing changes.
 */
export function applyPlan(run: Run, plans: PlannedRun[]): Run {
  const plan = planForDay(plans, runDay(run));
  if (!plan || plan.skipped) return run;
  const type = run.type ?? plan.type;
  const name = plan.name?.trim() || run.name;
  return type === run.type && name === run.name ? run : { ...run, type, name };
}

/**
 * Plans grouped per week (Monday first), in date order, with planned running km and minutes,
 * and the number of planned swims (skipped plans don't count; swims never add to the km).
 */
export function plansByWeek(plans: PlannedRun[]): { start: Date; plans: PlannedRun[]; km: number; minutes: number; swims: number }[] {
  const weeks: { start: Date; plans: PlannedRun[]; km: number; minutes: number; swims: number }[] = [];
  for (const p of [...plans].sort((a, b) => a.date.localeCompare(b.date))) {
    const start = startOfWeek(new Date(p.date + 'T12:00'));
    let week = weeks[weeks.length - 1];
    if (!week || week.start.getTime() !== start.getTime()) weeks.push((week = { start, plans: [], km: 0, minutes: 0, swims: 0 }));
    week.plans.push(p);
    if (p.skipped) continue;
    if (isSwim(p)) week.swims++;
    else {
      week.km += p.distance;
      week.minutes += p.minutes ?? 0;
    }
  }
  return weeks;
}

/**
 * The plans to save when moving plan `id` to `date`. If another plan of the same
 * kind (run or swim) is already on that day, the two swap days. Returns [] when nothing changes.
 */
export function movePlan(plans: PlannedRun[], id: string, date: string): PlannedRun[] {
  const plan = plans.find((p) => p.id === id);
  if (!plan || plan.date === date) return [];
  const moved: PlannedRun = { ...plan, date, skipped: false };
  const other = plans.find((p) => p.date === date && p.id !== id && isSwim(p) === isSwim(plan));
  return other ? [moved, { ...other, date: plan.date, skipped: false }] : [moved];
}
