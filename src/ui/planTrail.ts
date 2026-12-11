// Plan page with Settings → "Plan as a trail" on: the upcoming plans as a trail map.
//
// Per week: the header, a lane (planned km in run colours, solid once run), then the days of the week from top to bottom. One dashed path winds through all
// weeks; each plan is a dot on the path with a small ticket next to it. The space between two
// plans follows the days between them, so a gap of three days looks longer than one day.
//
// The bends are "random", but from a fixed seed (the plans' ids), so the path stays the same
// every time you open the page. Across the width we work in % (the page width differs per
// phone); down the page in px.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey, startOfWeek } from '../analysis/weeks';
import { isPlanDone, onlyRuns, plansByWeek } from '../analysis/plans';
import { isSwim } from '../model/run';
import { runDate } from '../storage/db';
import { formatPlanTotal, weekLabel } from './format';
import { typeColor } from './colors';

const DAY = 46; // px between two days
const HEAD = 30; // week header
const LANE = 28; // the lane (the bar plus a little room)
const TICKET = 56; // height of a small ticket

/** A small random-number maker that always gives the same numbers for the same seed (mulberry32). */
function seeded(seedText: string): () => number {
  let a = 0;
  for (const ch of seedText) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 1) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft S-curves: every point is passed going straight down, so there are no sharp corners. */
