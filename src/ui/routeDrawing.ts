// The route as a plain drawing (SVG), without map images: used when maps are
// turned off in Settings. Nothing is downloaded; it's drawn from the points.
// Same interface as the Leaflet map, so the rest of the app doesn't care which one it gets.

import type { TrackPoint } from '../model/run';
import type { RouteMap } from './runMap';

const SVG = 'http://www.w3.org/2000/svg';

/** Draws `segments` (already trimmed by the privacy zone) into `el`. */
export function showRouteDrawing(el: HTMLElement, segments: TrackPoint[][], color: string): RouteMap {
  const all = segments.flat();
  const w = el.clientWidth || 360;
  const h = el.clientHeight || 230;
  const pad = 24;

  // Longitude degrees get shorter towards the poles; correct for that. North is up.
  const meanLat = all.reduce((s, p) => s + p.lat, 0) / all.length;
  const xScale = Math.cos((meanLat * Math.PI) / 180);
  const xs = all.map((p) => p.lon * xScale);
  const ys = all.map((p) => -p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((w - 2 * pad) / (maxX - minX || 1), (h - 2 * pad) / (maxY - minY || 1));
  const offX = (w - (maxX - minX) * scale) / 2;
  const offY = (h - (maxY - minY) * scale) / 2;
  const x = (p: TrackPoint) => ((p.lon * xScale - minX) * scale + offX).toFixed(1);
  const y = (p: TrackPoint) => ((-p.lat - minY) * scale + offY).toFixed(1);
  const path = (segs: TrackPoint[][]) => segs.map((seg) => seg.map((p, i) => `${i ? 'L' : 'M'}${x(p)} ${y(p)}`).join('')).join('');

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('class', 'route-drawing');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Drawing of the route (map turned off)');
  const line = (d: string, width: number, opacity: number) => {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', String(width));
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    p.setAttribute('opacity', String(opacity));
    svg.append(p);
    return p;
  };
  const route = line(path(segments), 4, 0.9);

  // Small open circles where the visible route begins and ends.
  const lastSeg = segments[segments.length - 1];
  for (const p of [segments[0][0], lastSeg[lastSeg.length - 1]]) {
    const c = document.createElementNS(SVG, 'circle');
    c.setAttribute('cx', x(p));
    c.setAttribute('cy', y(p));
    c.setAttribute('r', '5');
    c.setAttribute('fill', '#ffffff');
    c.setAttribute('stroke', color);
    c.setAttribute('stroke-width', '3');
    svg.append(c);
  }
  el.append(svg);

  let marked: SVGPathElement | undefined;
  let head: SVGCircleElement | undefined;
  /** Dims the route (or not) and draws `part` bold on top, optionally with a dot at its end. */
  const mark = (part: TrackPoint[][], dim: boolean, withHead: boolean) => {
    route.setAttribute('opacity', dim ? '0.3' : '0.9');
    if (part.length) {
      marked ??= line('', 6, 1);
      // Replay draws the regular route line; an interval is a bit thicker.
      marked.setAttribute('stroke-width', withHead ? '4' : '6');
      marked.setAttribute('opacity', withHead ? '0.9' : '1');
      marked.setAttribute('d', path(part));
    } else {
      marked?.remove();
      marked = undefined;
    }
    const end = part.at(-1)?.at(-1);
    if (withHead && end) {
      if (!head) {
        head = document.createElementNS(SVG, 'circle');
        head.setAttribute('r', '7');
        head.setAttribute('fill', color);
        head.setAttribute('stroke', '#ffffff');
        head.setAttribute('stroke-width', '3');
      }
      head.setAttribute('cx', x(end));
      head.setAttribute('cy', y(end));
      svg.append(head); // (re)appending keeps the dot on top of the line
    } else {
      head?.remove();
      head = undefined;
    }
  };
  return {
    highlight: (part) => mark(part, part.length > 0, false),
    replay: (drawn) => (drawn ? mark(drawn, true, true) : mark([], false, false)),
    remove: () => svg.remove(),
  };
}
