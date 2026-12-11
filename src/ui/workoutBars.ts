// The small bars of a workout on a ticket (canvas row "Interval workouts", option B, 2026-12-11):
// one bar per block, width = time, height = zone. Hard blocks in the run's colour, easy ones
// lighter, warm-up and cool-down grey. Repeats are drawn out.

import type { WorkoutItem } from '../model/plan';
import { drawSeconds, flatSteps } from '../analysis/workout';

/** Bar height per zone, in % (no zone = 55%). */
const ZONE_H = [55, 30, 45, 62, 82, 100];

/** `color` = the hard blocks' colour (a type colour, or "currentColor" on a coloured card). */
export function workoutBarsHtml(items: WorkoutItem[], color: string): string {
  const steps = flatSteps(items);
  if (!steps.length) return '';
  const bars = steps
    .map((s) => `<span class="k-${s.kind}" style="flex: ${drawSeconds(s).toFixed(0)}; height: ${ZONE_H[s.zone ?? 0]}%"></span>`)
    .join('');
  return `<span class="wk-bars" style="--bar: ${color}" aria-hidden="true">${bars}</span>`;
}