function smoothPath(pts: [number, number][]): string {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const k = (y2 - y1) * 0.55;
    d += ` C ${x1.toFixed(1)} ${(y1 + k).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - k).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return d;
}

/**
 * The pieces of one week's lane: the week's runs (solid, in date order), then plans without a run yet (soft).
 * Swims are left out of the trail lanes; the week bar on Today shows them (`withSwims`, 2026-12-11).
 */
export function weekPieces(
  allRuns: Run[],
  allPlans: PlannedRun[],
  monday: Date,
  withSwims = false,
): { km: number; color: string; done: boolean; type?: string }[] {
  const runs = withSwims ? allRuns : onlyRuns(allRuns);
  const weekPlans = withSwims ? allPlans : allPlans.filter((p) => !isSwim(p));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const weekRuns = runs
    .filter((r) => { const d = dayKey(runDate(r)); return d >= dayKey(monday.getTime()) && d <= dayKey(sunday.getTime()); })
    .sort((a, b) => runDate(a) - runDate(b));
  const toDo = weekPlans.filter((p) => !p.skipped && !isPlanDone(runs, p));
  return [
    ...weekRuns.map((r) => ({ km: doneKm(r), color: typeColor(r.type), done: true, type: r.type })),
    ...toDo.map((p) => ({ km: barKm(p), color: typeColor(p.type), done: false, type: p.type })),
  ];
}

/**
 * How long a plan's piece of the bar is. A plan by time has no km, so for the drawing only we
 * guess: 30 minutes ≈ 4 km. (The numbers on the page never use this guess.)
 * A swim always counts by time; one planned by distance counts as an hour (user's choice, 2026-12-11).
 */
function barKm(p: PlannedRun): number {
  if (p.minutes) return minutesToKm(p.minutes);
  return isSwim(p) ? minutesToKm(60) : p.distance;
}

/** A done run's piece: its km; a logged swim's piece: its time with the same guess (an hour if only metres were logged). */
function doneKm(r: Run): number {
  if (!isSwim(r)) return r.stats.distance / 1000;
  return minutesToKm(r.stats.duration ? r.stats.duration / 60 : 60);
}

/** The drawing-only guess: 30 minutes ≈ 4 km. */
const minutesToKm = (minutes: number) => (minutes / 30) * 4;

/** Just the bar (no runner): used under the week calendar on Today, swims included. Empty when the week has nothing. */
export function weekBarHtml(runs: Run[], weekPlans: PlannedRun[], monday: Date): string {
  const pieces = weekPieces(runs, weekPlans, monday, true);
  if (!pieces.length) return '';
  const bits = pieces
    .map((p) => `<span class="trail-piece${p.done ? '' : ' is-planned'}" style="flex: ${p.km}; background: ${p.color}"></span>`)
    .join('');
  return `<div class="week-bar"><div class="trail-pieces">${bits}</div></div>`;
}

/** The lane: one piece per run (solid) and per plan still to do (soft), width ∝ km. */
function laneHtml(pieces: { km: number; color: string; done: boolean }[]): string {
  if (!pieces.reduce((s, p) => s + p.km, 0)) return '';
  const bits = pieces
    .map((p) => `<span class="trail-piece${p.done ? '' : ' is-planned'}" style="flex: ${p.km}; background: ${p.color}"></span>`)
    .join('');
  return `<div class="trail-lane"><div class="trail-pieces">${bits}</div></div>`;
}

/**
 * The whole trail. `ticket(p)` draws one small ticket (a button that opens the plan form),
 * so the tickets look and behave like the ones in the normal list.
 */
export function planTrailHtml(runs: Run[], upcoming: PlannedRun[], now: number, ticket: (p: PlannedRun) => string): string {
  const thisMonday = startOfWeek(now).getTime();
  const rnd = seeded(upcoming.map((p) => p.id).join('|'));
  const between = (a: number, b: number) => a + rnd() * (b - a);

  const parts: string[] = [];
  const pts: [number, number][] = [[between(42, 58), 0]];
  let y = 6;

  for (const w of plansByWeek(upcoming)) {
    const monday = w.start;
    const isThisWeek = monday.getTime() === thisMonday;

    // Header (the path passes behind its middle).
    pts.push([between(44, 56), y + HEAD / 2]);
    parts.push(`<div class="row-between list-head trail-head" style="top: ${y}px"><strong>${weekLabel(monday, thisMonday)}</strong><span class="muted small">${formatPlanTotal(w.km, w.minutes)}</span></div>`);
    y += HEAD;

    // Lane: runs of this week (solid), then plans without a run yet (soft).
    const pieces = weekPieces(runs, w.plans, monday);
    const lane = laneHtml(pieces);
    if (lane) {
      parts.push(`<div class="trail-lane-wrap" style="top: ${y}px">${lane}</div>`);
      pts.push([between(22, 78), y + LANE - 8]); // passes under the lane, like under a bridge
      y += LANE;
    }

    // The days: in this week only today and later, other weeks all seven. Each day is DAY lower
    // than the one before, but a day with a plan right after another plan's day gets a bit more
    // room, so the two tickets don't overlap.
    const first = isThisWeek ? (new Date(now).getDay() + 6) % 7 : 0;
    const planned = new Set(w.plans.map((p) => (new Date(p.date + 'T12:00').getDay() + 6) % 7));
    const dayY: number[] = [];
    for (let i = first; i < 7; i++) {
      dayY[i] = i === first ? y + 30 : dayY[i - 1] + (planned.has(i) && planned.has(i - 1) ? TICKET + 10 : DAY);
      // The whole width of the day is a button: tap = plan a run that day; also a drop area
      // when dragging a ticket (data-date, see calendarDrag.ts). The letter sits on the left.
      const date = dayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).getTime());
      const name = new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      parts.push(`<button class="trail-day" style="top: ${dayY[i] - DAY / 2}px; height: ${DAY}px" data-action="new-plan-on" data-date="${date}" aria-label="Plan an activity on ${name}"><span>${'MTWTFSS'[i]}</span></button>`);
    }

    let lastSide: 'L' | 'R' | undefined;
    let lastY = -Infinity;
    for (const p of w.plans) {
      const dow = (new Date(p.date + 'T12:00').getDay() + 6) % 7;
      // Two plans on the same day: the second one goes a ticket lower.
      const ny = Math.max(dayY[dow], lastY + TICKET + 10);
      // Left or right of the path: mostly switching, sometimes not; always switching when two
      // plans are so close that their tickets would overlap.
      let side: 'L' | 'R' = rnd() < 0.5 ? 'L' : 'R';
      if (lastSide && (ny - lastY < TICKET + 6 || rnd() < 0.6)) side = lastSide === 'L' ? 'R' : 'L';
      const nx = side === 'L' ? between(8, 38) : between(62, 92);
      // A gentle extra bend on longer stretches.
      const [px, py] = pts[pts.length - 1];
      if (ny - py > 100) pts.push([Math.min(95, Math.max(5, (px + nx) / 2 + between(-25, 25))), (py + ny) / 2]);
      pts.push([nx, ny]);
      parts.push(`<span class="trail-dot" style="left: ${nx.toFixed(1)}%; top: ${ny}px; background: ${typeColor(p.type)}" aria-hidden="true"></span>`);
      const pos = side === 'L' ? `left: calc(${nx.toFixed(1)}% + 16px)` : `right: calc(${(100 - nx).toFixed(1)}% + 16px)`;
      parts.push(`<div class="trail-ticket" style="${pos}; top: ${ny - TICKET / 2}px">${ticket(p)}</div>`);
      lastSide = side;
      lastY = ny;
    }
    y = Math.max(dayY[6], lastY) + 34;
  }
  pts.push([between(30, 70), y]);

  const path = `<svg class="trail-path" viewBox="0 0 100 ${y}" preserveAspectRatio="none" aria-hidden="true"><path d="${smoothPath(pts)}"/></svg>`;
  return `<div class="plan-trail" style="height: ${y}px">${path}${parts.join('')}</div>`;
}
