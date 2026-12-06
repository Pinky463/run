// A run you plan to do.

import type { RunType } from './run';

export interface PlannedRun {
  id: string;
  /** The day, as "2026-12-06" (local date, no time). */
  date: string;
  /** Planned distance in kilometres. */
  distance: number;
  type?: RunType;
  /** Set when you tap "Skip" for that day. */
  skipped?: boolean;
}
