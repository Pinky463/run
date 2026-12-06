// A tiny outline of a route, as an SVG path, for lists.

import type { TrackPoint } from '../model/run';

/**
 * Returns an SVG path ("M x y L x y …") that fits the route into a
 * size×size box, keeping its shape. Uses at most ~80 points.
 */
export function routeThumb(segments: TrackPoint[][], size = 40, padding = 5): string {
  const all = segments.flat();
  if (all.length < 2) return '';
  // Longitude degrees get shorter towards the poles; correct for that.
  const meanLat = all.reduce((s, p) => s + p.lat, 0) / all.length;
  const xScale = Math.cos((meanLat * Math.PI) / 180);
  const xs = all.map((p) => p.lon * xScale);
  const ys = all.map((p) => -p.lat); // north is up
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size - 2 * padding) / span;
  // Centre the shape in the box.
  const offX = padding + (size - 2 * padding - (maxX - minX) * scale) / 2;
  const offY = padding + (size - 2 * padding - (maxY - minY) * scale) / 2;
  const step = Math.max(1, Math.ceil(all.length / 80));

  const parts: string[] = [];
  for (const seg of segments) {
    const pts = seg.filter((_, i) => i % step === 0 || i === seg.length - 1);
    pts.forEach((p, i) => {
      const x = (p.lon * xScale - minX) * scale + offX;
      const y = (-p.lat - minY) * scale + offY;
      parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
    });
  }
  return parts.join(' ');
}
