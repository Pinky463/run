// Stats, shown by swiping the weekly chart on the Done page sideways (2026-12-11):
// this year's totals (big numbers with a bar split by type), the last 18 weeks as
// squares, and personal bests as a short list. Every slide has the same header row
// and the same height as the weekly chart, so swiping never moves the page.
// (A version where This year and Bests were bar charts too was too samey for the user.)

import type { Run } from '../model/run';
import { daySquares, personalBests, yearTotals, type DaySquare, type TypeKey } from '../analysis/records';
import { onlyRuns } from '../analysis/plans';
import { PLAN_TYPES, typeColor } from './colors';
import { duration, km, swimCount } from './format';
import type { ChartMetric } from './runsPage';

/** Height in px of the tallest bar in every chart of the Done page. */
export const CHART_BAR_AREA = 128;

const TYPE_KEYS: TypeKey[] = [...PLAN_TYPES, 'none']; // run types, Swim, no type
const keyColor = (k: TypeKey) => typeColor(k === 'none' ? undefined : k);

/** The three stats slides (the weekly chart is the first slide, made in runsPage.ts). */
export function statsSlidesHtml(all: Run[], now: number): string[] {
  return [yearSlide(all, now), weeksSlide(all, now), bestsSlide(onlyRuns(all))];
}

/** The "Distance | Time" words, the same as above the weekly chart (they switch both charts). */
export function metricSwitches(metric: ChartMetric): string {
  const btn = (m: ChartMetric, text: string) =>
    `<button class="metric-switch${m === metric ? ' is-active' : ''}" data-action="chart-metric" data-metric="${m}" aria-pressed="${m === metric}">${text}</button>`;
  return `<span class="metric-switches">${btn('distance', 'Distance')}${btn('time', 'Time')}</span>`;
}

/** This year: distance and time as big numbers, each with a bar split by type, and a colour key. */
function yearSlide(all: Run[], now: number): string {
  const year = new Date(now).getFullYear();
  const t = yearTotals(all, year);
  const counts = `${t.count} run${t.count === 1 ? '' : 's'}${t.swims ? ` · ${swimCount(t.swims)}` : ''}`;
  return `
    <div class="row-between list-head"><strong class="slide-title">This year</strong><span class="muted small">${year} · ${counts}</span></div>
    <div class="year-totals">
      ${totalHtml('Distance', km(t.distance), 'km', t.distance, (k) => t.byType[k]?.distance ?? 0, t.unknownDistance)}
      ${totalHtml('Time', hoursText(t.seconds), '', t.seconds, (k) => t.byType[k]?.seconds ?? 0, t.unknownTime)}
      ${legendHtml(TYPE_KEYS.filter((k) => t.byType[k]))}
    </div>`;
}

/** "58 h 12 min" */
function hoursText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/**
 * A label, a big number and a bar under it, split by type. `unknown`: a swim without this
 * number was logged, so a small aqua dot after the bar says "a bit more, amount unknown".
 */
function totalHtml(label: string, value: string, unit: string, total: number, part: (k: TypeKey) => number, unknown: boolean): string {
  const segments = total > 0
    ? TYPE_KEYS.map((k) => ({ k, v: part(k) })).filter((x) => x.v > 0)
        .map((x) => `<span style="flex: ${x.v}; background: ${keyColor(x.k)}"></span>`).join('')
    : '';
  const dot = unknown ? `<span class="stack-more" title="Plus a swim without a ${label === 'Time' ? 'time' : 'distance'}"></span>` : '';
  return `
      <div class="total">
        <span class="total-label">${label}</span>
        <span class="total-number">${value}${unit ? `<span class="total-unit"> ${unit}</span>` : ''}</span>
        <span class="total-bar-row"><span class="total-bar">${segments}</span>${dot}</span>
      </div>`;
}

function legendHtml(keys: TypeKey[]): string {
  if (!keys.length) return '';
  return `<div class="type-legend">${keys.map((k) => `<span><i style="background: ${keyColor(k)}"></i>${k === 'none' ? 'No type' : k}</span>`).join('')}</div>`;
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

/** Personal bests: a short list (distance, time, pace and date); tap a row to open that run. */
function bestsSlide(runs: Run[]): string {
  const rows = personalBests(runs)
    .map((b) => {
      const label = `<span class="best-dist">${distanceName(b.distance)}</span>`;
      if (b.seconds === undefined) return `<li><span class="best-row is-empty">${label}<span class="best-time">–</span><span class="muted small">no run this long yet</span></span></li>`;
      const pace = duration(Math.round((b.seconds / b.distance) * 1000));
      const date = new Date(b.date!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return `<li><button class="best-row" data-action="open-run" data-id="${b.runId}">${label}<span class="best-time">${duration(Math.round(b.seconds))}</span><span class="muted small">${pace}/km · ${date}</span></button></li>`;
    })
    .join('');
  return `
    <div class="row-between list-head"><strong class="slide-title">Personal bests</strong><span class="muted small">fastest stretch in any run</span></div>
    <ul class="bests">${rows}</ul>`;
}
