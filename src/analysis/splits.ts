// Splits: how long each kilometre took.

import type { TrackPoint } from '../model/run';
import { haversine } from './distance';

export interface Split {
  /** 1 for the first km, 2 for the second, … */
  index: number;
  /** Metres in this split: 1000, except for the last, shorter one. */
  distance: number;
  /** Seconds this split took. */
  duration: number;
  /** Seconds per km. */
  pace: number;
}

/**
 * Splits per `length` metres (default 1 km). The moment a km is reached is
 * estimated between the two GPS points around it. Pauses between segments
 * don't count. A last piece shorter than 50 m is left out. Needs times.
 */
export function kmSplits(segments: TrackPoint[][], length = 1000): Split[] {
  const splits: Split[] = [];
  let distance = 0; // metres so far
  let time = 0; // running seconds so far
  let next = length; // distance of the next split boundary
  let splitStart = 0; // running seconds at the start of the current split

  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      const a = seg[i - 1];
      const b = seg[i];
      if (a.t === undefined || b.t === undefined) return [];
      const d = haversine(a, b);
      const dt = (b.t - a.t) / 1000;
      // One GPS step can pass more than one boundary (e.g. after a gap in the signal).
      while (d > 0 && distance + d >= next) {
        const at = time + ((next - distance) / d) * dt;
        splits.push(makeSplit(splits.length + 1, length, at - splitStart));
        splitStart = at;
        next += length;
      }
      distance += d;
      time += dt;
    }
  }

  const rest = distance - (next - length);
  if (rest >= 50) splits.push(makeSplit(splits.length + 1, rest, time - splitStart));
  return splits;
}

const makeSplit = (index: number, distance: number, duration: number): Split => ({
  index,
  distance,
  duration,
  pace: duration / (distance / 1000),
});
