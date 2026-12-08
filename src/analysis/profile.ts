// A run's "profile": distance, running time, pace and elevation along the way.
// Used for the pace graph and for intervals.

import type { TrackPoint } from '../model/run';
import { haversine } from './distance';

export interface Profile {
  /** Metres from the start, per point (pauses between segments add nothing). */
  d: number[];
  /** Running seconds from the start, per point (pauses excluded). */
  t: number[];
  /** Smoothed pace in seconds per km, per point (NaN while standing still). */
  pace: number[];
  ele: (number | undefined)[];
  /** Total metres. */
  total: number;
}

/**
 * Builds the profile. Needs times. GPS points that would mean running faster
 * than `maxSpeed` m/s (default 10, faster than any human) are left out as
 * glitches. Pace is smoothed over about `window` seconds on each side.
 */
export function buildProfile(segments: TrackPoint[][], maxSpeed = 10, window = 15): Profile | undefined {
  const d: number[] = [];
  const t: number[] = [];
  const ele: (number | undefined)[] = [];
  let dist = 0;
  let time = 0;
  for (const seg of segments) {
    let prev: TrackPoint | undefined;
    for (const p of seg) {
      if (p.t === undefined) return undefined;
      if (prev) {
        const step = haversine(prev, p);
        const dt = (p.t - prev.t!) / 1000;
        if (dt <= 0 || step / dt > maxSpeed) continue; // glitch: skip this point
        dist += step;
        time += dt;
      }
      d.push(dist);
      t.push(time);
      ele.push(p.ele);
      prev = p;
    }
  }
  if (d.length < 2 || time <= 0) return undefined;

  // Smoothed pace: distance covered in the ±window seconds around each point.
  const pace: number[] = [];
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < t.length; i++) {
    while (t[lo] < t[i] - window) lo++;
    while (hi + 1 < t.length && t[hi + 1] <= t[i] + window) hi++;
    const dt = t[hi] - t[lo];
    const speed = dt > 0 ? (d[hi] - d[lo]) / dt : 0;
    pace.push(speed > 0.5 ? 1000 / speed : NaN);
  }
  return { d, t, pace, ele, total: dist };
}

/** Running time (seconds) at a distance, estimated between the points around it. */
export function timeAt(profile: Profile, distance: number): number {
  const { d, t } = profile;
  if (distance <= 0) return 0;
  if (distance >= profile.total) return t[t.length - 1];
  let lo = 0;
  let hi = d.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid] <= distance) lo = mid;
    else hi = mid;
  }
  const span = d[hi] - d[lo];
  return span > 0 ? t[lo] + ((distance - d[lo]) / span) * (t[hi] - t[lo]) : t[lo];
}

/** Distance (metres) reached after `seconds` of running: the opposite of `timeAt`. */
export function distanceAtTime(profile: Profile, seconds: number): number {
  const { d, t } = profile;
  if (seconds <= 0) return 0;
  if (seconds >= t[t.length - 1]) return profile.total;
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= seconds) lo = mid;
    else hi = mid;
  }
  const span = t[hi] - t[lo];
  return span > 0 ? d[lo] + ((seconds - t[lo]) / span) * (d[hi] - d[lo]) : d[lo];
}

/** Distance, time and pace between two distances along the run. */
export function intervalStats(profile: Profile, from: number, to: number) {
  const a = Math.max(0, Math.min(from, to));
  const b = Math.min(profile.total, Math.max(from, to));
  const duration = timeAt(profile, b) - timeAt(profile, a);
  const distance = b - a;
  return { distance, duration, pace: distance > 0 ? duration / (distance / 1000) : NaN };
}

/** Averages the profile into `count` equal distance bins, for drawing. */
export function bins(profile: Profile, count = 150): { d: number; pace: number; ele?: number }[] {
  const out: { d: number; pace: number; ele?: number }[] = [];
  const size = profile.total / count;
  let i = 0;
  for (let b = 0; b < count; b++) {
    const end = (b + 1) * size;
    let paceSum = 0, paceN = 0, eleSum = 0, eleN = 0;
    while (i < profile.d.length && (profile.d[i] < end || b === count - 1)) {
      if (!Number.isNaN(profile.pace[i])) { paceSum += profile.pace[i]; paceN++; }
      if (profile.ele[i] !== undefined) { eleSum += profile.ele[i]!; eleN++; }
      i++;
    }
    out.push({ d: b * size + size / 2, pace: paceN ? paceSum / paceN : NaN, ele: eleN ? eleSum / eleN : undefined });
  }
  return out;
}
