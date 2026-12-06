// The privacy zone: hide the start and end of a run on the map,
// so the map doesn't show where you live. Stats still use the whole run.

import type { TrackPoint } from '../model/run';
import { haversine, trackDistance } from './distance';

/**
 * Returns the route without its first and last `metres`.
 * Cuts exactly at that distance (adding an in-between point), and keeps
 * segments apart. Returns [] when the run is too short to show anything.
 */
export function trimEnds(segments: TrackPoint[][], metres: number): TrackPoint[][] {
  if (metres <= 0) return segments;
  const total = trackDistance(segments);
  if (total <= 2 * metres) return [];
  return between(segments, metres, total - metres);
}

/**
 * The part of the route between two distances, but never inside the privacy
 * zone. Used to highlight an interval on the map.
 */
export function visibleSlice(segments: TrackPoint[][], from: number, to: number, zone: number): TrackPoint[][] {
  const total = trackDistance(segments);
  const a = Math.max(from, zone);
  const b = Math.min(to, total - zone);
  return b > a ? between(segments, a, b) : [];
}

/** The part of the route between distance `from` and distance `to` (metres along the route). */
function between(segments: TrackPoint[][], from: number, to: number): TrackPoint[][] {
  const out: TrackPoint[][] = [];
  let walked = 0; // distance so far, gaps between segments not counted
  for (const seg of segments) {
    const part: TrackPoint[] = [];
    for (let i = 0; i < seg.length; i++) {
      const p = seg[i];
      if (i === 0) {
        if (walked >= from && walked <= to) part.push(p);
        continue;
      }
      const prev = seg[i - 1];
      const d = haversine(prev, p);
      const a = walked;
      const b = walked + d;
      walked = b;
      if (d === 0) continue;
      if (a < from && b >= from) part.push(pointAt(prev, p, (from - a) / d));
      if (a < to && b >= to) {
        part.push(pointAt(prev, p, (to - a) / d));
        out.push(part);
        return out;
      }
      if (b > from) part.push(p);
    }
    if (part.length > 1) out.push(part);
  }
  return out;
}

/** The point a fraction `f` (0–1) of the way from a to b. */
function pointAt(a: TrackPoint, b: TrackPoint, f: number): TrackPoint {
  return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
}
