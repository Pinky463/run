// Summary numbers for a run.

import type { Official, Run, RunStats, TrackPoint } from '../model/run';
import { trackDistance } from './distance';

export function computeStats(segments: TrackPoint[][], hasTime: boolean): RunStats {
  const distance = trackDistance(segments);
  const stats: RunStats = { distance };

  if (hasTime) {
    // Running time = time within each segment; the pauses between segments don't count.
    let ms = 0;
    for (const seg of segments) ms += seg[seg.length - 1].t! - seg[0].t!;
    stats.duration = ms / 1000;
    if (distance > 0 && stats.duration > 0) stats.pace = stats.duration / (distance / 1000);
  }

  const gain = elevationGain(segments);
  if (gain !== undefined) stats.elevationGain = gain;
  return stats;
}

/**
 * Metres climbed. GPS elevation is noisy, so small ups and downs are ignored:
 * the reference height only moves when the elevation has changed by at least
 * `threshold` metres (up: counted as climbing; down: not counted).
 */
export function elevationGain(segments: TrackPoint[][], threshold = 2): number | undefined {
  let gain = 0;
  let seen = false;
  for (const seg of segments) {
    let ref: number | undefined;
    for (const p of seg) {
      if (p.ele === undefined) continue;
      seen = true;
      if (ref === undefined || p.ele <= ref - threshold) {
        ref = p.ele;
      } else if (p.ele >= ref + threshold) {
        gain += p.ele - ref;
        ref = p.ele;
      }
    }
  }
  return seen ? Math.round(gain) : undefined;
}

/**
 * Gives a run official numbers (or removes them with an empty object): the stats are
 * recomputed from the GPS, then the official distance/time replace the GPS ones, and the
 * pace follows from whatever distance and time are left.
 */
export function applyOfficial(run: Run, official: Official): Run {
  const stats = computeStats(run.segments, run.hasTime);
  const clean: Official = {};
  if (official.distance && official.distance > 0) stats.distance = clean.distance = official.distance;
  if (official.duration && official.duration > 0) stats.duration = clean.duration = official.duration;
  delete stats.pace;
  if (stats.duration && stats.distance > 0) stats.pace = stats.duration / (stats.distance / 1000);
  const out: Run = { ...run, stats };
  if (clean.distance || clean.duration) out.official = clean;
  else delete out.official;
  return out;
}

/** The GPS-measured numbers of a run, also when official ones are set. */
export function gpsStats(run: Run): RunStats {
  return run.official ? computeStats(run.segments, run.hasTime) : run.stats;
}
