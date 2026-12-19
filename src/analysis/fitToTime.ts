// Fits a Zoned workout to the time a plan gives it, the way Zoned does it itself.
//
// A Zoned plan doesn't change a workout's blocks: per session it only writes a total time
// (`estimatedDurationMin`), from that week's volume. The library's workout keeps its own times
// (a long run of 90 min). Zoned then fits the workout to the plan's time; this is a port of its
// rule (github.com/alarboulletmarin/zoned, src/lib/planSessionWorkout.ts, MIT licence):
//   - the steady blocks of the main part (not the repeats) take the difference, never below half
//     their time;
//   - then the warm-up and cool-down, between half and one and a half times theirs;
//   - a rep is never made shorter; the number of reps changes instead, and only when the rest
//     can't make up the difference;
//   - times are rounded to whole minutes ("a block isn't read to the second").
// Blocks given as a distance (400 m) keep their distance; Zoned's time estimate (`est`) counts
// for the total.

import type { WorkoutItem, WorkoutRepeat, WorkoutStep } from '../model/plan';
import { flatSteps, isRepeat } from './workout';

const FLOOR = 0.5;
const CEILING = 1.5;

/** A block's time for the total: its own, Zoned's estimate for a distance, or a guess at 6 min/km. */
const timeOf = (s: WorkoutStep) => s.seconds || s.est || (s.metres ?? 0) * 0.36;
const total = (items: WorkoutItem[]) => flatSteps(items).reduce((sum, s) => sum + timeOf(s), 0);

/** A name that starts with a time ("50-65min freely…") would be wrong after resizing: that part goes. */
const LEADING_TIME = /^\s*\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*(?:min|mn|h|')(?:\s+|\s*[,:]\s*)(?:of\s+)?/i;
function relabel(name: string): string {
  const rest = name.replace(LEADING_TIME, '');
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : name;
}

/** The repeat that holds the count of reps: in "2 sets of (12 × …)" the inner one, else itself. */
function inner(r: WorkoutRepeat): WorkoutRepeat {
  const only = r.steps.length === 1 ? r.steps[0] : undefined;
  return only && isRepeat(only) ? only : r;
}

/** A repeat of the main part (not strides in the warm-up). */
const isMain = (r: WorkoutRepeat) => !['warmup', 'cooldown'].includes(flatSteps(r.steps)[0]?.kind ?? '');

function withCount(r: WorkoutRepeat, count: number): WorkoutRepeat {
  const i = inner(r);
  return i === r ? { ...r, count } : { ...r, steps: [{ ...i, count }] };
}

/** The workout's blocks, fitted to `minutes` in total. Unchanged when it's already within a minute. */
export function fitToTime(items: WorkoutItem[], minutes: number): WorkoutItem[] {
  const target = Math.round(minutes) * 60;
  if (!(target > 0) || total(items) <= 0) return items;
  let steps = items;
  if (Math.abs(total(steps) - target) < 60) return items;

  // The steady blocks at the top level (not inside a repeat, not a distance): they stretch.
  const flex = steps.flatMap((s, index) =>
    !isRepeat(s) && !s.metres && s.seconds > 0 ? [{ index, base: s.seconds, main: s.kind !== 'warmup' && s.kind !== 'cooldown' }] : [],
  );
  const flexTotal = flex.reduce((sum, f) => sum + f.base, 0);
  const least = flexTotal * FLOOR;
  const most = flex.some((f) => f.main) ? Infinity : flexTotal * CEILING;

  // The number of reps only changes when the steady blocks can't follow.
  for (let guard = 0; guard < 200; guard++) {
    const room = target - (total(steps) - flexTotal);
    const direction = room < least ? -1 : room > most ? 1 : 0;
    if (direction === 0) break;
    const candidates = steps.flatMap((s, index) =>
      isRepeat(s) && isMain(s) && inner(s).count + direction >= 1 ? [{ s, index, count: inner(s).count }] : [],
    );
    if (!candidates.length) break;
    const pick = candidates.reduce((a, b) => (b.count > a.count ? b : a));
    const before = steps;
    const beforeTotal = total(steps);
    steps = steps.map((s, i) => (i === pick.index ? withCount(pick.s, pick.count + direction) : s));
    // One more round would overshoot more than it fills: stop.
    const gap = (t: number) => Math.abs(target - t);
    if (flexTotal === 0 && gap(total(steps)) >= gap(beforeTotal)) {
      steps = before;
      break;
    }
  }

  if (flex.length) {
    const size = new Map(flex.map((f) => [f, f.base]));
    let rest = target - total(steps);
    const spread = (group: typeof flex, low: number, high: number) => {
      const sum = group.reduce((n, f) => n + f.base, 0);
      if (sum === 0 || rest === 0) return;
      const ratio = Math.min(high, Math.max(low, (sum + rest) / sum));
      for (const f of group) {
        const next = Math.max(60, Math.round((f.base * ratio) / 60) * 60); // whole minutes
        const value = f.base < 60 ? f.base : next;
        size.set(f, value);
        rest -= value - f.base;
      }
    };
    const main = flex.filter((f) => f.main);
    spread(main, FLOOR, Infinity);
    // Less than a minute per block left: rounding; the longest block takes it below.
    if (Math.abs(rest) >= 60 * Math.max(1, main.length)) spread(flex.filter((f) => !f.main), FLOOR, CEILING);
    // (Unlike Zoned, only whole minutes are handed out here, so no block ends up as "11:20";
    // the total may then be up to half a minute off.)
    rest = Math.round(rest / 60) * 60;
    for (const f of [...flex].sort((a, b) => Number(b.main) - Number(a.main) || b.base - a.base)) {
      if (rest === 0) break;
      const value = size.get(f)!;
      const next = Math.max(Math.min(60, f.base), value + rest);
      size.set(f, next);
      rest -= next - value;
    }
    steps = steps.map((s, i) => {
      const f = flex.find((x) => x.index === i);
      if (!f || isRepeat(s)) return s;
      const seconds = size.get(f)!;
      return seconds === s.seconds ? s : { ...s, seconds, name: relabel(s.name) };
    });
  }
  return steps;
}
