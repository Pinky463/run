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
 * What a parser returns: the raw track from one file, before any analysis.
 * Every source (GPX now, FIT later) produces this same shape.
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
}

/** The kinds of run a plan (and later a run) can have. */
export type RunType = 'Easy' | 'Long' | 'Tempo' | 'Intervals' | 'Event';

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
  /** Where it came from; all sources end up in this same shape. */
  source: 'gpx';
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
}
