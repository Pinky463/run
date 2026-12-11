// Stats, shown by swiping the weekly chart on the Done page sideways (2026-12-11):
// this year per month, the last 18 weeks as squares, and personal bests.
// Each slide is a small chart in the same style as the weekly chart (same header
// row, same height, rounded blocks, tiny grey labels), so swiping never moves the page.

import type { Run } from '../model/run';
import { daySquares, monthTotals, personalBests, yearTotals, type DaySquare, type TypeKey } from '../analysis/records';
import { onlyRuns } from '../analysis/plans';
import { PLAN_TYPES, typeColor } from './colors';
import { duration, formatPlanKm, hoursMinutes, pace } from './format';
import type { ChartMetric } from './runsPage';

/** Height in px of the tallest bar in every chart of the Done page. */
export const CHART_BAR_AREA = 128;

const TYPE_KEYS: TypeKey[] = [...PLAN_TYPES, 'none']; // run types, Swim, no type
const keyColor = (k: TypeKey) => typeColor(k === 'none' ? undefined : k);

/** The three stats slides (the weekly chart is the first slide, made in runsPage.ts). */
export function statsSlidesHtml(all: Run[], now: number, metric: ChartMetric): string[] {
  return [yearSlide(all, now, metric), weeksSlide(all, now), bestsSlide(onlyRuns(all))];
}

/** The "Distance | Time" words, the same as above the weekly chart (they switch both charts). */
export function metricSwitches(metric: ChartMetric): string {
  const btn = (m: ChartMetric, text: string) =>
    `<button class="metric-switch${m === metric ? ' is-active' : ''}" data-action="chart-metric" data-metric="${m}" aria-pressed="${m === metric}">${text}</button>`;
  return `<span class="metric-switches">${btn('distance', 'Distance')}${btn('time', 'Time')}</span>`;
}

/** This year: a column per month, each type a block in its colour; this year's total in the header. */
function yearSlide(all: Run[], now: number, metric: ChartMetric): string {
  const year = new Date(now).getFullYear();
  const thisMonth = new Date(now).getMonth();
  const months = monthTotals(all, year, metric);
  const totals = yearTotals(all, year);
  const totalText = metric === 'time' ? `${hoursMinutes(totals.seconds)} h` : `${formatPlanKm(totals.distance / 1000)} km`;
  const max = Math.max(metric === 'time' ? 4 : 40, ...months.map((m) => m.total));
  const cols = months
    .map((m, i) => {
      const blocks = TYPE_KEYS.filter((k) => m.byType[k])
        .reverse() // the first type ends up at the bottom
        .map((k) => `<span class="stack-block" style="--c: ${keyColor(k)}; height: ${Math.max(3, Math.round((m.byType[k]! / max) * CHART_BAR_AREA) - 3)}px"></span>`)
        .join('');
      const value = m.total < 0.05 ? '' : String(Math.round(m.total)); // km, or whole hours
      const label = new Date(year, i, 1).toLocaleDateString('en-GB', { month: 'narrow' });
      return `
        <div class="stack-col${i === thisMonth ? ' is-current' : ''}${i > thisMonth ? ' is-future' : ''}">
          <span class="bar-value">${value}</span>${m.unknown ? '<span class="stack-more"></span>' : ''}${blocks}
          <span class="bar-label">${label}</span>
        </div>`;
    })
    .join('');
  return `
    <div class="row-between list-head">${metricSwitches(metric)}<span class="muted small">${year} · <strong class="slide-total">${totalText}</strong></span></div>
    <div class="stack-chart is-months" role="img" aria-label="${metric === 'time' ? 'Hours' : 'Kilometres'} per month in ${year}">${cols}</div>`;
}

/** The last 18 weeks: a small square per day (Monday at the top), coloured on days with a run or swim. */
function weeksSlide(all: Run[], now: number): string {
  const weeks = daySquares(all, now, 18);
  const active = weeks.flat().filter((d) => d.run !== undefined).length;
  const cols = weeks.map((w) => `<div class="sq-col">${w.map(square).join('')}</div>`).join('');
  // Month names under the week in which a month starts.
  const labels = weeks
    .map((w, i) => {
      const first = new Date(w[0].date + 'T12:00');
      const prev = i > 0 ? new Date(weeks[i - 1][0].date + 'T12:00') : undefined;
      const label = !prev || prev.getMonth() !== first.getMonth() ? first.toLocaleDateString('en-GB', { month: 'short' }) : '';
      return `<span class="bar-label">${label}</span>`;
    })
    .join('');
  return `
    <div class="row-between list-head"><strong class="slide-title">Last 18 weeks</strong><span class="muted small"><strong class="slide-total">${active}</strong> active day${active === 1 ? '' : 's'}</span></div>
    <div class="sq-chart"><div class="sq-grid">${cols}</div><div class="sq-labels">${labels}</div></div>`;
}

function square(d: DaySquare): string {
  const cls = `sq${d.run !== undefined ? ' is-run' : ''}${d.future ? ' is-future' : ''}${d.today ? ' is-today' : ''}`;
  if (!d.runId) return `<span class="${cls}"></span>`;
  return `<button class="${cls}" style="--c: ${typeColor(d.run ?? undefined)}" data-action="open-run" data-id="${d.runId}" aria-label="${d.date}"></button>`;
}

const distanceName = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);

/**
 * Personal bests: a column per distance, the bar's height ∝ speed (the fastest is the
 * tallest), in the colour of the run it came from; the time on top, the pace under the
 * distance. Tap a bar to open that run.
 */
function bestsSlide(runs: Run[]): string {
  const bests = personalBests(runs);
  const speeds = bests.map((b) => (b.seconds ? b.distance / b.seconds : 0));
  const fastest = Math.max(...speeds, 0.001);
  const cols = bests
    .map((b, i) => {
      const label = `<span class="bar-label best-label"><strong>${distanceName(b.distance)}</strong>${b.seconds ? `<br>${pace((b.seconds / b.distance) * 1000)}/km` : '<br>–'}</span>`;
      if (!b.seconds) return `<div class="stack-col best-col"><span class="bar-value">–</span><span class="stack-block best-empty"></span>${label}</div>`;
      const h = Math.max(6, Math.round((speeds[i] / fastest) * CHART_BAR_AREA) - 20);
      return `
        <button class="stack-col best-col" data-action="open-run" data-id="${b.runId}" aria-label="Best ${distanceName(b.distance)}: ${duration(Math.round(b.seconds))}">
          <span class="bar-value">${duration(Math.round(b.seconds))}</span>
          <span class="stack-block" style="--c: ${typeColor(b.type)}; height: ${h}px"></span>
          ${label}
        </button>`;
    })
    .join('');
  return `
    <div class="row-between list-head"><strong class="slide-title">Personal bests</strong><span class="muted small">fastest stretch in any run</span></div>
    <div class="stack-chart is-bests" role="img" aria-label="Personal bests">${cols}</div>`;
}
