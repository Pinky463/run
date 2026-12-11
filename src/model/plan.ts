// A run you plan to do.

import type { RunType } from './run';

export interface PlannedRun {
  id: string;
  /** The day, as "2026-12-06" (local date, no time). */
  date: string;
  /** Planned distance in kilometres (0 when the run is planned by time). */
  distance: number;
  /** Planned by time instead: minutes of running (since 2026-12-09). */
  minutes?: number;
  /** Optional name, e.g. "Park loop"; otherwise the ticket shows the date. */
  name?: string;
  type?: RunType;
  /** Set when you tap "Skip" for that day. */
  skipped?: boolean;
  /** The workout itself (warm-up, intervals with times and zones), when imported from Zoned (2026-12-11). */
  workout?: PlanWorkout;
}

/** One step of a workout, e.g. 30 seconds fast in zone 5. Repeats are written out one by one. */
export interface WorkoutStep {
  name: string;
  seconds: number;
  /** Heart-rate zone 1–5, if the workout gives one. */
  zone?: number;
  kind: 'warmup' | 'active' | 'rest' | 'cooldown';
}

/** A planned workout: its steps, and where to read more about it. */
export interface PlanWorkout {
  steps: WorkoutStep[];
  /** A page with the full explanation, e.g. https://zoned.run/workout/VMA-001 */
  link?: string;
}
