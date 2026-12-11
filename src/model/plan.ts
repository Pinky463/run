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
  /** The workout itself (warm-up, intervals, tips), when imported from Zoned (2026-12-11). */
  workout?: PlanWorkout;
}

/** A workout's text, split into parts: "Warm-up", "Main set", "Cool-down", "Tips"… */
export interface PlanWorkout {
  /** What the session is about (a few short paragraphs). */
  about: string[];
  /** Each part with its lines, e.g. { title: 'Main set', items: ['2x(12x 30s fast / 30s easy) (Z5)'] }. */
  parts: { title: string; items: string[] }[];
}
