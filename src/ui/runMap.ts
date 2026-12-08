// The route map, drawn with Leaflet on OpenStreetMap tiles.
// The only part of the app that talks to the internet: it downloads map
// images (tiles). The route itself is drawn locally and never sent anywhere.

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { TrackPoint } from '../model/run';

export interface RouteMap {
  /** Highlights part of the route (e.g. an interval); [] removes the highlight. */
  highlight(segments: TrackPoint[][]): void;
  /**
   * Replay: the route is dimmed and only `drawn` is shown bold, with a dot
   * where it ends (the runner). `null` ends the replay (back to normal).
   */
  replay(drawn: TrackPoint[][] | null): void;
  remove(): void;
}

const toLines = (segments: TrackPoint[][]) => segments.map((seg) => seg.map((p) => [p.lat, p.lon] as [number, number]));

/** Shows `segments` (already trimmed by the privacy zone) on a map in `el`. */
export function showRouteMap(el: HTMLElement, segments: TrackPoint[][], color: string): RouteMap {
  const map = L.map(el, { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  const lines = toLines(segments);
  const route = L.polyline(lines, { color, weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(map);

  // Small open circles where the visible route begins and ends.
  const first = lines[0][0];
  const lastLine = lines[lines.length - 1];
  const last = lastLine[lastLine.length - 1];
  for (const at of [first, last]) {
    L.circleMarker(at, { radius: 5, color, weight: 3, fillColor: '#ffffff', fillOpacity: 1 }).addTo(map);
  }
  map.fitBounds(route.getBounds(), { padding: [24, 24] });

  let marked: L.Polyline | undefined;
  let head: L.CircleMarker | undefined;
  /** Dims the route (or not) and draws `part` bold on top, optionally with a dot at its end. */
  const mark = (part: TrackPoint[][], dim: boolean, withHead: boolean) => {
    route.setStyle({ opacity: dim ? 0.3 : 0.9 });
    if (part.length) {
      // Reuse the same line while replaying, so each frame is cheap.
      marked ??= L.polyline([], { color, lineCap: 'round', lineJoin: 'round' }).addTo(map);
      // Replay draws the regular route line; an interval is a bit thicker.
      marked.setStyle(withHead ? { weight: 5, opacity: 0.9 } : { weight: 7, opacity: 1 });
      marked.setLatLngs(toLines(part));
    } else {
      marked?.remove();
      marked = undefined;
    }
    const end = part.at(-1)?.at(-1);
    if (withHead && end) {
      head ??= L.circleMarker([end.lat, end.lon], { radius: 7, color: '#ffffff', weight: 3, fillColor: color, fillOpacity: 1 }).addTo(map);
      head.setLatLng([end.lat, end.lon]);
      head.bringToFront();
    } else {
      head?.remove();
      head = undefined;
    }
  };
  return {
    highlight: (part) => mark(part, part.length > 0, false),
    replay: (drawn) => (drawn ? mark(drawn, true, true) : mark([], false, false)),
    remove: () => map.remove(),
  };
}
