// Distances between GPS points.

import type { TrackPoint } from '../model/run';

/** Mean Earth radius in metres. */
const EARTH_RADIUS = 6_371_008.8;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Distance in metres between two points along the Earth's surface (haversine formula). */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Total distance in metres. Distance is only summed within each segment:
 * the gap between segments (e.g. a pause) is not counted.
 */
export function trackDistance(segments: TrackPoint[][]): number {
  let total = 0;
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) total += haversine(seg[i - 1], seg[i]);
  }
  return total;
}
