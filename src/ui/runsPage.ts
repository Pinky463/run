// The Runs page: distance per week (each run a block), then every run as a postcard.
// Builds HTML text; clicks are handled in main.ts through `data-action` attributes.

import type { Run } from '../model/run';
import { runDate } from '../storage/db';
import { startOfWeek } from '../analysis/weeks';
import { duration, esc, hoursMinutes, km, monthTitle, pace } from './format';
import { routeThumb } from './routeThumb';
import { icons } from './icons';
import { typeColor, typeInk } from './colors';
import { miniFlag, pathEnd } from './art';

/** What the weekly chart measures: kilometres or running time. */
export type ChartMetric = 'distance' | 'time';

export function runsPageHtml(runs: Run[], now = Date.now(), metric: ChartMetric = 'distance', drawings = false): string {
  if (runs.length === 0) {
    return `
      <header class="page-head"><h1>Runs</h1>${importButton()}</header>
      <section class="card empty">
        <p><strong>No runs yet.</strong></p>
        <p class="muted">Export a run as a GPX or FIT file (for example with WorkoutGPX, or from Runna or Garmin), save it to Files, then import it here. You can pick many files at once.</p>
      </section>`;
  }
  return `
    <header class="page-head"><h1>Runs</h1><span class="head-buttons"><button class="btn btn-light btn-small" data-action="open-stats">Stats</button>${importButton()}</span></header>
    ${weekChartHtml(runs, now, metric)}
    ${listHtml(runs, drawings)}`;
}

const importButton = () =>
  `<button class="btn btn-primary btn-small" data-action="import">${icons.import}Import</button>`;

/**
 * Distance (or running time) per week for the last 8 weeks. Each run is its
 * own block in its type colour, stacked; the week's total on top. The two
 * words in the header switch between distance and time.
 */
function weekChartHtml(runs: Run[], now: number, metric: ChartMetric): string {
  const COUNT = 8;
  const BAR_AREA = 110; // px for the biggest week
  // How much one run counts: km, or hours of running time (0 if the run has no times).
  const amount = (r: Run) => (metric === 'time' ? (r.stats.duration ?? 0) / 3600 : r.stats.distance / 1000);
  const thisMonday = startOfWeek(now);
  const weeks = Array.from({ length: COUNT }, (_, i) => {
    const start = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7 * (COUNT - 1 - i));
    return { start, runs: [] as Run[], total: 0 };
  });
  for (const r of runs) {
    const week = weeks.find((w) => w.start.getTime() === startOfWeek(runDate(r)).getTime());
    if (week && amount(r) > 0) {
      week.runs.push(r);
      week.total += amount(r);
    }
  }
  // The scale never goes below 20 km or 2 hours, so a quiet week looks quiet.
  const max = Math.max(metric === 'time' ? 2 : 20, ...weeks.map((w) => w.total));
  const avg = weeks.reduce((s, w) => s + w.total, 0) / COUNT;
  // Week total on top of the bar: "12" km or "1:45" hours.
  const totalText = (t: number) => (t < 0.01 ? '' : metric === 'time' ? hoursMinutes(t * 3600) : String(Math.round(t)));
  const cols = weeks
    .map((w, i) => {
      const showMonth = i === 0 || w.start.getMonth() !== weeks[i - 1].start.getMonth();
      const label = showMonth ? w.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : String(w.start.getDate());
      const blocks = [...w.runs]
        .sort((a, b) => runDate(b) - runDate(a)) // oldest run at the bottom
        .map((r) => `<span class="stack-block" style="--c: ${typeColor(r.type)}; height: ${Math.max(3, Math.round((amount(r) / max) * BAR_AREA) - 3)}px"></span>`)
        .join('');
      return `
        <div class="stack-col${i === COUNT - 1 ? ' is-current' : ''}">
          <span class="bar-value">${totalText(w.total)}</span>${blocks}
          <span class="bar-label">${label}</span>
        </div>`;
    })
    .join('');
  const switchBtn = (m: ChartMetric, text: string) =>
    `<button class="metric-switch${m === metric ? ' is-active' : ''}" data-action="chart-metric" data-metric="${m}" aria-pressed="${m === metric}">${text}</button>`;
  const note = metric === 'time' ? `hours per week · avg ${hoursMinutes(avg * 3600)}` : `km per week · avg ${avg.toFixed(1)}`;
  const aria = metric === 'time' ? 'Running time per week' : 'Kilometres per week';
  return `
    <section class="week-chart">
      <div class="row-between list-head"><span class="metric-switches">${switchBtn('distance', 'Distance')}${switchBtn('time', 'Time')}</span><span class="muted small">${note}</span></div>
      <div class="stack-chart" role="img" aria-label="${aria} for the last 8 weeks, each run a block">${cols}</div>
    </section>`;
}

/** All runs, newest first, grouped by month (not tied to the calendar). */
function listHtml(runs: Run[], drawings: boolean): string {
  const groups: Run[][] = [];
  for (const r of runs) {
    const last = groups[groups.length - 1];
    const d = new Date(runDate(r));
    const ld = last && new Date(runDate(last[0]));
    if (ld && ld.getFullYear() === d.getFullYear() && ld.getMonth() === d.getMonth()) last.push(r);
    else groups.push([r]);
  }
  return groups.map((g) => groupHtml(g, drawings)).join('');
}

function groupHtml(inMonth: Run[], drawings: boolean): string {
  const d = new Date(runDate(inMonth[0]));
  const total = inMonth.reduce((s, r) => s + r.stats.distance, 0);
  const summary = `${inMonth.length} run${inMonth.length > 1 ? 's' : ''} · ${km(total)} km`;
  return `
    <div class="row-between list-head"><strong>${monthTitle(d.getFullYear(), d.getMonth())}</strong><span class="muted small">${summary}</span></div>
    <ul class="postcards">${inMonth.map((r) => `<li>${postcardHtml(r, drawings)}</li>`).join('')}</ul>`;
}

/**
 * A finished run as a small postcard: the date like a postmark, a stamp in the
 * type colour, the route drawing as the picture, then km and pace.
 * With `drawings` on, a tiny flag stands where the route ends.
 */
export function postcardHtml(r: Run, drawings = false): string {
  const route = routeThumb(r.segments);
  const end = drawings ? pathEnd(route) : undefined;
  const date = new Date(runDate(r)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const facts = [r.stats.pace !== undefined ? `${pace(r.stats.pace)}/km` : r.hasTime ? '' : 'route only', r.stats.duration !== undefined ? duration(r.stats.duration) : '']
    .filter(Boolean)
    .join(' · ');
  return `
    <button class="card postcard" data-action="open-run" data-id="${r.id}" style="--c: ${typeColor(r.type)}; --ink: ${typeInk(r.type)}">
      <span class="postcard-top">
        <span class="postmark">${date}</span>
        <span class="stamp" title="${r.type ?? 'No type'}"></span>
      </span>
      <svg class="postcard-route" viewBox="0 0 40 40" aria-hidden="true"><path d="${route}"/>${end ? miniFlag(end[0], end[1]) : ''}</svg>
      <span class="postcard-km"><strong>${km(r.stats.distance)}</strong> km</span>
      <span class="muted small postcard-facts">${r.name ? `<span class="postcard-name">${esc(r.name)}</span>` : ''}${facts}</span>
    </button>`;
}
