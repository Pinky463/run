// The data model shared by parsers, analysis and storage.

/** One GPS point. */
export interface TrackPoint {
  lat: number;
  lon: number;
  /** Elevation in metres, if the file has it. */
  ele?: number;
  /** Time in milliseconds since 1 Jan 1970 (UTC), if the file has it. */
  t?: number;
  /** Heart rate in beats per minute, if the file has it. */
  hr?: number;
}

/**
 * A lap as the watch recorded it (FIT files). In a structured workout every
 * step (warm-up, each rep, each recovery, cool-down) is usually its own lap.
 */
export interface Lap {
  /** Start time (ms since 1970). */
  start: number;
  /** Metres, as measured by the watch. */
  distance?: number;
  /** Seconds the timer ran (pauses excluded). */
  duration?: number;
  /** What kind of step: 'active', 'interval', 'rest', 'recovery', 'warmup', 'cooldown' or 'other'. */
  intensity?: string;
  /** The workout step's name, if the file has one (e.g. "400 m fast"). */
  name?: string;
  avgHr?: number;
  maxHr?: number;
}

/**
 * What a parser returns: the raw track from one file, before any analysis.
 * Every source (GPX, FIT) produces this same shape.
 */
export interface ParsedTrack {
  /** The name in the file (e.g. "Morning run"), if any. */
  name?: string;
  /** The activity type in the file (e.g. "running"), if any. */
  type?: string;
  /**
   * The points, split into segments. A new segment usually means the
   * recording was paused, so we never count distance across a segment gap.
   */
  segments: TrackPoint[][];
  /** True when every point has a time, so pace and splits can be computed. */
  hasTime: boolean;
  /** Time of the first point (not the file's metadata time, which can be the export time). */
  startTime?: number;
  /** Things that were fixed or skipped while reading, for showing after import. */
  warnings: string[];
  /** Laps, if the file has more than one (FIT). */
  laps?: Lap[];
}

/**
 * The kinds of run a plan (and later a run) can have. 'Swim' (2026-12-11) is not a run but a
 * pool swim: it gets its own colour like the run types, but swims are logged by hand, have no
 * route, and are never added to running km, the weekly chart or the bests (see `isSwim`).
 */
export type RunType = 'Easy' | 'Long' | 'Tempo' | 'Intervals' | 'Event' | 'Swim';

/** True for a swim (a logged swim, or a planned one). */
export const isSwim = (x: { type?: RunType }) => x.type === 'Swim';

/** Numbers computed once at import, so lists don't have to recompute them. */
export interface RunStats {
  /** Metres, not counting gaps between segments. */
  distance: number;
  /** Seconds of running, pauses between segments excluded. Only when the file has times. */
  duration?: number;
  /** Average pace in seconds per km. Only when the file has times. */
  pace?: number;
  /** Metres climbed, if the file has elevation. */
  elevationGain?: number;
}

/** A run as it is stored in the app. */
export interface Run {
  id: string;
  /** Where it came from; all sources end up in this same shape. 'manual' = a swim logged by hand. */
  source: 'gpx' | 'fit' | 'manual';
  fileName: string;
  /** When it was imported (ms since 1970). */
  importedAt: number;
  /** When the run started (ms since 1970); missing for files without times. */
  startTime?: number;
  /** Optional name: from the file, or typed by the user. */
  name?: string;
  /** Optional note typed by the user. */
  note?: string;
  /** Run type; set later by linking to a plan or by the user. */
  type?: RunType;
  segments: TrackPoint[][];
  hasTime: boolean;
  stats: RunStats;
  /** Laps from the file (FIT only), when there is more than one. */
  laps?: Lap[];
  /**
   * Numbers typed in by the user (2026-12-13) that win over the GPS: the full distance when
   * the GPS missed part of the run, or an official race time. `stats` already uses them
   * (see `applyOfficial`); the route, splits and graph still only know the GPS part.
   */
  official?: Official;
}

/** Official distance (metres) and/or time (seconds). */
export interface Official {
  distance?: number;
  duration?: number;
}
