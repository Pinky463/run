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

/** One block of a workout, e.g. 3 minutes hard in zone 4, or 400 m hard. */
export interface WorkoutStep {
  /** Optional name ("Hill", "Strides"); without one the kind is shown ("Hard"). */
  name: string;
  /** How long, in seconds (0 when the block is a distance). */
  seconds: number;
  /** A distance instead, in metres (since 2026-12-11, for blocks you make yourself). */
  metres?: number;
  /** For a distance block from Zoned's library: Zoned's estimate of its time in seconds (used to fit a workout to a plan's time). */
  est?: number;
  /** Heart-rate zone 1–5, if wanted. */
  zone?: number;
  kind: 'warmup' | 'active' | 'rest' | 'cooldown';
}

/** Blocks done `count` times; `between` goes between the repeats, not after the last (Zoned writes those). */
export interface WorkoutRepeat {
  count: number;
  steps: WorkoutItem[];
  between: WorkoutItem[];
}

/** A block, or a repeat box (which can hold blocks and other repeat boxes). */
export type WorkoutItem = WorkoutStep | WorkoutRepeat;

/** A planned workout: its blocks and repeats, and where to read more about it. */
export interface PlanWorkout {
  items: WorkoutItem[];
  /** A page with the full explanation, e.g. https://zoned.run/workout/VMA-001 */
  link?: string;
  /** From Zoned's library (2026-12-19): what the workout is for, and its coaching tips, in English. */
  about?: string;
  tips?: string[];
  /** From a Zoned plan: the pace to run at, e.g. "Easy pace: 7:31 - 8:47/km" (2026-12-19). */
  pace?: string;
  /** Old shape (Zoned imports of 11 Dec 2026, before the builder): every step written out. Read by `workoutItems`. */
  steps?: WorkoutStep[];
}
