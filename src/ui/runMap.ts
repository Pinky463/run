// The route map, drawn with Leaflet on OpenStreetMap tiles.
// The only part of the app that talks to the internet: it downloads map
// images (tiles). The route itself is drawn locally and never sent anywhere.

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { TrackPoint } from '../model/run';

export interface RouteMap {
  /** Highlights part of the route (e.g. an interval); [] removes the highlight. */
  highlight(segments: TrackPoint[][]): void;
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
  return {
    highlight(part) {
      marked?.remove();
      marked = undefined;
      if (part.length) {
        route.setStyle({ opacity: 0.3 });
        marked = L.polyline(toLines(part), { color, weight: 7, opacity: 1, lineCap: 'round' }).addTo(map);
      } else {
        route.setStyle({ opacity: 0.9 });
      }
    },
    remove: () => map.remove(),
  };
}
