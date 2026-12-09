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
}
