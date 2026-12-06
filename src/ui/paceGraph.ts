// The pace graph (SVG): pace along the distance, faster = higher, with the
// elevation as a light shape behind it. With `interval`, it also draws the
// selected stretch and two handles (made draggable by intervalControl.ts).

import { bins, type Profile } from '../analysis/profile';
import { pace as fmtPace } from './format';

// Size of the drawing (it scales to the screen width).
export const GRAPH = { width: 340, height: 170, left: 38, right: 8, top: 10, bottom: 22 };
const plotW = GRAPH.width - GRAPH.left - GRAPH.right;
const plotH = GRAPH.height - GRAPH.top - GRAPH.bottom;

/** x position of a distance (metres). */
export const xOf = (d: number, total: number) => GRAPH.left + (d / total) * plotW;
/** Distance (metres) at an x position. */
export const dOf = (x: number, total: number) => Math.min(total, Math.max(0, ((x - GRAPH.left) / plotW) * total));

export function paceGraphSvg(profile: Profile, interval?: { from: number; to: number }): string {
  const total = profile.total;
  const data = bins(profile, Math.min(150, Math.max(20, Math.round(total / 30))));

  // Pace range: ignore the most extreme 5% on each side (stops, sprints at the end).
  const paces = data.map((b) => b.pace).filter((p) => !Number.isNaN(p)).sort((a, b) => a - b);
  if (paces.length < 2) return '<p class="muted">Not enough data for a graph.</p>';
  const lo = paces[Math.floor(paces.length * 0.05)];
  const hi = paces[Math.ceil(paces.length * 0.95) - 1];
  const pad = Math.max(10, (hi - lo) * 0.25);
  const minP = lo - pad;
  const maxP = hi + pad;
  const yOf = (p: number) => GRAPH.top + ((Math.min(maxP, Math.max(minP, p)) - minP) / (maxP - minP)) * plotH;

  // Pace line (broken where there is no pace, e.g. standing still).
  let line = '';
  let pen = false;
  for (const b of data) {
    if (Number.isNaN(b.pace)) { pen = false; continue; }
    line += `${pen ? 'L' : 'M'}${xOf(b.d, total).toFixed(1)} ${yOf(b.pace).toFixed(1)} `;
    pen = true;
  }

  // Elevation shape in the lower third.
  const eles = data.map((b) => b.ele).filter((e): e is number => e !== undefined);
  let elevation = '';
  if (eles.length > 1) {
    const eMin = Math.min(...eles);
    const eMax = Math.max(...eles);
    const base = GRAPH.top + plotH;
    const ey = (e: number) => base - ((e - eMin) / (eMax - eMin || 1)) * plotH * 0.35 - 2;
    const pts = data.filter((b) => b.ele !== undefined).map((b) => `L${xOf(b.d, total).toFixed(1)} ${ey(b.ele!).toFixed(1)}`);
    elevation = `<path class="g-ele" d="M${GRAPH.left} ${base} ${pts.join(' ')} L${GRAPH.left + plotW} ${base} Z"/>`;
  }

  // Grid: a few round paces on the left, kilometres along the bottom.
  const step = maxP - minP > 150 ? 60 : 30;
  let grid = '';
  for (let p = Math.ceil(minP / step) * step; p <= maxP; p += step) {
    const y = yOf(p).toFixed(1);
    grid += `<line class="g-grid" x1="${GRAPH.left}" x2="${GRAPH.left + plotW}" y1="${y}" y2="${y}"/><text class="g-label" x="${GRAPH.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle">${fmtPace(p)}</text>`;
  }
  const kmStep = total <= 8000 ? 1 : total <= 20000 ? 2 : 5;
  for (let k = 0; k * 1000 <= total; k += kmStep) {
    grid += `<text class="g-label" x="${xOf(k * 1000, total).toFixed(1)}" y="${GRAPH.height - 6}" text-anchor="middle">${k}</text>`;
  }

  let selection = '';
  if (interval) {
    const a = xOf(interval.from, total);
    const b = xOf(interval.to, total);
    const bottom = GRAPH.top + plotH;
    selection = `
      <rect class="g-sel" x="${a}" y="${GRAPH.top}" width="${b - a}" height="${plotH}"/>
      <g class="g-handle" data-handle="from" transform="translate(${a} 0)"><line x1="0" x2="0" y1="${GRAPH.top}" y2="${bottom}"/><circle cx="0" cy="${bottom - 12}" r="10"/><circle class="g-hit" cx="0" cy="${bottom - 12}" r="22"/></g>
      <g class="g-handle" data-handle="to" transform="translate(${b} 0)"><line x1="0" x2="0" y1="${GRAPH.top}" y2="${bottom}"/><circle cx="0" cy="${bottom - 12}" r="10"/><circle class="g-hit" cx="0" cy="${bottom - 12}" r="22"/></g>`;
  }

  const label = interval ? 'Pace graph with a selected stretch; drag the two handles to change it' : 'Pace over distance; higher is faster';
  return `
    <svg class="graph${interval ? ' is-interval' : ''}" viewBox="0 0 ${GRAPH.width} ${GRAPH.height}" role="img" aria-label="${label}" data-total="${total}">
      ${grid}${elevation}${selection}
      <path class="g-pace" d="${line}"/>
    </svg>`;
}
